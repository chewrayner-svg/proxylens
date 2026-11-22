import { describe, it, expect } from "vitest";
import { z } from "zod";
const permissionError = z.object({ code: z.literal("42501") });
// Live public-access regression. Invalid empty writes cannot create a fixture row.
function config() {
  const url = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"];
  if (!url || !key) throw new Error("Public-access test configuration is unavailable.");
  return { url, headers: { apikey: key, "content-type": "application/json" } };
}
describe("public network access", () => {
  for (const table of [
    "network_people",
    "network_orgs",
    "network_edges",
    "director_votes",
    "network_builds",
  ]) {
    it(`${table} allows public reads`, async () => {
      const { url, headers } = config();
      const response = await fetch(`${url}/rest/v1/${table}?select=*&limit=1`, { headers });
      expect(response.status).toBe(200);
      expect(Array.isArray(await response.json())).toBe(true);
    });
    it(`${table} refuses public writes`, async () => {
      const { url, headers } = config();
      const response = await fetch(`${url}/rest/v1/${table}`, {
        method: "POST",
        headers,
        body: "{}",
      });
      expect([401, 403]).toContain(response.status);
      expect(permissionError.parse(await response.json()).code).toBe("42501");
    });
  }
  it("refuses public snapshot replacement", async () => {
    const { url, headers } = config();
    const response = await fetch(`${url}/rest/v1/rpc/save_network_snapshot`, {
      method: "POST",
      headers,
      body: JSON.stringify({ payload: { ticker: "ZZDENIED", people: [], orgs: [], edges: [] } }),
    });
    expect([401, 403]).toContain(response.status);
    expect(permissionError.parse(await response.json()).code).toBe("42501");
  });
});
