import "server-only";
import { prisma } from "@/lib/db";
import { summarizeMastery, type TopicTally } from "./mastery";

// One aggregate query over the user's submitted attempts; isCorrect is NULL for skipped questions.
export async function getProgress(userId: string) {
  const tallies = await prisma.$queryRaw<TopicTally[]>`
    SELECT t.id::text AS "topicId", tr.name AS track, s.name AS subject, t.name AS topic,
           count(*) FILTER (WHERE aq."isCorrect" IS TRUE)::int  AS correct,
           count(*) FILTER (WHERE aq."isCorrect" IS FALSE)::int AS wrong,
           count(*) FILTER (WHERE aq."isCorrect" IS NULL)::int  AS skipped
    FROM attempt_questions aq
    JOIN exam_attempts a ON a.id = aq."attemptId"
    JOIN questions q     ON q.id = aq."questionId"
    JOIN topics t        ON t.id = q."topicId"
    JOIN subjects s      ON s.id = t."subjectId"
    JOIN tracks tr       ON tr.id = s."trackId"
    WHERE a."userId" = ${userId}::uuid AND a.status = 'SUBMITTED'
    GROUP BY tr.id, s.id, t.id
    ORDER BY tr.name, s.position, t.position`;
  return summarizeMastery(tallies);
}
