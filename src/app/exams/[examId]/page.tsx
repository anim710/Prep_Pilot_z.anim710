import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getExamOverview } from "@/server/exams/service";
import { StartButton } from "./start-button";

export default function ExamPage({ params }: PageProps<"/exams/[examId]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← Dashboard</Link>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading exam…</p>}>
        <ExamOverview params={params} />
      </Suspense>
    </main>
  );
}

async function ExamOverview({ params }: { params: Promise<{ examId: string }> }) {
  const { examId } = await params;
  if (!z.uuid().safeParse(examId).success) notFound();

  await getCurrentUser();
  const exam = await getExamOverview(examId);
  if (!exam) notFound();

  const totalQuestions = exam.sections.reduce((sum, s) => sum + s.questionCount, 0);

  return (
    <>
      <header>
        <p className="text-sm text-zinc-500">{exam.track.name}</p>
        <h1 className="text-2xl font-semibold">{exam.title}</h1>
      </header>
      <dl className="grid grid-cols-3 gap-4 rounded-lg border p-4 text-sm">
        <div><dt className="text-zinc-500">Questions</dt><dd className="text-lg font-medium">{totalQuestions}</dd></div>
        <div><dt className="text-zinc-500">Duration</dt><dd className="text-lg font-medium">{exam.durationMinutes} min</dd></div>
        <div>
          <dt className="text-zinc-500">Marking</dt>
          <dd className="text-lg font-medium">
            +{exam.marksPerQuestion.toString()} / −{exam.negativeMarkPerWrong.toString()}
          </dd>
        </div>
      </dl>
      <section>
        <h2 className="mb-2 font-medium">Sections</h2>
        <ul className="flex flex-col gap-1 text-sm">
          {exam.sections.map((s) => (
            <li key={s.subject.name}>{s.subject.name}: {s.questionCount} questions</li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        The timer runs on the server. Answers save as you choose them, and the paper submits itself when time is up.
      </p>
      <StartButton examId={exam.id} />
    </>
  );
}
