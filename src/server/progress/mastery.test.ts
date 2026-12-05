import { describe, expect, it } from "vitest";
import { summarizeMastery, WEAK_TOPIC } from "./mastery";

const tally = (topic: string, correct: number, wrong: number, skipped = 0) => ({
  topicId: topic,
  track: "T",
  subject: "S",
  topic,
  correct,
  wrong,
  skipped,
});

describe("summarizeMastery", () => {
  it("computes accuracy over answered questions only, rounded to a whole percent", () => {
    const { topics } = summarizeMastery([tally("a", 2, 1, 5)]);
    expect(topics[0]).toMatchObject({ seen: 8, answered: 3, accuracy: 67 });
  });

  it("reports no accuracy for a topic whose questions were all skipped", () => {
    const { topics, weakest } = summarizeMastery([tally("a", 0, 0, 4)]);
    expect(topics[0].accuracy).toBeNull();
    expect(weakest).toEqual([]);
  });

  it("flags weak topics only with enough answers, weakest first", () => {
    const { weakest } = summarizeMastery([
      tally("fine", 3, 1),
      tally("bad", 0, 3),
      tally("shaky", 1, 2),
      tally("too-few", 0, WEAK_TOPIC.minAnswered - 1),
    ]);
    expect(weakest.map((t) => t.topic)).toEqual(["bad", "shaky"]);
  });

  it("keeps every weak topic in `weak` while `weakest` shows only the top few", () => {
    const many = Array.from({ length: WEAK_TOPIC.show + 2 }, (_, i) => tally(`w${i}`, 0, 3));
    const { weak, weakest } = summarizeMastery(many);
    expect(weak).toHaveLength(WEAK_TOPIC.show + 2);
    expect(weakest).toHaveLength(WEAK_TOPIC.show);
  });

  it("totals every topic into an overall summary", () => {
    const { overall } = summarizeMastery([tally("a", 2, 1, 1), tally("b", 1, 0, 0)]);
    expect(overall).toEqual({ seen: 5, answered: 4, correct: 3, accuracy: 75 });
  });

  it("handles no history", () => {
    expect(summarizeMastery([])).toEqual({
      topics: [],
      weak: [],
      weakest: [],
      overall: { seen: 0, answered: 0, correct: 0, accuracy: null },
    });
  });
});
