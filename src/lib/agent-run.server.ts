import { runAgent } from "./agent/agent/runAgent";
import { createLlm } from "./agent/agent/llm/index";
import type { Llm } from "./agent/agent/llm/types";
import { createEdgar } from "./agent/edgar/index";
import type { Seed, StepEvent, Result } from "./agent/agent/types";

export type AgentCreds = { secUserAgent: string; deepseekKey?: string | undefined; anthropicKey?: string | undefined };

/** DeepSeek first; on any provider error switch permanently to Claude Haiku on the second key. */
function fallbackLlm(creds: AgentCreds, onSwitch: () => void): Llm {
  const primary = creds.deepseekKey
    ? createLlm({ provider: "openai-compatible", baseUrl: "https://api.deepseek.com", apiKey: creds.deepseekKey, model: "deepseek-flash" })
    : null;
  const backup = creds.anthropicKey
    ? createLlm({ provider: "anthropic", anthropicApiKey: creds.anthropicKey, anthropicModel: "claude-haiku-5-5" })
    : null;
  let current = primary ?? backup;
  if (!current) throw new Error("No model credentials configured");
  return {
    get name() { return current?.name ?? "Unavailable"; },
    async next(req) {
      try {
        if (!current) throw new Error("No model credentials configured");
        return await current.next(req);
      } catch (e) {
        if (current === primary && backup) { current = backup; onSwitch(); return current.next(req); }
        throw e;
      }
    },
  };
}

export async function runAgentStream(ticker: string, seeds: Seed[], creds: AgentCreds, emit: (line: unknown) => void): Promise<Result> {
  const llm = fallbackLlm(creds, () => emit({ kind: "provider", provider: "Claude Haiku (fallback)" }));
  emit({ kind: "provider", provider: creds.deepseekKey ? "DeepSeek" : "Claude Haiku" });
  return runAgent({
    ticker,
    seeds,
    budget: { toolCalls: 16, seconds: 150 },
    llm,
    edgar: createEdgar({ userAgent: creds.secUserAgent }),
    onStep: (event: StepEvent) => emit({ kind: "step", event }),
  });
}

export async function runSingleInvestigation(ticker: string, seed: Seed, creds: AgentCreds, emit: (line: import('./investigation').InvestigationMessage) => void): Promise<Result> {
  const { observeInvestigation } = await import('./investigation-observer.server');
  const { INVESTIGATION_LIMITS } = await import('./investigation');
  const llm = fallbackLlm(creds, () => emit({ kind: 'provider', provider: 'Claude Haiku (fallback)' }));
  emit({ kind: 'provider', provider: creds.deepseekKey ? 'DeepSeek' : 'Claude Haiku' });
  const observed = observeInvestigation(llm, createEdgar({ userAgent: creds.secUserAgent }), emit);
  return runAgent({ ticker, seeds: [seed], budget: { toolCalls: INVESTIGATION_LIMITS.calls, seconds: 150 },
    llm: observed.llm, edgar: observed.edgar, onStep: observed.onStep });
}
