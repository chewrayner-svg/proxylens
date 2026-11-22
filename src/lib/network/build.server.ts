import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { secGet, htmlToPages, type Filing } from "../engine/edgar.server";
import { fetchGovernanceSource } from "../engine/sources.server";
import { verifyElection, supportPercent } from "./verification";
import { extractNetwork, toSnapshot, voteFilings, extractVotes } from "./extract.server";
import type { BuildMeta } from "./types";
import type { Json } from "@/integrations/supabase/types";
// Each invocation saves the proxy and at most one 8-K. Continuations resume durable checkpoints.
export async function buildCompanyNetwork(
  ticker: string,
  key: string,
  agent: string,
  deepseekKey?: string,
  rebuild = false,
  opts: { chKey?: string; filing?: Filing } = {},
) {
  const start = Date.now();
  const { data: row, error } = await supabaseAdmin
    .from("network_builds")
    .select("*")
    .eq("ticker", ticker)
    .maybeSingle();
  if (error) throw new Error("Unable to read map build progress.");
  const { data: pendingVotes } =
    row?.status === "done" && !rebuild
      ? await supabaseAdmin
          .from("director_votes")
          .select("*")
          .eq("ticker", ticker)
          .eq("verified", false)
      : { data: null };
  if (row?.status === "done" && !rebuild && !pendingVotes?.length)
    return { status: "done", message: "Map data is already built." };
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
    !rebuild &&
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
    if (row?.status === "done" && !rebuild && meta && pendingVotes?.length) {
      const { data: people } = await supabaseAdmin.from("network_people").select("id,name");
      for (const url of [...new Set(pendingVotes.map((v) => v.filing_url))]) {
        await save("running", "Rechecking stored election counts against the SEC filing…");
        const pages = htmlToPages(await (await secGet(url, agent)).text());
        for (const vote of pendingVotes.filter((v) => v.filing_url === url)) {
          const name = people?.find((p) => p.id === vote.person_id)?.name;
          if (!name) continue;
          const [verified, page] = verifyElection(
            {
              year: vote.year,
              director: name,
              votes_for: vote.for,
              votes_against: vote.against,
              abstentions: vote.abstain,
              broker_non_votes: vote.broker_non_votes,
              evidence_quote: vote.evidence_quote,
              page: vote.page,
            },
            pages,
          );
          const { error } = await supabaseAdmin
            .from("director_votes")
            .update({
              verified,
              page,
              support_pct: verified ? supportPercent(vote.for, vote.against) : null,
            })
            .eq("ticker", ticker)
            .eq("person_id", vote.person_id)
            .eq("year", vote.year)
            .eq("filing_url", url);
          if (error) throw new Error("Unable to save rechecked election evidence.");
        }
      }
      const { data: votes } = await supabaseAdmin
        .from("director_votes")
        .select("verified")
        .eq("ticker", ticker);
      meta.votes_total = votes?.length ?? meta.votes_total;
      meta.votes_verified = votes?.filter((v) => v.verified).length ?? meta.votes_verified;
      meta.seconds += (Date.now() - start) / 1000;
      await save("done", "Stored election evidence rechecked without a new AI call.");
      return { status: "done", message: "Stored election evidence rechecked." };
    }
    if (!meta?.proxy_complete) {
      const filing = opts.filing ?? (await fetchGovernanceSource(ticker, { ...(agent ? { agent } : {}), ...(opts.chKey ? { chKey: opts.chKey } : {}) }, (m) => save("running", m)));
      await save("running", "Extracting people and disclosed relationships…");
      const { extracted, model } = await extractNetwork(
        filing,
        key,
        (m) => save("running", m),
        deepseekKey,
      );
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
        if (filing.cik && agent) meta.vote_filings = await voteFilings(filing.cik, agent);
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
        const result = await extractVotes(
          next,
          ticker,
          key,
          agent,
          (m) => save("running", m),
          deepseekKey,
        );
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
        meta.vote_models = { ...meta.vote_models, [next.url]: result.model };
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
