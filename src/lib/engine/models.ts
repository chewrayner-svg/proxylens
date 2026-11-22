// Provider-native IDs: all analysis model choices live here.
export const MODELS = {
  publicFacts: "claude-haiku-5-5",
  proxy: "claude-sonnet-5-5",
  network: "deepseek-flash",
  shareholderVotes: "deepseek-flash",
  confidentialDocument: "claude-sonnet-5-5",
  publicSummary: "deepseek-flash",
  publicSummaryFallback: "claude-haiku-5-5",
  claudeEffort: "high",
  highFallback: "claude-haiku-5-5",
  publicExtractionFallback: "claude-haiku-5-5",
} as const;
export const MODEL_ROUTING = {
  secondKeyNames: ["ANTHROPIC_API_KEY_2", "anthrpic_API_Key_2"],
  deepseekKeyNames: ["DEEPSEEK_API_KEY", "Deepseek_API"],
  opusFallbackBeta: "server-side-fallback-2026-07-01",
  // Conservative input budget with room for instructions and output. Larger filings use Claude.
  deepseekMaxInputBytes: 900000,
  deepseekMaxOutputTokens: 32000,
} as const;
