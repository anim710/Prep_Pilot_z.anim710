"use client";

import { useActionState } from "react";
import { T } from "@/app/_components/t";
import { reviewQuestionAction } from "./actions";

const LICENSES = ["UNKNOWN", "PUBLIC_DOMAIN", "GOVT_OPEN", "CC_BY", "CC_BY_SA", "PERMISSION_GRANTED", "LINK_ONLY", "ALL_RIGHTS_RESERVED"];

export function ReviewButtons({ questionId, license, needsLicense }: { questionId: string; license: string; needsLicense: boolean }) {
  const [state, action, pending] = useActionState(reviewQuestionAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-2 text-sm">
      <input type="hidden" name="questionId" value={questionId} />
      {needsLicense && (
        <label className="flex items-center gap-1">
          <T en="License" bn="লাইসেন্স" />
          <select name="license" defaultValue={license} className="rounded border bg-background px-2 py-1">
            {LICENSES.map((l) => <option key={l} value={l}>{l}</option>)}
          </select>
        </label>
      )}
      <input name="note" maxLength={1000} placeholder="Note / নোট" aria-label="Review note" className="rounded border bg-background px-2 py-1" />
      <button name="decision" value="APPROVE" disabled={pending} className="rounded bg-green-700 px-3 py-1 font-medium text-white disabled:opacity-50">
        <T en="Approve" bn="অনুমোদন" />
      </button>
      <button name="decision" value="REJECT" disabled={pending} className="rounded border px-3 py-1 disabled:opacity-50">
        <T en="Reject" bn="বাতিল" />
      </button>
      {state.error && <p role="alert" className="w-full text-red-600 dark:text-red-400">{state.error}</p>}
    </form>
  );
}
