import Link from "next/link";
import { T } from "@/app/_components/t";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { ExamError, getResult } from "@/server/exams/service";
import { ExplainButton } from "./explain-button";

export default function ResultPage({ params }: PageProps<"/attempts/[attemptId]/result">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading result…" bn="ফলাফল লোড হচ্ছে…" /></p>}>
        <Result params={params} />
      </Suspense>
    </main>
  );
}

async function Result({ params }: { params: Promise<{ attemptId: string }> }) {
  const { attemptId } = await params;
  if (!z.uuid().safeParse(attemptId).success) notFound();

  const user = await getCurrentUser();
  let result;
  try {
    result = await getResult(user.id, attemptId);
  } catch (error) {
    if (error instanceof ExamError && error.code === "NOT_FOUND") notFound();
    throw error;
  }

  return (
    <>
      <header className="flex flex-col gap-2">
        <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← <T en="Dashboard" bn="ড্যাশবোর্ড" /></Link>
        <h1 className="text-2xl font-semibold">{result.examTitle}: <T en="result" bn="ফলাফল" /></h1>
        <p className="text-4xl font-semibold tabular-nums">
          {result.score} <span className="text-lg text-zinc-500">/ {result.maxScore}</span>
        </p>
      </header>

      <section>
        <h2 className="mb-3 font-medium"><T en="By subject" bn="বিষয়ভিত্তিক" /></h2>
        <table className="w-full text-left text-sm">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-1"><T en="Subject" bn="বিষয়" /></th>
              <th><T en="Correct" bn="সঠিক" /></th>
              <th><T en="Wrong" bn="ভুল" /></th>
              <th><T en="Skipped" bn="বাদ" /></th>
            </tr>
          </thead>
          <tbody>
            {result.bySubject.map((s) => (
              <tr key={s.subject} className="border-t">
                <td className="py-1.5">{s.subject}</td>
                <td>{s.correct}/{s.total}</td>
                <td>{s.wrong}</td>
                <td>{s.skipped}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-medium"><T en="Review" bn="পর্যালোচনা" /></h2>
        {result.questions.map((q, index) => (
          <article key={index} className="rounded-lg border p-4 text-sm">
            <p className="mb-1 text-xs text-zinc-500">{q.subject}</p>
            <p className="mb-3 font-medium">{index + 1}. {q.stem}</p>
            <ul className="mb-3 flex flex-col gap-1">
              {q.options.map((o) => {
                const chosen = o.id === q.selectedOptionId;
                const style = o.isCorrect ? "font-medium text-green-700 dark:text-green-400" : chosen ? "text-red-600 dark:text-red-400 line-through" : "";
                return (
                  <li key={o.id} className={style}>
                    {o.isCorrect ? "✓ " : chosen ? "✗ " : "• "}{o.text}{chosen && <> (<T en="your answer" bn="আপনার উত্তর" />)</>}
                  </li>
                );
              })}
            </ul>
            {q.selectedOptionId === null && <p className="mb-2 text-zinc-500"><T en="Not answered." bn="উত্তর দেওয়া হয়নি।" /></p>}
            {q.explanation && <p className="rounded bg-zinc-50 dark:bg-zinc-900 p-2 text-zinc-700 dark:text-zinc-300">{q.explanation}</p>}
            <ExplainButton attemptId={attemptId} questionIndex={index} />
          </article>
        ))}
      </section>
    </>
  );
}
