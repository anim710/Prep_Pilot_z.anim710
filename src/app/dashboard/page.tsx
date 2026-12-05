import Link from "next/link";
import { T } from "@/app/_components/t";
import { Suspense } from "react";
import { getCurrentUser, getUserRoles } from "@/lib/auth";
import { listTracks } from "@/server/catalog";
import { LanguageToggle, ThemeToggle } from "../_components/site-prefs";
import { signOut } from "../login/actions";

export default function DashboardPage() {
  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-8 px-6 py-10">
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading your dashboard…" bn="ড্যাশবোর্ড লোড হচ্ছে…" /></p>}>
        <Dashboard />
      </Suspense>
    </main>
  );
}

async function Dashboard() {
  const [user, tracks] = await Promise.all([getCurrentUser(), listTracks()]);
  const roles = await getUserRoles(user.id);

  return (
    <>
      <header className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold"><T en="Your preparation" bn="আপনার প্রস্তুতি" /></h1>
          <p className="text-sm text-zinc-500"><T en="Signed in as" bn="সাইন ইন করেছেন:" /> {user.email}</p>
        </div>
        <nav className="flex items-center gap-3">
          <Link href="/progress" className="text-sm text-blue-700 dark:text-blue-400 underline"><T en="Progress" bn="অগ্রগতি" /></Link>
          <Link href="/tutor"className="text-sm text-blue-700 dark:text-blue-400 underline"><T en="AI tutor" bn="এআই টিউটর" /></Link>
          <Link href="/library" className="text-sm text-blue-700 dark:text-blue-400 underline"><T en="My library" bn="আমার লাইব্রেরি" /></Link>
          {roles.length > 0 && (
            <Link href="/admin/questions" className="text-sm text-blue-700 dark:text-blue-400 underline"><T en="Question bank" bn="প্রশ্ন ব্যাংক" /></Link>
          )}
          <LanguageToggle />
          <ThemeToggle />
          <form action={signOut}>
            <button className="rounded border px-3 py-1.5 text-sm"><T en="Sign out" bn="সাইন আউট" /></button>
          </form>
        </nav>
      </header>

      <section className="grid gap-6 sm:grid-cols-2">
        {tracks.map((track) => (
          <article key={track.id} className="flex flex-col gap-3 rounded-lg border p-5">
            <h2 className="text-lg font-medium">{track.name}</h2>
            {track.description && <p className="text-sm text-zinc-600 dark:text-zinc-400">{track.description}</p>}
            <p className="text-xs text-zinc-500">{track.subjects.map((s) => s.name).join(" · ")}</p>
            <Link href={`/learn/${track.slug}`} className="self-start rounded bg-blue-700 px-3 py-1.5 text-sm font-medium text-white">
              <T en="Learning path →" bn="শেখার পথ →" />
            </Link>
            <ul className="flex flex-col gap-2">
              {track.exams.map((exam) => (
                <li key={exam.id}>
                  <Link href={`/exams/${exam.id}`} className="text-sm font-medium text-blue-700 dark:text-blue-400 underline">
                    {exam.title} ({exam.durationMinutes} <T en="min" bn="মিনিট" />)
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
