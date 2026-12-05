"use client";

import { useState, useTransition } from "react";
import { T } from "@/app/_components/t";
import { askTutorAction, type Source } from "./actions";

type Turn = { role: "user" | "model"; text: string; sources?: Source[] };

// Matches TUTOR_LIMITS.maxHistoryTurns on the server, which rejects longer histories.
const HISTORY_TURNS_SENT = 20;

export function TutorChat({ tracks }: { tracks: { id: string; name: string }[] }) {
  const [trackId, setTrackId] = useState(tracks[0]?.id ?? "");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [useLibrary, setUseLibrary] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const send = () => {
    const message = draft.trim();
    if (!message || pending) return;
    const history = turns;
    setTurns([...history, { role: "user", text: message }]);
    setDraft("");
    setError(null);
    startTransition(async () => {
      const result = await askTutorAction({
        trackId: trackId || undefined,
        history: history.slice(-HISTORY_TURNS_SENT).map(({ role, text }) => ({ role, text })),
        message,
        useLibrary,
      });
      if (result.reply) {
        setTurns((t) => [...t, { role: "model", text: result.reply!, sources: result.sources }]);
      } else {
        // Put the question back so the learner doesn't lose it.
        setTurns(history);
        setDraft(message);
        setError(result.error ?? "Something went wrong.");
      }
    });
  };

  return (
    <div className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        <T en="Preparing for" bn="প্রস্তুতি নিচ্ছেন" />
        <select value={trackId} onChange={(e) => setTrackId(e.target.value)} className="rounded border px-3 py-2">
          {/* <option> holds plain text only, so it shows both languages. */}
          <option value="">General / সাধারণ</option>
          {tracks.map((t) => (
            <option key={t.id} value={t.id}>{t.name}</option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={useLibrary} onChange={(e) => setUseLibrary(e.target.checked)} />
        <T
          en="Search my library (answers from your indexed PDFs, with sources)"
          bn="আমার লাইব্রেরিতে খুঁজুন (ইনডেক্স করা পিডিএফ থেকে উত্তর, সূত্রসহ)"
        />
      </label>

      <div aria-live="polite" className="flex min-h-64 flex-col gap-3 rounded-lg border p-4">
        {turns.length === 0 && (
          <p className="text-sm text-zinc-500">
            <T
              en="Ask anything: “Explain compound interest”, “Quiz me on SQL joins”…"
              bn="যেকোনো কিছু জিজ্ঞেস করুন: “চক্রবৃদ্ধি সুদ বুঝিয়ে দাও”, “SQL join নিয়ে কুইজ নাও”…"
            />
          </p>
        )}
        {turns.map((t, i) => (
          <div
            key={i}
            className={`max-w-[85%] whitespace-pre-wrap rounded-lg px-3 py-2 text-sm ${
              t.role === "user" ? "self-end bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900" : "self-start bg-zinc-100 dark:bg-zinc-800"
            }`}
          >
            {t.text}
            {t.sources && t.sources.length > 0 && (
              <ol className="mt-2 list-decimal border-t pt-2 pl-5 text-xs text-zinc-600 dark:text-zinc-400">
                {t.sources.map((s, n) => (
                  <li key={n}>
                    <a href={`/library/${s.resourceId}/file`} target="_blank" rel="noopener noreferrer" className="underline">
                      {s.title}
                    </a>
                    , <T en="page" bn="পৃষ্ঠা" /> {s.page}
                  </li>
                ))}
              </ol>
            )}
          </div>
        ))}
        {pending && <p className="text-sm text-zinc-500"><T en="Thinking…" bn="ভাবছে…" /></p>}
      </div>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          send();
        }}
        className="flex gap-2"
      >
        <label className="sr-only" htmlFor="tutor-message"><T en="Your question" bn="আপনার প্রশ্ন" /></label>
        <textarea
          id="tutor-message"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={2}
          maxLength={2000}
          className="flex-1 rounded border px-3 py-2 text-sm"
        />
        <button disabled={pending || !draft.trim()} className="rounded bg-zinc-900 px-4 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50">
          <T en="Send" bn="পাঠান" />
        </button>
      </form>
    </div>
  );
}
