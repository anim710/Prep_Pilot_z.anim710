import "server-only";
import { prisma } from "@/lib/db";
import { DomainError } from "@/server/errors";

export class RateLimitError extends DomainError<"RATE_LIMITED"> {}

// Fixed-window counter in Postgres, so every server instance shares it. The atomic upsert keeps
// concurrent requests exact. A burst can reach 2x the limit across a window boundary, which is
// fine for protecting the AI quota.
export function createRateLimiter(name: string, limit: number, windowMs: number, now: () => number = Date.now) {
  return {
    async check(subject: string): Promise<void> {
      const t = now();
      const windowStart = new Date(t - (t % windowMs));
      const key = `${name}:${subject}`;
      const [{ count }] = await prisma.$queryRaw<{ count: number }[]>`
        INSERT INTO rate_limits (key, "windowStart", count) VALUES (${key}, ${windowStart}, 1)
        ON CONFLICT (key, "windowStart") DO UPDATE SET count = rate_limits.count + 1
        RETURNING count`;
      // First hit of a new window: drop this subject's old windows so the table stays small.
      if (count === 1) await prisma.rateLimit.deleteMany({ where: { key, windowStart: { lt: windowStart } } });
      if (count > limit) {
        throw new RateLimitError("RATE_LIMITED", "You're going a bit fast. Please wait a few minutes and try again.");
      }
    },
  };
}
