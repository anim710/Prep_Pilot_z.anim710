"use client";

import { useActionState } from "react";
import { startExamAction, type ActionResult } from "../actions";

export function StartButton({ examId }: { examId: string }) {
  const [state, formAction, pending] = useActionState(startExamAction, {} as ActionResult);
  return (
    <form action={formAction} className="flex flex-col gap-2">
      <input type="hidden" name="examId" value={examId} />
      <button disabled={pending} className="self-start rounded bg-zinc-900 px-5 py-2.5 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50">
        {pending ? "Preparing paper…" : "Start exam"}
      </button>
      {state.error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  );
}
