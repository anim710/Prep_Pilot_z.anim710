import { ApiError } from "@google/genai";
import { describe, expect, it } from "vitest";
import { EMBED_BATCH, embedBatches, RETRY, retryDelayMs } from "./gemini";

const apiError = (status: number, message = "error") => new ApiError({ status, message });

describe("embedBatches", () => {
  it("keeps every request under the free tier's per-minute token budget, in order", () => {
    // Regression: 100 chunks of ~2000 chars went out as one ~50k-token request, over the 30k/min limit.
    const texts = Array.from({ length: 218 }, (_, i) => `${i} ${"x".repeat(1995)}`);
    const batches = embedBatches(texts);
    expect(batches.flat()).toEqual(texts);
    for (const batch of batches) {
      expect(batch.length).toBeLessThanOrEqual(EMBED_BATCH.maxTexts);
      expect(batch.join("").length).toBeLessThanOrEqual(EMBED_BATCH.maxChars);
    }
  });

  it("caps the number of texts per request and still sends an oversized text alone", () => {
    expect(embedBatches(Array(150).fill("a")).map((b) => b.length)).toEqual([EMBED_BATCH.maxTexts, 50]);
    const huge = "y".repeat(EMBED_BATCH.maxChars + 1);
    expect(embedBatches(["a", huge, "b"])).toEqual([["a"], [huge], ["b"]]);
  });
});

describe("retryDelayMs", () => {
  it("waits for Google's suggested delay on a quota error", () => {
    const wait = retryDelayMs(apiError(429, "Quota exceeded. Please retry in 33.48s."), 1);
    expect(wait).toBeGreaterThanOrEqual(33_480);
    expect(wait).toBeLessThan(33_480 + RETRY.jitterMs + 1);
  });

  it("backs off exponentially when there is no hint, up to a cap", () => {
    expect(retryDelayMs(apiError(503, "high demand"), 1)).toBeGreaterThanOrEqual(RETRY.baseMs);
    expect(retryDelayMs(apiError(503), 2)).toBeGreaterThanOrEqual(RETRY.baseMs * 2);
    expect(retryDelayMs(apiError(429, "Please retry in 9999s."), 1)).toBeLessThanOrEqual(RETRY.maxMs + RETRY.jitterMs);
  });

  it("does not retry errors that won't fix themselves", () => {
    expect(retryDelayMs(apiError(400, "bad request"), 1)).toBeNull();
    expect(retryDelayMs(apiError(403), 1)).toBeNull();
    expect(retryDelayMs(new Error("socket hang up"), 1)).toBeNull();
  });
});
