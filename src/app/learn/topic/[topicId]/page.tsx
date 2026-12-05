import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { T } from "@/app/_components/t";
import { getTopic, LearningError } from "@/server/learning/service";
import { DoneButton, LessonPanel, Practice, WebResources } from "./topic-panels";

export default function TopicPage({ params }: PageProps<"/learn/topic/[topicId]">) {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading topic…" bn="টপিক লোড হচ্ছে…" /></p>}>
        <Topic params={params} />
      </Suspense>
    </main>
  );
}

const card = "flex flex-col gap-3 rounded-lg border p-5";

async function Topic({ params }: { params: Promise<{ topicId: string }> }) {
  const { topicId } = await params;
  const user = await getCurrentUser();
  const topic = await getTopic(user.id, topicId).catch((error) => {
    if (error instanceof LearningError) notFound();
    throw error;
  });

  return (
    <>
      <Link href={`/learn/${topic.track.slug}`} className="text-sm text-blue-700 underline dark:text-blue-400">
        ← {topic.track.name} <T en="learning path" bn="শেখার পথ" />
      </Link>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm text-zinc-500">{topic.subject}</p>
          <h1 className="text-2xl font-semibold">{topic.name}</h1>
        </div>
        <DoneButton topicId={topic.id} done={topic.done} />
      </header>

      <section className={card}>
        <h2 className="font-medium"><T en="Lesson" bn="পাঠ" /></h2>
        <LessonPanel topicId={topic.id} initial={topic.lesson} />
      </section>

      <section className={card}>
        <h2 className="font-medium"><T en="Your resources" bn="আপনার রিসোর্স" /></h2>
        {topic.resources.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <T
              en={<>Nothing saved for this topic yet. Save a link below, or <Link href="/library" className="text-blue-700 underline dark:text-blue-400">upload a PDF</Link> and pick this topic.</>}
              bn={<>এই টপিকে এখনো কিছু সেভ করা নেই। নিচে থেকে একটি লিংক সেভ করুন, অথবা <Link href="/library" className="text-blue-700 underline dark:text-blue-400">একটি PDF আপলোড করে</Link> এই টপিকটি বেছে নিন।</>}
            />
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {topic.resources.map((r) => (
              <li key={r.id}>
                <a
                  href={r.kind === "PDF" ? `/library/${r.id}/file` : r.url!}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 underline dark:text-blue-400"
                >
                  {r.title}
                </a>{" "}
                <span className="text-xs text-zinc-500">{r.kind === "PDF" ? "PDF" : <T en="Link" bn="লিংক" />}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {topic.official.length > 0 && (
        <section className={card}>
          <h2 className="font-medium"><T en="Official and free resources" bn="অফিসিয়াল ও ফ্রি রিসোর্স" /></h2>
          <ul className="flex flex-col gap-1 text-sm">
            {topic.official.map((l) => (
              <li key={l.url}>
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="text-blue-700 underline dark:text-blue-400">{l.title}</a>
              </li>
            ))}
          </ul>
          <Link href="/library" className="self-start text-sm text-blue-700 underline dark:text-blue-400">
            <T en="Open my library →" bn="আমার লাইব্রেরি খুলুন →" />
          </Link>
        </section>
      )}

      <section className={card}>
        <h2 className="font-medium"><T en="Find resources online" bn="অনলাইনে রিসোর্স খুঁজুন" /></h2>
        <WebResources
          topicId={topic.id}
          web={topic.web}
          stale={topic.webStale}
          savedUrls={topic.resources.flatMap((r) => (r.url ? [r.url] : []))}
        />
      </section>

      <section className={card}>
        <h2 className="font-medium"><T en="Practice" bn="অনুশীলন" /></h2>
        <Practice questions={topic.questions} />
      </section>
    </>
  );
}
