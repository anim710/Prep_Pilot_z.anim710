import Link from "next/link";
import { T } from "@/app/_components/t";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { getExamOverview } from "@/server/exams/service";
import { StartButton } from "./start-button";

export default function ExamPage({ params }: PageProps<"/exams/[examId]">) {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← <T en="Dashboard" bn="ড্যাশবোর্ড" /></Link>
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading exam…" bn="পরীক্ষা লোড হচ্ছে…" /></p>}>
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
        <div><dt className="text-zinc-500"><T en="Questions" bn="প্রশ্ন" /></dt><dd className="text-lg font-medium">{totalQuestions}</dd></div>
        <div><dt className="text-zinc-500"><T en="Duration" bn="সময়" /></dt><dd className="text-lg font-medium">{exam.durationMinutes} <T en="min" bn="মিনিট" /></dd></div>
        <div>
          <dt className="text-zinc-500"><T en="Marking" bn="নম্বর" /></dt>
          <dd className="text-lg font-medium">
            +{exam.marksPerQuestion.toString()} / −{exam.negativeMarkPerWrong.toString()}
          </dd>
        </div>
      </dl>
      <section>
        <h2 className="mb-2 font-medium"><T en="Sections" bn="বিভাগ" /></h2>
        <ul className="flex flex-col gap-1 text-sm">
          {exam.sections.map((s) => (
            <li key={s.subject.name}>{s.subject.name}: {s.questionCount} <T en="questions" bn="টি প্রশ্ন" /></li>
          ))}
        </ul>
      </section>
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        <T
          en="The timer runs on the server. Answers save as you choose them, and the paper submits itself when time is up."
          bn="টাইমার সার্ভারে চলে। উত্তর বাছাই করার সঙ্গে সঙ্গে সেভ হয়, আর সময় শেষ হলে খাতা নিজে থেকেই জমা হয়ে যায়।"
        />
      </p>
      <StartButton examId={exam.id} />
    </>
  );
}
