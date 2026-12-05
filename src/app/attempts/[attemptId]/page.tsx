import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { T } from "@/app/_components/t";
import { getCurrentUser } from "@/lib/auth";
import { ExamError, getAttemptForTaking } from "@/server/exams/service";
import { ExamRunner } from "./exam-runner";

export default function AttemptPage({ params }: PageProps<"/attempts/[attemptId]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-6 pb-16">
      <Suspense fallback={<p className="py-10 text-sm text-zinc-500"><T en="Loading paper…" bn="প্রশ্নপত্র লোড হচ্ছে…" /></p>}>
        <Attempt params={params} />
      </Suspense>
    </main>
  );
}

async function Attempt({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();

  const user = await getCurrentUser();
  let attempt;
  try {
    attempt = await getAttemptForTaking(user.id, attemptId);
  } catch (error) {
    if (error instanceof ExamError && error.code === "NOT_FOUND") notFound();
    throw error;
  }
  if (attempt.status === "SUBMITTED") redirect(`/attempts/${attemptId}/result`);

  return (
    <ExamRunner
      attemptId={attempt.id}
      examTitle={attempt.examTitle}
      deadlineIso={attempt.deadlineAt.toISOString()}
      questions={attempt.questions}
    />
  );
}
