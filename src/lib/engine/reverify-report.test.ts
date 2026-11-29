import { describe, expect, it } from "vitest";
import { fixture } from "../house-policy/policy.test";
import { evaluateReport } from "../house-policy/evaluate";
import { DEFAULT_POLICY } from "../house-policy/policy";
import { reverifyReport } from "./reverify-report";
import { verifyQuote } from "./scoring";

describe("Chinese report verification", () => {
  it("verifies all seven Kweichow citations despite PDF layout whitespace", () => {
    const quotes = [
      "在本协议约定的商标许可使用期间， 商标许可使用费的收费比例为 1.5%。",
      "股东会审议本项议案时， 关联股东将回避表决。",
      "为公司发生的日常关联交易为生产经营所需发生的正常交易， 定价原则合理",
      "公司因财务造假等错报对财务报告进行追溯重述时，应当及时对董事和高级管理人员绩效年薪和任期激励收入予以重新考核并相应追回超额发放部分。",
      "其中绩效年薪占比原则上不低于基本年薪与绩效年薪总额的百分之五十。",
      "全年未发生一般以上生产安全事故、 一般以上火灾事故安全风险。",
      "公司第四届董事会提名陈华、王莉、周雪为第五届董事会董事候选人。",
    ];
    for (const quote of quotes) {
      const document = quote.replace(/\s/g, "").replace(/([\u4e00-\u9fff])/g, "$1 \n").replace("1.5%", "１．５％");
      expect(verifyQuote(quote, 1, [document])).toEqual([true, 1]);
    }
  });
  it("lets verified Chinese independence evidence trigger the unchanged two-thirds rule", () => {
    const report = fixture();
    if (!report.facts) throw new Error("Missing fixture facts");
    const director = report.facts.directors[0];
    if (!director) throw new Error("Missing director");
    const quote = "公司第五届董事会由七名董事组成（含三名独立董事、一名职工董事）";
    report.facts.directors = Array.from({ length: 7 }, (_, i) => ({
      ...structuredClone(director), name: `Director ${i}`,
      independent: { value: i < 3, evidence_quote: quote, page: 1, verified: false },
    }));
    expect(evaluateReport(report, DEFAULT_POLICY).flags.some(f => f.rule_id === "independence")).toBe(false);
    const updated = reverifyReport(report, ["公司 第五届董事会由七名董事组成（含三名独立 董事、一名职工 董事）"]);
    const finding = evaluateReport(updated, DEFAULT_POLICY).flags.find(f => f.rule_id === "independence");
    expect(finding?.severity).toBe("high");
    expect(finding?.penalty).toBe(44);
    expect(updated.score.board_independence_pct).toBe(43);
    expect(updated.score.directors_total).toBe(7);
    expect(report.facts.directors.every(d => d.independent.verified === false)).toBe(true);
  });
});