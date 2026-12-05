"use client";

import { useState } from "react";
import { T } from "./t";

type Text = { en: string; bn: string };
type DemoQuestion = {
  subject: Text;
  stem: Text;
  options: Text[];
  answer: number;
  why: Text;
};

const same = (s: string): Text => ({ en: s, bn: s });

// Self-contained samples (no official facts that could go stale), one per track.
const QUESTIONS: DemoQuestion[] = [
  {
    subject: { en: "Mathematics · Bank exam", bn: "গণিত · ব্যাংক পরীক্ষা" },
    stem: {
      en: "A sum doubles in 8 years at simple interest. What is the yearly rate?",
      bn: "সরল সুদে কোনো টাকা ৮ বছরে দ্বিগুণ হয়। বার্ষিক সুদের হার কত?",
    },
    options: [
      { en: "8%", bn: "৮%" },
      { en: "10%", bn: "১০%" },
      { en: "12.5%", bn: "১২.৫%" },
      { en: "15%", bn: "১৫%" },
    ],
    answer: 2,
    why: {
      en: "Doubling means the interest equals the principal: 100% over 8 years = 12.5% a year.",
      bn: "দ্বিগুণ হওয়া মানে সুদ = আসল: ৮ বছরে ১০০%, অর্থাৎ বছরে ১২.৫%।",
    },
  },
  {
    subject: {
      en: "Data structures · IT jobs",
      bn: "ডেটা স্ট্রাকচার · আইটি চাকরি",
    },
    stem: {
      en: "Which data structure works on First-In-First-Out (FIFO)?",
      bn: "কোন ডেটা স্ট্রাকচার ফার্স্ট-ইন-ফার্স্ট-আউট (FIFO) নীতিতে কাজ করে?",
    },
    options: [
      { en: "Stack", bn: "স্ট্যাক" },
      { en: "Queue", bn: "কিউ" },
      { en: "Tree", bn: "ট্রি" },
      { en: "Graph", bn: "গ্রাফ" },
    ],
    answer: 1,
    why: {
      en: "In a queue, the first item added is the first one removed, like a line at a bank counter.",
      bn: "কিউ-তে যে উপাদান আগে ঢোকে, সেটিই আগে বের হয় — ঠিক ব্যাংকের কাউন্টারের লাইনের মতো।",
    },
  },
  {
    subject: { en: "English · Vocabulary", bn: "ইংরেজি · শব্দভান্ডার" },
    stem: {
      en: "Choose the synonym of “Candid”.",
      bn: "“Candid” শব্দের সমার্থক শব্দ কোনটি?",
    },
    options: [same("Frank"), same("Cunning"), same("Shy"), same("Rude")],
    answer: 0,
    why: {
      en: "Candid means open and honest, which is what “frank” means too.",
      bn: "Candid মানে খোলামেলা ও সৎ — “frank” শব্দের অর্থও তাই।",
    },
  },
];

export function DemoQuiz() {
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const q = QUESTIONS[index];
  const answered = picked !== null;

  const next = () => {
    setIndex((i) => (i + 1) % QUESTIONS.length);
    setPicked(null);
  };

  return (
    <div className="relative rounded-3xl border border-zinc-200 bg-white/70 p-6 shadow-xl shadow-indigo-500/5 backdrop-blur sm:p-8 dark:border-zinc-800 dark:bg-zinc-900/70">
      <div className="mb-4 flex items-center justify-between gap-4 text-xs">
        <span className="rounded-full bg-indigo-50 px-3 py-1 font-medium text-indigo-700 dark:bg-indigo-500/10 dark:text-indigo-300">
          <T {...q.subject} />
        </span>
        <span className="text-zinc-500 tabular-nums">
          {index + 1} / {QUESTIONS.length}
        </span>
      </div>

      {/* key restarts the entrance animation for each new question */}
      <div key={index} className="animate-fade-up">
        <p className="mb-5 text-lg font-medium text-balance">
          <T {...q.stem} />
        </p>

        <ul className="grid gap-3 sm:grid-cols-2">
          {q.options.map((option, i) => {
            const isAnswer = i === q.answer;
            const state = !answered
              ? "idle"
              : isAnswer
                ? "right"
                : i === picked
                  ? "wrong"
                  : "dim";
            return (
              <li key={i}>
                <button
                  type="button"
                  disabled={answered}
                  onClick={() => setPicked(i)}
                  aria-pressed={picked === i}
                  className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition duration-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 ${
                    {
                      idle: "border-zinc-200 hover:-translate-y-0.5 hover:border-indigo-400 hover:shadow-md dark:border-zinc-700 dark:hover:border-indigo-400",
                      right:
                        "scale-[1.02] border-emerald-500 bg-emerald-50 text-emerald-900 dark:bg-emerald-500/10 dark:text-emerald-200",
                      wrong:
                        "border-rose-500 bg-rose-50 text-rose-900 dark:bg-rose-500/10 dark:text-rose-200",
                      dim: "border-zinc-200 opacity-50 dark:border-zinc-800",
                    }[state]
                  }`}
                >
                  <span className="grid size-7 shrink-0 place-items-center rounded-full bg-zinc-100 text-xs font-semibold dark:bg-zinc-800">
                    {state === "right"
                      ? "✓"
                      : state === "wrong"
                        ? "✗"
                        : "ABCD"[i]}
                  </span>
                  <T {...option} />
                </button>
              </li>
            );
          })}
        </ul>

        <div aria-live="polite" className="min-h-6">
          {answered && (
            <div className="mt-5 animate-fade-up rounded-xl bg-zinc-50 p-4 text-sm text-zinc-700 dark:bg-zinc-800/60 dark:text-zinc-300">
              <p className="mb-1 font-semibold">
                {picked === q.answer ? (
                  <T en="Correct! 🎉" bn="সঠিক! 🎉" />
                ) : (
                  <T en="Not quite." bn="হয়নি।" />
                )}
              </p>
              <T {...q.why} />
            </div>
          )}
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={next}
          className="rounded-full px-4 py-2 text-sm font-medium text-indigo-700 transition hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
        >
          <T en="Next question →" bn="পরের প্রশ্ন →" />
        </button>
      </div>
    </div>
  );
}
