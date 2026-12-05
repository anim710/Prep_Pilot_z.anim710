"use client";

import { useActionState, useState } from "react";
import type { TopicOption } from "@/server/catalog";
import { addResourceAction } from "./actions";

export function AddResourceForm({ topics }: { topics: TopicOption[] }) {
  const [kind, setKind] = useState<"PDF" | "LINK">("PDF");
  const [state, formAction, pending] = useActionState(addResourceAction, {});

  return (
    <form action={formAction} className="flex flex-col gap-3 rounded-lg border p-4">
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only">Resource type</legend>
        {(["PDF", "LINK"] as const).map((k) => (
          <label key={k} className="flex items-center gap-1">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {k === "PDF" ? "Upload PDF" : "Save link"}
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        Title
        <input name="title" required maxLength={200} className="rounded border px-3 py-2" />
      </label>

      {kind === "PDF" ? (
        <label className="flex flex-col gap-1 text-sm">
          PDF file (max 20 MB)
          <input name="file" type="file" accept="application/pdf" required className="text-sm" />
        </label>
      ) : (
        <label className="flex flex-col gap-1 text-sm">
          Link
          <input name="url" type="url" required placeholder="https://" className="rounded border px-3 py-2" />
        </label>
      )}

      <label className="flex flex-col gap-1 text-sm">
        Topic (optional)
        <select name="topicId" defaultValue="" className="rounded border px-3 py-2">
          <option value="">No topic</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </label>

      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}

      <button disabled={pending} className="self-start rounded bg-black px-4 py-2 text-white disabled:opacity-50">
        {pending ? "Saving…" : "Add to library"}
      </button>
    </form>
  );
}
