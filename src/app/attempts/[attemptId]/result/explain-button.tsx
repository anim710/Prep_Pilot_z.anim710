"use client";

import { useState, useTransition } from "react";
import { T } from "@/app/_components/t";
import { explainAnswerAction } from "../../../tutor/actions";

export function ExplainButton({ attemptId, questionIndex }: { attemptId: string; questionIndex: number }) {
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (reply) {
    return (
      <div aria-live="polite" className="mt-2 whitespace-pre-wrap rounded bg-blue-50 dark:bg-blue-950/50 p-3 text-zinc-800 dark:text-zinc-200">
        <p className="mb-1 text-xs font-medium text-blue-800 dark:text-blue-300">
          <T en="AI explanation (may contain mistakes)" bn="এআই ব্যাখ্যা (ভুল থাকতে পারে)" />
        </p>
        {reply}
      </div>
    );
  }

  return (
    <div className="mt-2">
      <button
        disabled={pending}
        onClick={() =>
          startTransition(async () => {
            const result = await explainAnswerAction({ attemptId, questionIndex });
            if (result.reply) setReply(result.reply);
            else setError(result.error ?? "Something went wrong.");
          })
        }
        className="text-sm text-blue-700 dark:text-blue-400 underline disabled:opacity-50"
      >
        {pending ? <T en="Asking the tutor…" bn="টিউটরকে জিজ্ঞেস করা হচ্ছে…" /> : <T en="Explain with AI" bn="এআই দিয়ে ব্যাখ্যা" />}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
