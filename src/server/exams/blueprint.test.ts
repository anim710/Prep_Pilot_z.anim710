import { describe, expect, it } from "vitest";
import { DEFAULT_RULES, blueprintRulesSchema, totalMarks, unsupportedBeforePhase2 } from "./blueprint";

describe("totalMarks", () => {
  it("adds each section at its own rate, falling back to the blueprint's, in exact decimals", () => {
    expect(totalMarks("1", [{ questionCount: 3, marksPerQuestion: null }, { questionCount: 3, marksPerQuestion: "0.1" }])).toBe("3.30");
    expect(totalMarks("0.25", [{ questionCount: 7, marksPerQuestion: null }])).toBe("1.75");
  });
});

describe("blueprintRulesSchema", () => {
  it("accepts the defaults and rejects unknown keys", () => {
    expect(blueprintRulesSchema.parse(DEFAULT_RULES)).toEqual(DEFAULT_RULES);
    expect(blueprintRulesSchema.safeParse({ ...DEFAULT_RULES, showAnswers: true }).success).toBe(false);
  });
});

describe("unsupportedBeforePhase2", () => {
  const plain = { position: 0, questionTypes: ["MCQ"], hasDifficultyMix: false, hasMarkOverride: false, hasTimeLimit: false };

  it("passes a whole-paper MCQ section", () => {
    expect(unsupportedBeforePhase2([plain])).toEqual([]);
  });

  it("names every feature the Phase 1 exam screen can't run yet", () => {
    const problems = unsupportedBeforePhase2([
      { ...plain, position: 1, questionTypes: ["MCQ", "WRITTEN"], hasDifficultyMix: true, hasMarkOverride: true, hasTimeLimit: true },
    ]);
    expect(problems).toHaveLength(4);
    expect(problems[0]).toMatch(/^Section 2: only MCQ/);
  });
});
