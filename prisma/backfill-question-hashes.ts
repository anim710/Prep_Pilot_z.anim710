// Fills questions.contentHash where it is missing (questions created before migration extend_questions).
// Run: node scripts/with-local-env.mjs npx tsx prisma/backfill-question-hashes.ts   (local)
// Against the cloud only with explicit approval. Collisions are reported, never overwritten.
import "dotenv/config";
import { Prisma } from "../src/generated/prisma/client";
import { prisma } from "../src/lib/db";
import { questionFingerprint } from "../src/server/question-bank/fingerprint";

async function main(): Promise<void> {
  const missing = await prisma.question.findMany({
    where: { contentHash: null },
    select: { id: true, type: true, stem: true, options: { select: { text: true } } },
  });
  let filled = 0;
  const collisions: string[] = [];
  for (const q of missing) {
    const contentHash = questionFingerprint({ type: q.type, stem: q.stem, options: q.options.map((o) => o.text) });
    try {
      await prisma.question.update({ where: { id: q.id }, data: { contentHash } });
      filled += 1;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002")) throw error;
      collisions.push(q.id);
    }
  }
  console.info("Backfill complete", { missing: missing.length, filled, collisions });
  if (collisions.length) console.warn("These questions duplicate a live question; review and reject one of each pair.");
}

main()
  .catch((error: unknown) => {
    console.error("Backfill failed", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
