import { describe, expect, it } from "vitest";
import { pickRandom, scoreAnswers } from "./scoring";

describe("scoreAnswers", () => {
  const rules = { marksPerQuestion: "1", negativeMarkPerWrong: "0.25" };

  it("adds marks for correct, deducts for wrong, ignores skipped", () => {
    const result = scoreAnswers(
      [
        { selectedOptionId: "a", correctOptionId: "a" },
        { selectedOptionId: "a", correctOptionId: "a" },
        { selectedOptionId: "b", correctOptionId: "a" },
        { selectedOptionId: null, correctOptionId: "a" },
      ],
      rules,
    );
    expect(result).toEqual({ correct: 2, wrong: 1, skipped: 1, score: "1.75" });
  });

  it("avoids floating point drift with fractional negative marks", () => {
    const tenWrong = Array.from({ length: 10 }, () => ({ selectedOptionId: "x", correctOptionId: "y" }));
    expect(scoreAnswers(tenWrong, { marksPerQuestion: "1", negativeMarkPerWrong: "0.1" }).score).toBe("-1.00");
  });

  it("scores an empty or fully skipped paper as zero", () => {
    expect(scoreAnswers([], rules).score).toBe("0.00");
    expect(scoreAnswers([{ selectedOptionId: null, correctOptionId: "a" }], rules)).toEqual({
      correct: 0, wrong: 0, skipped: 1, score: "0.00",
    });
  });
});

describe("pickRandom", () => {
  const sequence = (values: number[]) => {
    const queue = [...values];
    return () => queue.shift() ?? 0;
  };

  it("returns the requested number of distinct items", () => {
    const picked = pickRandom(["a", "b", "c", "d", "e"], 3, () => 0.5);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
  });

  it("is deterministic for a given random source", () => {
    const values = [0.9, 0.1, 0.5, 0.3];
    expect(pickRandom(["a", "b", "c", "d"], 2, sequence(values))).toEqual(
      pickRandom(["a", "b", "c", "d"], 2, sequence(values)),
    );
  });

  it("throws when the pool is smaller than the request", () => {
    expect(() => pickRandom(["a"], 2)).toThrow(RangeError);
  });

  it("does not mutate the input", () => {
    const pool = ["a", "b", "c"];
    pickRandom(pool, 3);
    expect(pool).toEqual(["a", "b", "c"]);
  });
});
