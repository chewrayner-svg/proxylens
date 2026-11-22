export function normalisePerson(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((x) => x && !/^(dr|mr|mrs|ms|jr|sr|ii|iii|iv|phd|md)$/.test(x) && x.length > 1)
    .join(" ");
}
export function normaliseOrg(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((x) => x && !/^(the|inc|incorporated|corp|corporation|llc|plc|ltd|limited)$/.test(x))
    .join(" ");
}
export async function entityId(type: string, name: string) {
  const hash = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(type + ":" + name)),
  );
  const h = [...hash]
    .slice(0, 16)
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20, 32)}`;
}
