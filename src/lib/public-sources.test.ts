import { beforeEach, describe, expect, it, vi } from "vitest";

type Row = {
  ticker: string;
  status: string;
  report: unknown;
  updated_at: string;
  message?: string;
};
const state = vi.hoisted(() => ({
  rows: new Map<string, unknown>(),
  clock: 0,
  fail: false,
  runs: 0,
}));

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    let parse = (d: unknown) => d;
    const api = {
      inputValidator: (fn: (d: unknown) => unknown) => ((parse = fn), api),
      handler: (fn: (ctx: { data: unknown }) => unknown) => (input: { data: unknown }) =>
        fn({ data: parse(input.data) }),
    };
    return api;
  },
}));
vi.mock("@/integrations/supabase/client.server", () => {
  const rows = state.rows as Map<string, Row>;
  const stamp = () => new Date(Date.now() + ++state.clock).toISOString();
  const from = () => {
    const where: Record<string, string> = {};
    let patch: Partial<Row> | null = null;
    let insert: Row | null = null;
    const query = {
      select: () => query,
      insert: (r: Row) => ((insert = r), query),
      update: (p: Partial<Row>) => ((patch = p), query),
      eq: (k: string, v: string) => ((where[k] = v), query),
      maybeSingle: async () => {
        if (insert) {
          if (rows.has(insert.ticker)) return { data: null, error: { code: "23505" } };
          rows.set(insert.ticker, { ...insert, updated_at: stamp() });
          return { data: rows.get(insert.ticker), error: null };
        }
        const row = rows.get(where["ticker"] ?? "");
        if (!row || (where["updated_at"] && row.updated_at !== where["updated_at"]))
          return { data: null, error: null };
        if (patch) Object.assign(row, patch, { updated_at: stamp() });
        return { data: { ...row }, error: null };
      },
    };
    return query;
  };
  return { supabaseAdmin: { from } };
});
vi.mock("./engine/analyzer.server", async () => {
  const { SCORING_VERSION } = await import("./engine/scoring");
  return {
    analyse: async (filing: { company: string }) => {
      state.runs++;
      if (state.fail) throw new Error("Model unavailable");
      return { meta: { company: filing.company, scoring_version: SCORING_VERSION } };
    },
  };
});
vi.mock("./network/build.server", () => ({ buildCompanyNetwork: async () => undefined }));

import { analyseUploadedReport } from "./public-sources.functions";

const upload = (company: string, pages: string[]) =>
  analyseUploadedReport({ data: { company, pages } });
const saved = (id: string) => state.rows.get(id) as Row;

describe("public annual report uploads", () => {
  beforeEach(() => {
    state.rows.clear();
    state.fail = false;
    state.runs = 0;
    vi.stubEnv("ANTHROPIC_API_KEY_2", "test-key");
  });
  it("keeps both reports when company names share their first letters", async () => {
    const a = await upload("Standard Chartered", ["Chartered board"]);
    const b = await upload("Standard Life", ["Life board"]);
    expect(a.status).toBe("done");
    expect(b.status).toBe("done");
    expect(saved(a.id).report).toMatchObject({ meta: { company: "Standard Chartered" } });
    expect(saved(b.id).report).toMatchObject({ meta: { company: "Standard Life" } });
  });
  it("keeps the earlier report when a newer document for the same company fails", async () => {
    const old = await upload("Kweichow Moutai", ["2024 report"]);
    state.fail = true;
    const failed = await upload("Kweichow Moutai", ["2025 report"]);
    expect(failed.status).toBe("error");
    expect(saved(old.id)).toMatchObject({
      status: "done",
      report: { meta: { company: "Kweichow Moutai" } },
    });
  });
  it("opens the finished report without a second paid run when the same document is uploaded again", async () => {
    const first = await upload("Kweichow Moutai", ["2024 report"]);
    state.fail = true;
    expect(await upload("Kweichow Moutai", ["2024 report"])).toEqual(first);
    expect(state.runs).toBe(1);
  });
  it("lets a failed upload be retried", async () => {
    state.fail = true;
    const failed = await upload("Kweichow Moutai", ["2024 report"]);
    state.fail = false;
    expect(await upload("Kweichow Moutai", ["2024 report"])).toEqual({
      id: failed.id,
      status: "done",
    });
  });
});
