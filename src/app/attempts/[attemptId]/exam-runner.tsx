"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { T } from "@/app/_components/t";
import { saveAnswerAction, submitAttemptAction } from "../../exams/actions";

type Question = { questionId: string; stem: string; options: { id: string; text: string }[]; selectedOptionId: string | null };

type Props = { attemptId: string; examTitle: string; deadlineIso: string; questions: Question[] };

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

export function ExamRunner({ attemptId, examTitle, deadlineIso, questions }: Props) {
  const [answers, setAnswers] = useState<Record<string, string | null>>(() =>
    Object.fromEntries(questions.map((q) => [q.questionId, q.selectedOptionId])),
  );
  const [remainingMs, setRemainingMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, startSubmit] = useTransition();
  const submittedRef = useRef(false);

  const submit = () => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    startSubmit(async () => {
      const result = await submitAttemptAction(attemptId);
      if (result.error) {
        submittedRef.current = false;
        setError(result.error);
      }
    });
  };

  // Display only: the server enforces the real deadline and auto-submits on the next request.
  useEffect(() => {
    const deadline = new Date(deadlineIso).getTime();
    const tick = () => {
      const left = deadline - Date.now();
      setRemainingMs(left);
      if (left <= 0) submit();
    };
    const timer = setInterval(tick, 1000);
    const first = setTimeout(tick, 0);
    return () => {
      clearInterval(timer);
      clearTimeout(first);
    };
    // submit is guarded by submittedRef; re-arming on every render would restart the timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deadlineIso]);

  const choose = async (questionId: string, optionId: string) => {
    const previous = answers[questionId] ?? null;
    setAnswers((a) => ({ ...a, [questionId]: optionId }));
    const result = await saveAnswerAction({ attemptId, questionId, optionId });
    if (result.error) {
      setAnswers((a) => ({ ...a, [questionId]: previous }));
      setError(result.error);
    } else {
      setError(null);
    }
  };

  const answeredCount = Object.values(answers).filter((v) => v !== null).length;
  const lowTime = remainingMs !== null && remainingMs < 60_000;

  return (
    <div className="flex flex-col gap-6">
      <header className="sticky top-0 z-10 flex items-center justify-between border-b bg-background py-3">
        <div>
          <h1 className="text-lg font-semibold">{examTitle}</h1>
          <p className="text-sm text-zinc-500">
            <T en={`${answeredCount} of ${questions.length} answered`} bn={`${questions.length}টির মধ্যে ${answeredCount}টির উত্তর দেওয়া হয়েছে`} />
          </p>
        </div>
        <p aria-live="polite" className={`font-mono text-xl tabular-nums ${lowTime ? "text-red-600 dark:text-red-400" : ""}`}>
          {remainingMs === null ? "--:--" : formatRemaining(remainingMs)}
        </p>
      </header>

      {error && <p role="alert" className="rounded bg-red-50 dark:bg-red-950/50 p-3 text-sm text-red-700 dark:text-red-400">{error}</p>}

      <ol className="flex flex-col gap-6">
        {questions.map((q, index) => (
          <li key={q.questionId} className="rounded-lg border p-4">
            <fieldset disabled={submitting}>
              <legend className="mb-3 font-medium">
                {index + 1}. {q.stem}
              </legend>
              <div className="flex flex-col gap-2">
                {q.options.map((option) => (
                  <label key={option.id} className="flex cursor-pointer items-center gap-2 text-sm">
                    <input
                      type="radio"
                      name={q.questionId}
                      value={option.id}
                      checked={answers[q.questionId] === option.id}
                      onChange={() => choose(q.questionId, option.id)}
                    />
                    {option.text}
                  </label>
                ))}
              </div>
            </fieldset>
          </li>
        ))}
      </ol>

      <button
        onClick={() => {
          const unanswered = questions.length - answeredCount;
          // A native dialog takes plain text, so pick the language the page is showing.
          const message =
            document.documentElement.dataset.lang === "bn"
              ? `এখনই জমা দেবেন? ${unanswered}টি প্রশ্নের উত্তর দেওয়া হয়নি।`
              : `Submit now? ${unanswered} question(s) unanswered.`;
          if (window.confirm(message)) submit();
        }}
        disabled={submitting}
        className="self-start rounded bg-zinc-900 px-5 py-2.5 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50"
      >
        {submitting ? <T en="Submitting…" bn="জমা হচ্ছে…" /> : <T en="Submit exam" bn="পরীক্ষা জমা দিন" />}
      </button>
    </div>
  );
}
