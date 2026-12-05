"use client";

import { useActionState } from "react";
import { T } from "@/app/_components/t";
import { importQuestionsAction, type ImportState } from "./actions";

export function ImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importQuestionsAction, {});
  const report = state.report;
  return (
    <form action={action} className="flex flex-col gap-3 rounded-lg border p-4 text-sm">
      <h2 className="font-medium"><T en="Import questions" bn="প্রশ্ন ইমপোর্ট" /></h2>
      <p className="text-zinc-600 dark:text-zinc-400">
        <T
          en="JSON or CSV, up to 900 KB and 1,000 questions. Imported questions start as drafts; duplicates are skipped."
          bn="JSON বা CSV, সর্বোচ্চ ৯০০ KB ও ১,০০০টি প্রশ্ন। ইমপোর্ট করা প্রশ্ন খসড়া হিসেবে থাকে; একই প্রশ্ন বাদ যায়।"
        />
      </p>
      <input type="file" name="file" accept=".json,.csv,application/json,text/csv" required aria-label="Question file" />
      <button disabled={pending} className="self-start rounded bg-zinc-900 px-3 py-1.5 font-medium text-white disabled:opacity-50 dark:bg-zinc-100 dark:text-zinc-900">
        {pending ? <T en="Importing…" bn="ইমপোর্ট হচ্ছে…" /> : <T en="Import" bn="ইমপোর্ট" />}
      </button>
      {state.error && <p role="alert" className="text-red-600 dark:text-red-400">{state.error}</p>}
      {report && (
        <div role="status" className="flex flex-col gap-1">
          <p>
            <T en="Created" bn="তৈরি" />: {report.created} · <T en="Duplicates skipped" bn="বাদ পড়া একই প্রশ্ন" />: {report.duplicates.length} ·{" "}
            <T en="Invalid" bn="ত্রুটিপূর্ণ" />: {report.invalid.length}
          </p>
          {report.invalid.length > 0 && (
            <ul className="list-disc pl-5 text-red-700 dark:text-red-400">
              {report.invalid.slice(0, 50).map((i) => <li key={`${i.row}-${i.reason}`}>Row {i.row}: {i.reason}</li>)}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
