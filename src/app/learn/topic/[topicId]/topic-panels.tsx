"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { T } from "@/app/_components/t";
import type { WebLink } from "@/server/ai/provider";
import {
  checkPracticeAnswerAction,
  findWebResourcesAction,
  generateLessonAction,
  saveWebLinkAction,
  setTopicDoneAction,
} from "../../actions";

const link = "text-sm text-blue-700 underline disabled:opacity-50 dark:text-blue-400";
const Alert = ({ text }: { text: string | null }) =>
  text ? <p role="alert" className="mt-1 text-sm text-red-600">{text}</p> : null;

export function LessonPanel({ topicId, initial }: { topicId: string; initial: string | null }) {
  const [lesson, setLesson] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const started = useRef(false);

  const generate = () =>
    startTransition(async () => {
      setError(null);
      const result = await generateLessonAction(topicId);
      if (result.lesson) setLesson(result.lesson);
      else setError(result.error ?? "Something went wrong.");
    });

  // The first visitor to a topic triggers its lesson once; everyone after gets the saved copy.
  useEffect(() => {
    if (lesson || started.current) return;
    started.current = true;
    generate();
  });

  if (lesson) {
    return (
      <div className="whitespace-pre-wrap text-sm leading-relaxed">
        <p className="mb-2 text-xs font-medium text-amber-700 dark:text-amber-400">
          <T en="AI draft – Unverified. It may contain mistakes; check exam facts against the official notice." bn="এআই খসড়া – যাচাই করা হয়নি। এতে ভুল থাকতে পারে; পরীক্ষা-সংক্রান্ত তথ্য অফিসিয়াল বিজ্ঞপ্তির সাথে মিলিয়ে নিন।" />
        </p>
        {lesson}
      </div>
    );
  }
  return (
    <div aria-live="polite">
      {pending ? <p className="text-sm text-zinc-500"><T en="Writing the lesson… (about 10 seconds, only the first time)" bn="পাঠ লেখা হচ্ছে… (শুধু প্রথমবার, প্রায় ১০ সেকেন্ড)" /></p> : null}
      <Alert text={error} />
      {error && <button onClick={generate} disabled={pending} className={link}><T en="Try again" bn="আবার চেষ্টা করুন" /></button>}
    </div>
  );
}

type WebResult = { summary: string; links: WebLink[]; suggestionsHtml: string | null };

export function WebResources({ topicId, web, stale, savedUrls }: { topicId: string; web: WebResult | null; stale: boolean; savedUrls: string[] }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const search = () =>
    startTransition(async () => {
      setError(null);
      const result = await findWebResourcesAction(topicId);
      if (result.error) setError(result.error);
    });

  return (
    <div className="flex flex-col gap-3">
      {web ? (
        <>
          <p className="text-sm text-zinc-700 dark:text-zinc-300">{web.summary}</p>
          <ul className="flex flex-col gap-2">
            {web.links.map((l) => (
              <li key={l.url} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2 text-sm">
                <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 break-all text-blue-700 underline dark:text-blue-400">
                  {l.title}
                  <span className="block text-xs text-zinc-500">{l.url}</span>
                </a>
                <SaveLink topicId={topicId} link={l} saved={savedUrls.includes(l.url)} />
              </li>
            ))}
          </ul>
          {web.suggestionsHtml && (
            // Google requires showing its Search suggestions with grounded results. Its own HTML,
            // sandboxed without scripts; links open in a new tab.
            <iframe
              title="Google Search suggestions"
              sandbox="allow-popups allow-popups-to-escape-sandbox"
              srcDoc={`<base target="_blank">${web.suggestionsHtml}`}
              className="h-24 w-full rounded border-0"
            />
          )}
        </>
      ) : (
        <p className="text-sm text-zinc-600 dark:text-zinc-400"><T en="Search the web for free tutorials, docs, videos and practice sets on this topic." bn="এই টপিকের ফ্রি টিউটোরিয়াল, ডকুমেন্টেশন, ভিডিও ও অনুশীলন সেট ওয়েবে খুঁজুন।" /></p>
      )}
      {(!web || stale) && (
        <button onClick={search} disabled={pending} className={`self-start ${link}`}>
          {pending ? (
            <T en="Searching the web… (up to a minute)" bn="ওয়েবে খোঁজা হচ্ছে… (এক মিনিট পর্যন্ত লাগতে পারে)" />
          ) : web ? (
            <T en="Search again" bn="আবার খুঁজুন" />
          ) : (
            <T en="Find resources online" bn="অনলাইনে রিসোর্স খুঁজুন" />
          )}
        </button>
      )}
      <Alert text={error} />
    </div>
  );
}

