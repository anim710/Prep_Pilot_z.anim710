import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { listTopicOptions } from "@/server/catalog";
import { listResources } from "@/server/resources/service";
import { deleteResourceAction, reindexResourceAction } from "./actions";
import { AddResourceForm } from "./add-resource-form";

export default function LibraryPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← Dashboard</Link>
      <h1 className="text-2xl font-semibold">My library</h1>
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading library…</p>}>
        <Library />
      </Suspense>
    </main>
  );
}

const INDEX_LABEL = {
  PENDING: { text: "Indexing for search… (refresh to update)", className: "text-zinc-500" },
  READY: { text: "Searchable by the AI tutor", className: "text-green-700 dark:text-green-400" },
  FAILED: { text: "Not searchable", className: "text-red-600 dark:text-red-400" },
} as const;

function formatSize(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}

async function Library() {
  const user = await getCurrentUser();
  const [resources, topics] = await Promise.all([listResources(user.id), listTopicOptions()]);

  return (
    <>
      <AddResourceForm topics={topics} />
      {resources.length === 0 ? (
        <p className="text-sm text-zinc-500">No resources yet. Upload a PDF or save a link to get started.</p>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {resources.map((r) => (
            <li key={r.id} className="flex items-center justify-between gap-4 p-3 text-sm">
              <div className="min-w-0">
                <p className="truncate font-medium">{r.title}</p>
                <p className="text-xs text-zinc-500">
                  {r.kind === "PDF" ? `PDF · ${formatSize(r.sizeBytes ?? 0)}` : "Link"}
                  {r.topic && ` · ${r.topic.subject.name} › ${r.topic.name}`}
                </p>
                {r.indexStatus && (
                  <p className={`text-xs ${INDEX_LABEL[r.indexStatus].className}`}>
                    {INDEX_LABEL[r.indexStatus].text}
                    {r.indexNote && `: ${r.indexNote}`}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-3">
                {r.kind === "PDF" && (
                  <form action={reindexResourceAction}>
                    <input type="hidden" name="resourceId" value={r.id} />
                    <button className="text-zinc-600 dark:text-zinc-400 underline">Re-index</button>
                  </form>
                )}
                <a
                  href={r.kind === "PDF" ? `/library/${r.id}/file` : (r.url ?? "#")}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-blue-700 dark:text-blue-400 underline"
                >
                  Open
                </a>
                <form action={deleteResourceAction}>
                  <input type="hidden" name="resourceId" value={r.id} />
                  <button className="text-red-600 dark:text-red-400 underline">Delete</button>
                </form>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
