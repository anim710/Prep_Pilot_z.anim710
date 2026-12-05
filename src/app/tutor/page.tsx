import Link from "next/link";
import { T } from "@/app/_components/t";
import { Suspense } from "react";
import { getCurrentUser } from "@/lib/auth";
import { listTracks } from "@/server/catalog";
import { TutorChat } from "./tutor-chat";

export default function TutorPage() {
  return (
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-6 px-6 py-10">
      <Link href="/dashboard" className="text-sm text-blue-700 dark:text-blue-400 underline">← <T en="Dashboard" bn="ড্যাশবোর্ড" /></Link>
      <header>
        <h1 className="text-2xl font-semibold"><T en="AI tutor" bn="এআই টিউটর" /></h1>
        <p className="text-sm text-zinc-500">
          <T
            en="Explanations are AI-generated and can be wrong. Check official facts against the latest circular."
            bn="ব্যাখ্যাগুলো এআই-এর তৈরি, ভুল থাকতে পারে। অফিসিয়াল তথ্য সর্বশেষ সার্কুলারের সঙ্গে মিলিয়ে নিন।"
          />
        </p>
      </header>
      <Suspense fallback={<p className="text-sm text-zinc-500"><T en="Loading…" bn="লোড হচ্ছে…" /></p>}>
        <Tutor />
      </Suspense>
    </main>
  );
}

async function Tutor() {
  await getCurrentUser();
  const tracks = await listTracks();
  return <TutorChat tracks={tracks.map((t) => ({ id: t.id, name: t.name }))} />;
}
