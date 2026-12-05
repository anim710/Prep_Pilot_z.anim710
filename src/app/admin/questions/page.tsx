import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { T } from "@/app/_components/t";
import { AuthorizationError, getUserRoles, requireRole } from "@/lib/auth";
import { QuestionBankError, listQuestions } from "@/server/question-bank/service";
import { ImportForm } from "./import-form";
import { ReviewButtons } from "./review-buttons";

const STATUSES = ["DRAFT", "APPROVED", "REJECTED"] as const;
const ORIGIN_LABEL: Record<string, { en: string; bn: string }> = {
  PREVIOUS_PAPER: { en: "Previous paper", bn: "বিগত প্রশ্ন" },
  ADMIN: { en: "Admin-written", bn: "অ্যাডমিন লিখিত" },
  AI_GENERATED: { en: "AI-generated", bn: "এআই তৈরি" },
  IMPORT: { en: "Imported", bn: "ইমপোর্ট করা" },
};

export default function AdminQuestionsPage({ searchParams }: PageProps<"/admin/questions">) {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 underline dark:text-blue-400">← <T en="Dashboard" bn="ড্যাশবোর্ড" /></Link>
      <h1 className="text-2xl font-semibold"><T en="Question bank" bn="প্রশ্ন ব্যাংক" /></h1>
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading…" bn="লোড হচ্ছে…" /></p>}>
        <QuestionBank searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

async function QuestionBank({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  let userId: string;
  try {
    ({ id: userId } = await requireRole("REVIEWER", "ADMIN"));
  } catch (error) {
    // Don't reveal the admin area to learners.
    if (error instanceof AuthorizationError) notFound();
    throw error;
  }
  const isAdmin = (await getUserRoles(userId)).includes("ADMIN");

  const params = await searchParams;
  const status = first(params.status) ?? "DRAFT";
  const cursor = first(params.cursor);
  let page;
  try {
    page = await listQuestions({ status, ...(cursor ? { cursor } : {}) });
  } catch (error) {
    if (error instanceof QuestionBankError) notFound();
    throw error;
  }

  return (
    <>
      {isAdmin && <ImportForm />}
      <nav className="flex gap-2 text-sm" aria-label="Status">
        {STATUSES.map((s) => (
          <Link
            key={s}
            href={`/admin/questions?status=${s}`}
            aria-current={s === status ? "page" : undefined}
            className={`rounded border px-3 py-1 ${s === status ? "bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : ""}`}
          >
            {s}
          </Link>
        ))}
      </nav>
      {page.questions.length === 0 && <p className="text-sm text-zinc-500"><T en="No questions here." bn="এখানে কোনো প্রশ্ন নেই।" /></p>}
      <ol className="flex flex-col gap-4">
        {page.questions.map((q) => (
          <li key={q.id} className="flex flex-col gap-2 rounded-lg border p-4">
            <p className="text-xs text-zinc-500">
              {q.topic.subject.track.name} › {q.topic.subject.name} › {q.topic.name} · {q.type} · {q.difficulty} ·{" "}
              <T {...(ORIGIN_LABEL[q.origin] ?? { en: q.origin, bn: q.origin })} />
              {q.examYear && ` · ${q.examYear}`} · {q.license}
            </p>
            <p className="whitespace-pre-wrap font-medium">{q.stem}</p>
            {q.options.length > 0 && (
              <ul className="flex flex-col gap-1 text-sm">
                {q.options.map((o) => (
                  <li key={o.id} className={o.isCorrect ? "font-medium text-green-700 dark:text-green-400" : ""}>
                    {o.isCorrect ? "✓ " : "· "}{o.text}
                  </li>
                ))}
              </ul>
            )}
            {q.numericAnswer && <p className="text-sm">= {q.numericAnswer}{q.numericTolerance && ` ± ${q.numericTolerance}`}</p>}
            {q.modelAnswer && <p className="whitespace-pre-wrap text-sm text-zinc-700 dark:text-zinc-300">{q.modelAnswer}</p>}
            {q.explanation && <p className="text-sm text-zinc-600 dark:text-zinc-400">{q.explanation}</p>}
            {(q.source || q.sourceUrl) && (
              <p className="text-xs text-zinc-500">
                <T en="Source" bn="উৎস" />: {q.source}{" "}
                {q.sourceUrl && <a href={q.sourceUrl} rel="noopener noreferrer" target="_blank" className="underline">{q.sourceUrl}</a>}
              </p>
            )}
            {q.reviewNote && <p className="text-xs text-zinc-500"><T en="Review note" bn="পর্যালোচনা নোট" />: {q.reviewNote}</p>}
            {q.status === "DRAFT" && <ReviewButtons questionId={q.id} license={q.license} needsLicense={q.origin === "PREVIOUS_PAPER"} />}
          </li>
        ))}
      </ol>
      {page.nextCursor && (
        <Link href={`/admin/questions?status=${status}&cursor=${page.nextCursor}`} className="self-start text-sm text-blue-700 underline dark:text-blue-400">
          <T en="Next page →" bn="পরের পাতা →" />
        </Link>
      )}
    </>
  );
}
