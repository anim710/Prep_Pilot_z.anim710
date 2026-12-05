import Link from "next/link";
import { T } from "@/app/_components/t";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { WEAK_TOPIC } from "@/server/progress/mastery";
import { getProgress } from "@/server/progress/service";

export default function ProgressPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <header className="flex flex-col gap-2">
        <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← <T en="Dashboard" bn="ড্যাশবোর্ড" /></Link>
        <h1 className="text-2xl font-semibold"><T en="Your progress" bn="আপনার অগ্রগতি" /></h1>
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading your progress…" bn="অগ্রগতি লোড হচ্ছে…" /></p>}>
        <Progress />
      </Suspense>
    </main>
  );
}

const pct = (value: number | null) => (value === null ? "–" : `${value}%`);

async function Progress() {
  const user = await getCurrentUser();
  const { topics, weakest, overall } = await getProgress(user.id);

  if (topics.length === 0) {
    return (
      <p className="text-sm text-zinc-600 dark:text-zinc-400">
        <T en="No submitted exams yet." bn="এখনো কোনো পরীক্ষা জমা দেননি।" />{" "}
        <Link href="/dashboard" className="text-blue-700 dark:text-blue-400 underline">
          <T en="Take a mock exam" bn="একটি মডেল টেস্ট দিন" />
        </Link>{" "}
        <T en="to see your accuracy by topic." bn="— তাহলে টপিকভিত্তিক নির্ভুলতা দেখতে পাবেন।" />
      </p>
    );
  }

  return (
    <>
      <section className="flex gap-8">
        <div>
          <p className="text-4xl font-semibold tabular-nums">{pct(overall.accuracy)}</p>
          <p className="text-sm text-zinc-500"><T en="accuracy on answered questions" bn="উত্তর দেওয়া প্রশ্নে নির্ভুলতা" /></p>
        </div>
        <div>
          <p className="text-4xl font-semibold tabular-nums">{overall.answered}/{overall.seen}</p>
          <p className="text-sm text-zinc-500"><T en="questions answered" bn="প্রশ্নের উত্তর দিয়েছেন" /></p>
        </div>
      </section>

      <section>
        <h2 className="mb-2 font-medium"><T en="Focus next" bn="এরপর মনোযোগ দিন" /></h2>
        {weakest.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">
            <T
              en={`No weak topics yet. A topic shows up here after ${WEAK_TOPIC.minAnswered}+ answers below ${WEAK_TOPIC.belowAccuracy}% accuracy.`}
              bn={`এখনো কোনো দুর্বল টপিক নেই। কোনো টপিকে ${WEAK_TOPIC.minAnswered}+ উত্তরে নির্ভুলতা ${WEAK_TOPIC.belowAccuracy}%-এর নিচে থাকলে সেটি এখানে দেখাবে।`}
            />
          </p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm">
            {weakest.map((t) => (
              <li key={`${t.track}/${t.subject}/${t.topic}`}>
                <span className="font-medium text-red-700 dark:text-red-400">{pct(t.accuracy)}</span> {t.topic}{" "}
                <span className="text-zinc-500">({t.subject}, {t.answered} <T en="answered" bn="টি উত্তর" />)</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 font-medium"><T en="By topic" bn="টপিকভিত্তিক" /></h2>
        <table className="w-full text-left text-sm">
          <thead className="text-zinc-500">
            <tr>
              <th className="py-1"><T en="Track › Subject › Topic" bn="ট্র্যাক › বিষয় › টপিক" /></th>
              <th><T en="Accuracy" bn="নির্ভুলতা" /></th>
              <th><T en="Correct" bn="সঠিক" /></th>
              <th><T en="Wrong" bn="ভুল" /></th>
              <th><T en="Skipped" bn="বাদ" /></th>
            </tr>
          </thead>
          <tbody>
            {topics.map((t) => (
              <tr key={`${t.track}/${t.subject}/${t.topic}`} className="border-t">
                <td className="py-1.5">{t.track} › {t.subject} › {t.topic}</td>
                <td className="tabular-nums">{pct(t.accuracy)}</td>
                <td>{t.correct}</td>
                <td>{t.wrong}</td>
                <td>{t.skipped}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
