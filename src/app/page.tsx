import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center gap-6 px-6 py-16">
      <h1 className="text-4xl font-semibold">Prep Pilot</h1>
      <p className="text-lg text-zinc-600">
        Your personal preparation companion for Bangladesh Bank, government jobs, IT careers and languages:
        study resources, timed mock exams and progress tracking in one place.
      </p>
      <div className="flex gap-3">
        <Link href="/dashboard" className="rounded bg-black px-5 py-2.5 text-white">Go to dashboard</Link>
        <Link href="/login" className="rounded border px-5 py-2.5">Sign in</Link>
      </div>
    </main>
  );
}
