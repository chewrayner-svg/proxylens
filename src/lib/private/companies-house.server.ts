export type CHItem = {
  [key: string]: unknown;
  name?: string;
  title?: string;
  appointed_on?: string;
  resigned_on?: string;
  officer_role?: string;
  ceased_on?: string;
  natures_of_control?: string[];
  date?: string;
  description?: string;
  type?: string;
  links?: { officer?: { appointments?: string }; self?: string };
  appointed_to?: { company_name?: string; company_number?: string; company_status?: string };
  status?: string;
  persons_entitled?: { name?: string }[];
};
export type CHProfile = {
  company_name: string;
  company_number: string;
  company_status: string;
  date_of_creation: string;
  accounts?: { next_accounts?: { overdue?: boolean; due_on?: string } };
  confirmation_statement?: { overdue?: boolean; next_due?: string };
};
export type CHData = {
  profile: CHProfile;
  officers: CHItem[];
  pscs: CHItem[];
  filings: CHItem[];
  charges: CHItem[];
  appointments: { name: string; items: CHItem[] }[];
  limitations: string[];
};
import { MAX_DIRECTORS } from "./types";
const BASE = "https://api.company-information.service.gov.uk";
export async function chGet(path: string, key: string) {
  if (!/^\/(company\/|search\/companies|officers\/)/.test(path))
    throw new Error("Unsupported register request.");
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const budget = await supabaseAdmin.rpc("claim_register_request");
  if (budget.error) throw new Error("Unable to check the register request budget.");
  if (!budget.data)
    throw new Error(
      "Companies House request limit reached (600 per five minutes). Please wait before trying again.",
    );
  const r = await fetch(BASE + path, {
    headers: { Authorization: "Basic " + btoa(key + ":") },
    redirect: "manual",
  });
  if (!r.ok) {
    if (r.status === 404 && path.endsWith("/charges")) return { items: [] };
    throw new Error(
      `Companies House (${r.status}): ${r.status === 401 ? "The saved API key was not accepted." : r.status === 429 ? "Rate limit reached. Please wait five minutes before trying again." : "Unable to read the public register."}`,
    );
  }
  return r.json();
}
async function list(
  path: string,
  key: string,
  limit = 1000,
): Promise<{ items: CHItem[]; truncated: boolean }> {
  const items: CHItem[] = [];
  let total = Infinity;
  while (items.length < total && items.length < limit) {
    const r = await chGet(
      `${path}${path.includes("?") ? "&" : "?"}items_per_page=100&start_index=${items.length}`,
      key,
    );
    const batch: CHItem[] = r.items ?? [];
    items.push(...batch);
    total = r.total_results ?? r.total_count ?? items.length;
    if (!batch.length) break;
  }
  return { items, truncated: total > items.length };
}
export async function fetchCompany(number: string, key: string): Promise<CHData> {
  const profile = (await chGet("/company/" + number, key)) as CHProfile;
  const officers = await list(`/company/${number}/officers`, key);
  const pscs = await list(`/company/${number}/persons-with-significant-control`, key);
  const filings = await list(`/company/${number}/filing-history`, key, 100);
  const charges = await list(`/company/${number}/charges`, key);
  const current = officers.items.filter(
    (i) =>
      !i.resigned_on &&
      ["director", "corporate-director", "nominee-director"].includes(i.officer_role ?? ""),
  );
  const appointments: CHData["appointments"] = [];
  const limitations: string[] = [
    "Public register data does not establish board independence, wrongdoing, or the quality of private agreements. Filing descriptions do not always establish whether a filing was late. Recent filing history is limited to 100 entries.",
  ];
  for (const director of current.slice(0, MAX_DIRECTORS)) {
    const link = director.links?.officer?.appointments;
    if (!link) {
      limitations.push(`Appointments unavailable for ${director.name ?? "a director"}.`);
      continue;
    }
    const results = await list(link, key);
    appointments.push({ name: director.name ?? "Unnamed director", items: results.items });
    if (results.truncated)
      limitations.push(`Appointment history for ${director.name ?? "a director"} is incomplete.`);
  }
  if (current.length > MAX_DIRECTORS)
    limitations.push(
      `Other appointments checked for the first ${MAX_DIRECTORS} current directors only.`,
    );
  if (officers.truncated || pscs.truncated || charges.truncated)
    limitations.push("A register list exceeded 1,000 entries; related checks are incomplete.");
  return {
    profile,
    officers: officers.items,
    pscs: pscs.items,
    filings: filings.items,
    charges: charges.items,
    appointments,
    limitations,
  };
}
