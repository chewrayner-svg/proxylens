export const STALE_MS = 10 * 60 * 1000;

export function analysisState(row: { status: string; updated_at: string } | null, now = Date.now()) {
  if (row?.status === "done") return "done";
  if (row?.status === "running" && now - Date.parse(row.updated_at) < STALE_MS) return "running";
  return "restart";
}

export function missingConfiguration(config: { secUserAgent?: string; anthropicKey?: string }) {
  if (!config.secUserAgent) return "SEC_USER_AGENT is not configured. Add it in Project Settings → Secrets, then publish the app.";
  if (!config.anthropicKey) return "The second Anthropic key (ANTHROPIC_API_KEY_2 or anthrpic_API_Key_2) is not configured. Add it in Project Settings → Secrets, then publish the app.";
  return null;
}