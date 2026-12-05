import { randomUUID } from "node:crypto";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { createRateLimiter } from "@/server/rate-limit";

const name = `test-${randomUUID()}`;
const limited = expect.objectContaining({ name: "RateLimitError", code: "RATE_LIMITED" });

afterEach(() => prisma.rateLimit.deleteMany({ where: { key: { startsWith: name } } }));
afterAll(() => prisma.$disconnect());

describe("createRateLimiter", () => {
  it("allows the limit per subject in a window, then refuses until the next window", async () => {
    let now = Date.UTC(2026, 0, 1, 0, 0, 30);
    const limiter = createRateLimiter(name, 2, 60_000, () => now);

    await limiter.check("u1");
    await limiter.check("u1");
    await expect(limiter.check("u1")).rejects.toEqual(limited);
    await expect(limiter.check("u2")).resolves.toBeUndefined();

    now += 60_000;
    await expect(limiter.check("u1")).resolves.toBeUndefined();
    // Old windows for the subject are pruned so the table doesn't grow forever.
    expect(await prisma.rateLimit.count({ where: { key: `${name}:u1` } })).toBe(1);
  });

  it("keeps separate limiters apart for the same subject", async () => {
    const a = createRateLimiter(`${name}-a`, 1, 60_000);
    const b = createRateLimiter(`${name}-b`, 1, 60_000);
    await a.check("u1");
    await expect(b.check("u1")).resolves.toBeUndefined();
    await expect(a.check("u1")).rejects.toEqual(limited);
  });

  it("counts concurrent requests exactly (shared across server instances)", async () => {
    const limiter = createRateLimiter(name, 5, 60_000);
    const results = await Promise.allSettled(Array.from({ length: 8 }, () => limiter.check("u1")));
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(5);
  });
});
