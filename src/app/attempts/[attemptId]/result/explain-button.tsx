"use client";

import { useState, useTransition } from "react";
import { explainAnswerAction } from "../../../tutor/actions";

export function ExplainButton({ attemptId, questionIndex }: { attemptId: string; questionIndex: number }) {
  const [reply, setReply] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (reply) {
    return (
      <div aria-live="polite" className="mt-2 whitespace-pre-wrap rounded bg-blue-50 p-3 text-zinc-800">
        <p className="mb-1 text-xs font-medium text-blue-800">AI explanation (may contain mistakes)</p>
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
        className="text-sm text-blue-700 underline disabled:opacity-50"
      >
        {pending ? "Asking the tutor…" : "Explain with AI"}
      </button>
      {error && <p role="alert" className="mt-1 text-sm text-red-600">{error}</p>}
    </div>
  );
}
