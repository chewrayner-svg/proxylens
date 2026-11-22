import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchOwnership } from "./companies-house.server";
import { corporateParentNumber, pscKind } from "./ownership";
import type { CHProfile, CHItem } from "./companies-house.server";
const claim = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client.server", () => ({ supabaseAdmin: { rpc: claim } }));
const profile: CHProfile = { company_name: "Child", company_number: "08130873", company_status: "active", date_of_creation: "2000-01-01" };
const parent = (number: string): CHItem => ({ name: "Parent", kind: "corporate-entity-person-with-significant-control", identification: { registration_number: number, country_registered: "England and Wales" }, natures_of_control: ["ownership-of-shares-75-to-100-percent"] });
afterEach(() => { vi.clearAllMocks(); vi.unstubAllGlobals(); });
describe("ownership register tracing", () => {
  it("classifies all PSC kinds explicitly rather than inferring individuals from names", () => {
    expect(pscKind({ kind: "individual-person-with-significant-control" })).toBe("individual");
    expect(pscKind(parent("12711328"))).toBe("corporate entity");
    expect(pscKind({ kind: "legal-person-person-with-significant-control" })).toBe("legal person");
    expect(pscKind({ kind: "super-secure-person-with-significant-control" })).toBe("super-secure");
    expect(pscKind({ name: "Alex" })).toBe("unknown");
  });
  it("uses UK registration numbers without treating foreign companies as UK parents", () => {
    expect(corporateParentNumber(parent("12711328"))).toBe("12711328");
    expect(corporateParentNumber({ ...parent("12711328"), identification: { registration_number: "12711328", country_registered: "United States" } })).toBeUndefined();
  });
  it("stops after three parent levels, caps extra requests, and claims each request", async () => {
    claim.mockResolvedValue({ data: true, error: null });
    let profiles = 0;
    const fetcher = vi.fn(async (url: string) => {
      if (url.includes("statements")) return Response.json({ items: [] });
      if (url.includes("persons-with-significant-control")) return Response.json({ items: [parent(String(20000000 + profiles))] });
      profiles++;
      return Response.json({ ...profile, company_number: String(10000000 + profiles) });
    });
    vi.stubGlobal("fetch", fetcher);
    const limitations: string[] = [];
    const result = await fetchOwnership(profile, [parent("12711328")], "test-key", limitations);
    expect(result).toHaveLength(4);
    expect(profiles).toBe(3);
    expect(fetcher.mock.calls.length).toBeLessThanOrEqual(13);
    expect(claim).toHaveBeenCalledTimes(fetcher.mock.calls.length);
    expect(limitations).toContain("Ownership tracing stops after three parent levels; ultimate individual control may remain unresolved.");
  });
  it("stops on circular ownership without repeated requests", async () => {
    claim.mockResolvedValue({ data: true, error: null });
    const fetcher = vi.fn().mockResolvedValue(Response.json({ items: [] }));
    vi.stubGlobal("fetch", fetcher);
    const limitations: string[] = [];
    const chain = await fetchOwnership(profile, [parent("08130873")], "test-key", limitations);
    expect(chain).toHaveLength(1);
    expect(fetcher).toHaveBeenCalledTimes(1);
    expect(limitations).toContain("A circular ownership reference prevented further tracing.");
  });
});