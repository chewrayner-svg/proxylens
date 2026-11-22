import { describe, it, expect } from "vitest";
import { reconstructFacts } from "./facts.server";
describe("fact decoding", () => {
  it("turns a wrongly typed model value into an empty fact instead of failing", () => {
    const facts = reconstructFacts({
      directors: [],
      transaction_ids: [],
      resolutions: [],
      facts: [
        { field: "lead_independent_director", subject: "", value_json: '"Yes"', evidence_quote: "q", page: 1 },
        { field: "ceo_is_chair", subject: "", value_json: "true", evidence_quote: "q", page: 1 },
      ],
    });
    expect(facts.lead_independent_director.value).toBeNull();
    expect(facts.ceo_is_chair.value).toBe(true);
  });
});
