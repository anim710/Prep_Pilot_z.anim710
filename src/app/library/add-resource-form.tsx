"use client";

import { createBrowserClient } from "@supabase/ssr";
import { useActionState, useState, useTransition, type FormEvent } from "react";
import { publicEnv } from "@/lib/env";
import { RESOURCES_BUCKET } from "@/lib/supabase/buckets";
import type { TopicOption } from "@/server/catalog";
import { T } from "@/app/_components/t";
import { addLinkAction, finishPdfUploadAction, startPdfUploadAction } from "./actions";

export function AddResourceForm({ topics }: { topics: TopicOption[] }) {
  const [kind, setKind] = useState<"PDF" | "LINK">("PDF");
  const [linkState, linkAction, linkPending] = useActionState(addLinkAction, {});
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [uploading, startUpload] = useTransition();
  const pending = linkPending || uploading;
  const error = kind === "PDF" ? pdfError : linkState.error;

  // The file goes straight from the browser to Storage with a one-time signed URL, so large PDFs
  // never pass through a server function (serverless hosts cap request bodies at a few MB).
  const uploadPdf = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const file = data.get("file");
    const input = { title: String(data.get("title") ?? ""), topicId: String(data.get("topicId") ?? "") };
    if (!(file instanceof File) || file.size === 0) return setPdfError("Choose a PDF file.");

    setPdfError(null);
    startUpload(async () => {
      const started = await startPdfUploadAction({ ...input, sizeBytes: file.size });
      if (!started.storagePath || !started.token) return setPdfError(started.error ?? "Upload failed. Please try again.");

      const supabase = createBrowserClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, publicEnv.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);
      const { error: uploadError } = await supabase.storage
        .from(RESOURCES_BUCKET)
        .uploadToSignedUrl(started.storagePath, started.token, file, { contentType: "application/pdf" });
      if (uploadError) return setPdfError("Upload failed. Check your connection and try again.");

      const finished = await finishPdfUploadAction({ ...input, storagePath: started.storagePath });
      if (finished.error) return setPdfError(finished.error);
      form.reset();
    });
  };

  return (
    <form
      action={kind === "LINK" ? linkAction : undefined}
      onSubmit={kind === "PDF" ? uploadPdf : undefined}
      className="flex flex-col gap-3 rounded-lg border p-4"
    >
      <fieldset className="flex gap-4 text-sm">
        <legend className="sr-only"><T en="Resource type" bn="ধরন" /></legend>
        {(["PDF", "LINK"] as const).map((k) => (
          <label key={k} className="flex items-center gap-1">
            <input type="radio" name="kind" value={k} checked={kind === k} onChange={() => setKind(k)} />
            {k === "PDF" ? <T en="Upload PDF" bn="পিডিএফ আপলোড" /> : <T en="Save link" bn="লিংক সেভ" />}
          </label>
        ))}
      </fieldset>

      <label className="flex flex-col gap-1 text-sm">
        <T en="Title" bn="শিরোনাম" />
        <input name="title" required maxLength={200} className="rounded border px-3 py-2" />
      </label>

      {kind === "PDF" ? (
        <label className="flex flex-col gap-1 text-sm">
          <T en="PDF file (max 50 MB)" bn="পিডিএফ ফাইল (সর্বোচ্চ ৫০ এমবি)" />
          <input name="file" type="file" accept="application/pdf" required className="text-sm" />
        </label>
      ) : (
        <label className="flex flex-col gap-1 text-sm">
          <T en="Link" bn="লিংক" />
          <input name="url" type="url" required placeholder="https://" className="rounded border px-3 py-2" />
        </label>
      )}

      <label className="flex flex-col gap-1 text-sm">
        <T en="Topic (optional)" bn="টপিক (ঐচ্ছিক)" />
        <select name="topicId" defaultValue="" className="rounded border px-3 py-2">
          {/* <option> holds plain text only, so it shows both languages. */}
          <option value="">No topic / কোনো টপিক নয়</option>
          {topics.map((t) => (
            <option key={t.id} value={t.id}>{t.label}</option>
          ))}
        </select>
      </label>

      {error && <p role="alert" className="text-sm text-red-600 dark:text-red-400">{error}</p>}

      <button disabled={pending} className="self-start rounded bg-zinc-900 px-4 py-2 text-white dark:bg-zinc-100 dark:text-zinc-900 disabled:opacity-50">
        {uploading ? (
          <T en="Uploading…" bn="আপলোড হচ্ছে…" />
        ) : pending ? (
          <T en="Saving…" bn="সেভ হচ্ছে…" />
        ) : (
          <T en="Add to library" bn="লাইব্রেরিতে যোগ করুন" />
        )}
      </button>
    </form>
  );
}
