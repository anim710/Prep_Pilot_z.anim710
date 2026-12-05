import { ApiError } from "@google/genai";
import { describe, expect, it } from "vitest";
import { RETRY, retryDelayMs } from "./gemini";

const apiError = (status: number, message = "error") => new ApiError({ status, message });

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
