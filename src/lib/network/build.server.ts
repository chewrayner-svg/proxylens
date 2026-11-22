import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { fetchLatestProxy } from "../engine/edgar.server";
import { extractNetwork, toSnapshot, voteFilings, extractVotes } from "./extract.server";
import type { BuildMeta } from "./types";
import type { Json } from "@/integrations/supabase/types";
// Each invocation saves the proxy and at most one 8-K. Continuations resume durable checkpoints.
export async function buildCompanyNetwork(ticker: string, key: string, agent: string) {
  const start = Date.now();
  const { data: row, error } = await supabaseAdmin
    .from("network_builds")
    .select("*")
    .eq("ticker", ticker)
    .maybeSingle();
  if (error) throw new Error("Unable to read map build progress.");
  if (row?.status === "done") return { status: "done", message: "Map data is already built." };
  if (row?.status === "running" && Date.now() - Date.parse(row.updated_at) < 600000)
    return { status: "busy", message: row.message ?? "A map build is already running." };
  const initial = {
    ticker,
    status: "running",
    message: "Finding the latest proxy statement…",
    updated_at: new Date().toISOString(),
  };
  const claim = row
    ? await supabaseAdmin
        .from("network_builds")
        .update(initial)
        .eq("ticker", ticker)
        .eq("updated_at", row.updated_at)
        .select("updated_at")
        .maybeSingle()
    : await supabaseAdmin.from("network_builds").insert(initial).select("updated_at").maybeSingle();
  if (claim.error?.code === "23505" || (!claim.error && !claim.data))
    return { status: "busy", message: "A map build is already running." };
  if (claim.error || !claim.data) throw new Error("Unable to start map extraction.");
  let version = claim.data.updated_at;
  let meta: BuildMeta | null =
    row?.metadata &&
    typeof row.metadata === "object" &&
    !Array.isArray(row.metadata) &&
    row.metadata["source"] === "sec-edgar"
      ? (row.metadata as unknown as BuildMeta)
      : null;
  const save = async (status: string, message: string) => {
    const { data: saved, error } = await supabaseAdmin
      .from("network_builds")
      .update({
        status,
        message,
        updated_at: new Date().toISOString(),
        metadata: (meta ?? {}) as unknown as Json,
      })
      .eq("ticker", ticker)
      .eq("updated_at", version)
      .select("updated_at")
      .maybeSingle();
    if (error || !saved)
      throw new Error("This map build was interrupted or replaced. Resume from the map page.");
    version = saved.updated_at;
  };
  try {
    if (!meta?.proxy_complete) {
      const filing = await fetchLatestProxy(ticker, agent, (m) => save("running", m));
      await save("running", "Extracting people and disclosed relationships…");
      const { extracted, model } = await extractNetwork(filing, key, (m) => save("running", m));
      const { data: reports } = await supabaseAdmin
        .from("reports")
        .select("ticker,report")
        .eq("status", "done");
      const analysed = (reports ?? []).flatMap((r) => {
        const j = r.report as unknown as { meta?: { company?: string } };
        return j?.meta?.company ? [{ name: j.meta.company, ticker: r.ticker }] : [];
      });
      const snapshot = await toSnapshot(extracted, filing, analysed);
      const { error } = await supabaseAdmin.rpc("save_network_snapshot", {
        payload: {
          ticker,
          people: snapshot.people,
          orgs: snapshot.orgs,
          edges: snapshot.edges,
        } as unknown as Json,
      });
      if (error) throw new Error("Unable to save relationship evidence.");
      meta = {
        source: "sec-edgar",
        company: filing.company,
        model,
        filing_url: filing.url,
        filing_date: filing.filing_date,
        citations_total: snapshot.citations_total,
        citations_verified: snapshot.citations_verified,
        seconds: 0,
        proxy_complete: true,
        people_details: extracted.people,
        vote_filings: [],
        vote_completed: [],
        vote_errors: {},
        votes_total: 0,
        votes_verified: 0,
        warnings: [],
      };
      try {
        meta.vote_filings = await voteFilings(filing.cik, agent);
      } catch (e) {
        meta.warnings.push(
          "Voting index unavailable: " + (e instanceof Error ? e.message : "SEC request failed"),
        );
      }
      await save("partial", "Relationships saved. Reading shareholder election history…");
      // Release after proxy extraction: the next short invocation processes a voting filing.
      meta.seconds += (Date.now() - start) / 1000;
      const status = meta.vote_filings.length ? "partial" : "done";
      if (!meta.vote_filings.length)
        meta.warnings.push(
          "No eligible 8-K Item 5.07 filings were available in the three-year window.",
        );
      await save(
        status,
        status === "done"
          ? "Map data complete; voting coverage limited."
          : "Relationships complete; continue voting-history extraction.",
      );
      return {
        status,
        message:
          status === "done"
            ? "Map data complete."
            : "Relationships saved; continuing voting history.",
      };
    }
    const next = meta.vote_filings.find((f) => !meta?.vote_completed.includes(f.url));
    if (next) {
      await save("running", `Reading ${next.year} shareholder election results…`);
      try {
        const result = await extractVotes(next, ticker, key, agent, (m) => save("running", m));
        for (const person of result.people) {
          const { error } = await supabaseAdmin
            .from("network_people")
            .upsert(person, { onConflict: "normalised_name", ignoreDuplicates: true });
          if (error) throw new Error("Unable to store director identity.");
        }
        if (result.votes.length) {
          const { error } = await supabaseAdmin.from("director_votes").upsert(result.votes);
          if (error) throw new Error("Unable to save election results.");
        }
        meta.votes_total += result.votes.length;
        meta.votes_verified += result.votes.filter((v) => v.verified).length;
        if (!result.votes.length)
          meta.warnings.push(
            `${next.year}: no complete for/against election rows; withheld-only or missing-count tables are not charted.`,
          );
        delete meta.vote_errors[next.url];
      } catch (e) {
        meta.vote_errors[next.url] = e instanceof Error ? e.message : "Election extraction failed";
        meta.warnings.push(`${next.year}: election extraction failed; this filing is not charted.`);
      }
      meta.vote_completed.push(next.url);
    }
    meta.seconds += (Date.now() - start) / 1000;
    const status = meta.vote_completed.length === meta.vote_filings.length ? "done" : "partial";
    await save(
      status,
      status === "done"
        ? "Map data complete."
        : "Election filing saved; continue to the next filing.",
    );
    return {
      status,
      message: status === "done" ? "Map data complete." : "Election filing saved; continuing.",
    };
  } catch (e) {
    const message = e instanceof Error ? e.message : "Map extraction failed.";
    await save("error", message);
    return { status: "error", message };
  }
}
