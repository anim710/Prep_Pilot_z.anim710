import { describe, expect, it } from "vitest";
import { normalizeForMatch, questionFingerprint } from "./fingerprint";

describe("normalizeForMatch", () => {
  it("treats Bangla and ASCII digits, case, spacing and punctuation alike", () => {
    expect(normalizeForMatch("  What is ১২.৫% of 80? ")).toBe(normalizeForMatch("what is 12.5% of 80"));
  });

  it("keeps decimal points, so 3.5 and 35 differ", () => {
    expect(normalizeForMatch("3.5")).not.toBe(normalizeForMatch("35"));
  });

  it("removes the Bangla danda and zero-width joiners", () => {
    expect(normalizeForMatch("বাংলাদেশের রাজধানী কোথায়।")).toBe(normalizeForMatch("বাংলাদেশের‌ রাজধানী কোথায়"));
  });

  it("unifies composed and decomposed Unicode", () => {
    expect(normalizeForMatch("café")).toBe(normalizeForMatch("café"));
  });
});

describe("questionFingerprint", () => {
  const base = { type: "MCQ", stem: "Capital of Japan?", options: ["Tokyo", "Kyoto", "Osaka"] };

  it("ignores option order and formatting", () => {
    expect(questionFingerprint(base)).toBe(
      questionFingerprint({ type: "MCQ", stem: "capital of japan", options: ["Osaka", "tokyo", "Kyoto."] }),
    );
  });

  it("differs when an option, the stem or the type differs", () => {
    const hash = questionFingerprint(base);
    expect(questionFingerprint({ ...base, options: ["Tokyo", "Kyoto", "Nara"] })).not.toBe(hash);
    expect(questionFingerprint({ ...base, stem: "Capital of Korea?" })).not.toBe(hash);
    expect(questionFingerprint({ ...base, type: "WRITTEN" })).not.toBe(hash);
  });
});
