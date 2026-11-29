import { z } from "zod";
export const privateFlagSchema = z.object({
  category: z.string(),
  severity: z.enum(["high", "medium", "low", "positive"]),
  title: z.string(),
  explanation: z.string(),
  policy_rule: z.string(),
  evidence_quote: z.string(),
  page: z.number().int().min(1),
  verified: z.boolean().optional(),
  evidence_url: z.string().optional(),
  parent_company_number: z.string().optional(),
});
export type PrivateFlag = z.infer<typeof privateFlagSchema>;
export type PrivateScore = {
  coverage?: import('../coverage').ScoreCoverage;
  overall: number;
  grade: string;
  weights: Record<string, number>;
  by_category: Record<string, number>;
};
export type PrivatePerson = {
  name: string;
  role: string;
  appointed: string;
  resigned?: string;
  control?: string[];
  active_appointments?: number;
  dissolved?: number;
  liquidation?: number;
  administration?: number;
};
export type PrivateReport = {
  title: string;
  source: "companies-house" | "document";
  company_number?: string;
  summary: string;
  questions: string[];
  flags: PrivateFlag[];
  score: PrivateScore;
  people: PrivatePerson[];
  ownership_chain?: { name: string; company_number?: string; kind?: string; evidence_url?: string; control?: string[] }[];
  meta: {
    model: string;
    seconds: number;
    generated_at: string;
    citations_verified: number;
    citations_total: number;
    sample?: boolean;
    limitations: string[];
  };
};
export const UK_WEIGHTS = {
  "Filing discipline": 20,
  "Key person": 20,
  Control: 20,
  Board: 15,
  Financial: 15,
  "Track record": 10,
};
export const DOC_WEIGHTS = {
  Control: 20,
  "Key person": 20,
  Board: 20,
  "Investor protections": 20,
  Conflicts: 10,
  Process: 10,
};
export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const CACHE_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_DIRECTORS = 10;
export const summarySchema = z
  .object({ summary: z.string().min(20), questions: z.array(z.string().min(5)).min(5).max(8) })
  .strict();
