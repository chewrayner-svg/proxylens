// Split modules from an older preview/deployment can reference exports that no
// longer exist. Reload once to obtain a consistent graph, never for other errors.
const RELOAD_KEY = "proxylens:module-reload";
const RELOAD_COOLDOWN_MS = 60_000;

export function isModuleLoadError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return /No factory registered for module .+|Importing binding name .+ is not found|does not provide an export named|Failed to fetch dynamically imported module|Importing a module script failed|Loading chunk .+ failed|null is not an object \(evaluating 'resolveDispatcher\(\)\.useState'\)/i.test(message);
}

export function recoverModuleLoad(
  error: unknown,
  storage: Pick<Storage, "getItem" | "setItem">,
  reload: () => void,
  now = Date.now(),
): boolean {
  if (!isModuleLoadError(error)) return false;
  try {
    const previous = storage.getItem(RELOAD_KEY);
    if (previous !== null && now - Number(previous) < RELOAD_COOLDOWN_MS) return false;
    storage.setItem(RELOAD_KEY, String(now));
    reload();
    return true;
  } catch {
    // Storage may be disabled. Keep the existing manual recovery screen.
    return false;
  }
}