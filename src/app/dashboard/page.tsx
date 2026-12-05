import Link from "next/link";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { listTracks } from "@/server/catalog";
import { LanguageToggle, ThemeToggle } from "../_components/site-prefs";
import { signOut } from "../login/actions";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-sm text-zinc-500">Loading your dashboard…</p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  const [user, tracks] = await Promise.all([getCurrentUser(), listTracks()]);

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Your preparation</h1>
          <p className="text-sm text-zinc-500">Signed in as {user.email}</p>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/progress" className="text-sm text-blue-700 dark:text-blue-400 underline">Progress</Link>
          <Link href="/tutor"className="text-sm text-blue-700 dark:text-blue-400 underline">AI tutor</Link>
          <Link href="/library" className="text-sm text-blue-700 dark:text-blue-400 underline">My library</Link>
          <LanguageToggle />
          <ThemeToggle />
          <form action={signOut}>
            <button className="rounded border px-3 py-1.5 text-sm">Sign out</button>
          </form>
        </nav>
      </header>

      <section className="grid gap-6 sm:grid-cols-2">
        {tracks.map((track) => (
          <article key={track.id} className="flex flex-col gap-3 rounded-lg border p-5">
            <h2 className="text-lg font-medium">{track.name}</h2>
            {track.description && <p className="text-sm text-zinc-600 dark:text-zinc-400">{track.description}</p>}
            <p className="text-xs text-zinc-500">{track.subjects.map((s) => s.name).join(" · ")}</p>
            <ul className="flex flex-col gap-2">
              {track.exams.map((exam) => (
                <li key={exam.id}>
                  <Link href={`/exams/${exam.id}`} className="text-sm font-medium text-blue-700 dark:text-blue-400 underline">
                    {exam.title} ({exam.durationMinutes} min)
                  </Link>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </section>
    </>
  );
}
