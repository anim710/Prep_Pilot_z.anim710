import { describe, expect, it } from "vitest";
import type { AiProvider, GenerateRequest } from "./provider";
import { askTutor, createRateLimiter, TUTOR_LIMITS } from "./tutor";

function fakeProvider(reply = "ok") {
  const calls: GenerateRequest[] = [];
  const provider: AiProvider = {
    async generateText(request) {
      calls.push(request);
      return reply;
    },
    async embed() {
      throw new Error("not used");
    },
  };
  return { provider, calls };
}

const code = (c: string) => expect.objectContaining({ name: "AiError", code: c });

describe("askTutor", () => {
  it("sends the question as the final user turn with track context in the system prompt", async () => {
    const { provider, calls } = fakeProvider("Percent means per hundred.");
    const reply = await askTutor(provider, {
      trackName: "Bangladesh Bank Assistant Director",
      history: [{ role: "user", text: "hi" }, { role: "model", text: "Hello!" }],
      message: "  What is a percentage?  ",
    });

    expect(reply).toBe("Percent means per hundred.");
    expect(calls[0].system).toContain("Bangladesh Bank Assistant Director");
    expect(calls[0].turns.at(-1)).toEqual({ role: "user", text: "What is a percentage?" });
    expect(calls[0].turns).toHaveLength(3);
  });

  it("keeps only the most recent history turns", async () => {
    const { provider, calls } = fakeProvider();
    const history = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? "model" : "user", text: `t${i}` }) as const);
    await askTutor(provider, { history, message: "next" });
    expect(calls[0].turns).toHaveLength(TUTOR_LIMITS.maxHistoryTurns + 1);
    expect(calls[0].turns[0].text).toBe(`t${50 - TUTOR_LIMITS.maxHistoryTurns}`);
  });

  it("drops the oldest turns once history exceeds the character budget", async () => {
    const { provider, calls } = fakeProvider();
    const big = "x".repeat(TUTOR_LIMITS.maxHistoryChars / 2);
    const history = [
      { role: "user", text: big },
      { role: "model", text: "a" },
      { role: "user", text: big },
      { role: "model", text: "b" },
    ] as const;
    await askTutor(provider, { history: [...history], message: "next" });
    const sent = calls[0].turns.slice(0, -1);
    // The oldest turn no longer fits; the orphaned model reply "a" goes too so the chat starts with the user.
    expect(sent.map((t) => t.text)).toEqual([big, "b"]);
    expect(sent.reduce((n, t) => n + t.text.length, 0)).toBeLessThanOrEqual(TUTOR_LIMITS.maxHistoryChars);
  });

  it("grounds the answer in numbered library passages with their source and page", async () => {
    const { provider, calls } = fakeProvider();
    await askTutor(provider, {
      history: [],
      message: "When was the Liberation War?",
      passages: [{ resourceId: "r1", title: "History notes", page: 2, content: "The war was fought in 1971." }],
    });
    expect(calls[0].system).toContain('[1] "History notes", page 2: The war was fought in 1971.');
    expect(calls[0].system).toMatch(/cite/i);
  });

  it("tells the model when the library had nothing relevant", async () => {
    const { provider, calls } = fakeProvider();
    await askTutor(provider, { history: [], message: "Explain recursion", passages: [] });
    expect(calls[0].system).toMatch(/no passages/i);
  });

  it("rejects empty or over-long messages without calling the AI", async () => {
    const { provider, calls } = fakeProvider();
    await expect(askTutor(provider, { history: [], message: "   " })).rejects.toEqual(code("INVALID_INPUT"));
    await expect(
      askTutor(provider, { history: [], message: "x".repeat(TUTOR_LIMITS.maxMessageChars + 1) }),
    ).rejects.toEqual(code("INVALID_INPUT"));
    expect(calls).toHaveLength(0);
  });
});

describe("createRateLimiter", () => {
  it("allows up to the limit per key, then refuses until the window passes", () => {
    let now = 0;
    const limiter = createRateLimiter(2, 1000, () => now);
    limiter.check("u1");
    limiter.check("u1");
    expect(() => limiter.check("u1")).toThrow(expect.objectContaining({ code: "RATE_LIMITED" }));
    limiter.check("u2");
    now = 1001;
    expect(() => limiter.check("u1")).not.toThrow();
  });
});