function SaveLink({ topicId, link: l, saved }: { topicId: string; link: WebLink; saved: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  if (saved) return <span className="text-xs text-green-700 dark:text-green-400"><T en="Saved to library ✓" bn="লাইব্রেরিতে সেভ হয়েছে ✓" /></span>;
  return (
    <span>
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await saveWebLinkAction(topicId, l);
            setError(result.error ?? null);
          })
        }
        className={link}
      >
        {pending ? <T en="Saving…" bn="সেভ হচ্ছে…" /> : <T en="Save to library" bn="লাইব্রেরিতে সেভ করুন" />}
      </button>
      <Alert text={error} />
    </span>
  );
}

type PracticeQuestion = { id: string; stem: string; options: { id: string; text: string }[] };
type Checked = { chosen: string; correct: boolean; correctOptionId: string | null; explanation: string | null };

export function Practice({ questions }: { questions: PracticeQuestion[] }) {
  if (questions.length === 0) return <p className="text-sm text-zinc-600 dark:text-zinc-400"><T en="No practice questions for this topic yet." bn="এই টপিকে এখনো কোনো অনুশীলনী প্রশ্ন নেই।" /></p>;
  return (
    <ol className="flex flex-col gap-4">
      {questions.map((q, i) => (
        <PracticeItem key={q.id} index={i} question={q} />
      ))}
    </ol>
  );
}

function PracticeItem({ index, question }: { index: number; question: PracticeQuestion }) {
  const [checked, setChecked] = useState<Checked | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const choose = (optionId: string) =>
    startTransition(async () => {
      const result = await checkPracticeAnswerAction(question.id, optionId);
      if ("correct" in result) setChecked({ ...result, chosen: optionId });
      else setError(result.error ?? "Something went wrong.");
    });

  const tone = (optionId: string) =>
    !checked
      ? "hover:bg-zinc-100 dark:hover:bg-zinc-800"
      : optionId === checked.correctOptionId
        ? "border-green-600 bg-green-50 dark:bg-green-950"
        : optionId === checked.chosen
          ? "border-red-600 bg-red-50 dark:bg-red-950"
          : "opacity-60";

  return (
    <li className="flex flex-col gap-2 text-sm">
      <p className="font-medium">{index + 1}. {question.stem}</p>
      <div className="flex flex-col gap-1">
        {question.options.map((o) => (
          <button key={o.id} disabled={pending || checked !== null} onClick={() => choose(o.id)} className={`rounded border px-3 py-2 text-left ${tone(o.id)}`}>
            {o.text}
          </button>
        ))}
      </div>
      {checked && (
        <p aria-live="polite" className={checked.correct ? "text-green-700 dark:text-green-400" : "text-red-700 dark:text-red-400"}>
          {checked.correct ? <T en="Correct." bn="সঠিক।" /> : <T en="Not quite: the correct answer is highlighted." bn="ঠিক হয়নি: সঠিক উত্তরটি চিহ্নিত করা আছে।" />} {checked.explanation}
        </p>
      )}
      <Alert text={error} />
    </li>
  );
}

export function DoneButton({ topicId, done }: { topicId: string; done: boolean }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  return (
    <div>
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await setTopicDoneAction(topicId, !done);
            setError(result.error ?? null);
          })
        }
        className={done ? "rounded border px-4 py-2 text-sm disabled:opacity-50" : "rounded bg-green-700 px-4 py-2 text-sm text-white disabled:opacity-50"}
      >
        {done ? <T en="✓ Done (undo)" bn="✓ শেষ (ফিরিয়ে নিন)" /> : <T en="Mark topic as done" bn="টপিক শেষ হিসেবে চিহ্নিত করুন" />}
      </button>
      <Alert text={error} />
    </div>
  );
}
