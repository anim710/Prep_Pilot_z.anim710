import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { T } from "@/app/_components/t";
import { getLearningPath, LearningError } from "@/server/learning/service";

export default function LearningPathPage({ params }: PageProps<"/learn/[trackSlug]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 underline dark:text-blue-400"><T en="← Dashboard" bn="← ড্যাশবোর্ড" /></Link>
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading your learning path…" bn="আপনার শেখার পথ লোড হচ্ছে…" /></p>}>
        <LearningPath params={params} />
      </Suspense>
    </main>
  );
}

async function LearningPath({ params }: { params: Promise<{ trackSlug: string }> }) {
  const { trackSlug } = await params;
  const user = await getCurrentUser();
  const path = await getLearningPath(user.id, trackSlug).catch((error) => {
    if (error instanceof LearningError) notFound();
    throw error;
  });
  const topicLink = (id: string) => `/learn/topic/${id}`;

  return (
    <>
      <header className="flex flex-col gap-2">
        <p className="text-sm text-zinc-500"><T en="Learning path" bn="শেখার পথ" /></p>
        <h1 className="text-2xl font-semibold">{path.track.name}</h1>
        <div
          role="progressbar"
          aria-label="Topics completed"
          aria-valuenow={path.completed.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2 w-full overflow-hidden rounded bg-zinc-200 dark:bg-zinc-800"
        >
          <div className="h-full bg-green-600" style={{ width: `${path.completed.percent}%` }} />
        </div>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          <T
            en={`${path.completed.done} of ${path.completed.total} topics done`}
            bn={`${path.completed.total}টি টপিকের মধ্যে ${path.completed.done}টি শেষ`}
          />
          {path.next && (
            <>
              {" · "}<T en="Next:" bn="পরবর্তী:" />{" "}
              <Link href={topicLink(path.next.id)} className="text-blue-700 underline dark:text-blue-400">{path.next.name}</Link>
            </>
          )}
        </p>
      </header>

      {path.focus.length > 0 && (
        <section className="rounded-lg border border-red-300 p-4 dark:border-red-900">
          <h2 className="mb-2 font-medium"><T en="Focus first" bn="আগে এগুলোতে মনোযোগ দিন" /></h2>
          <p className="mb-2 text-sm text-zinc-600 dark:text-zinc-400">
            <T en="Your weakest topics in mock exams. Revisit these before moving on." bn="মক পরীক্ষায় আপনার সবচেয়ে দুর্বল টপিক। এগিয়ে যাওয়ার আগে এগুলো আবার দেখুন।" />
          </p>
          <ul className="flex flex-col gap-1 text-sm">
            {path.focus.map((t) => (
              <li key={t.id}>
                <span className="font-medium text-red-700 dark:text-red-400">{t.accuracy}%</span>{" "}
                <Link href={topicLink(t.id)} className="text-blue-700 underline dark:text-blue-400">{t.name}</Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ol className="flex flex-col gap-6">
        {path.subjects.map((subject, i) => (
          <li key={subject.id}>
            <h2 className="mb-2 font-medium">{i + 1}. {subject.name}</h2>
            <ul className="flex flex-col gap-1 border-l pl-4 text-sm">
              {subject.topics.map((topic) => (
                <li key={topic.id} className="flex items-center gap-2">
                  <span aria-label={topic.done ? "Done" : "Not done"} className={topic.done ? "text-green-600" : "text-zinc-400"}>
                    {topic.done ? "✓" : "○"}
                  </span>
                  <Link href={topicLink(topic.id)} className="text-blue-700 underline dark:text-blue-400">{topic.name}</Link>
                  {topic.weak && <span className="text-xs text-red-700 dark:text-red-400"><T en="needs work" bn="আরও অনুশীলন দরকার" /></span>}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </>
  );
}
