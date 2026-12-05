import Link from "next/link";
import type { ReactNode } from "react";
import { DemoQuiz } from "./_components/demo-quiz";
import { HeroCard, RotatingWords } from "./_components/hero";
import { LanguageToggle, ThemeToggle } from "./_components/site-prefs";
import { T } from "./_components/t";

type Text = { en: string; bn: string };

// Stroke paths for 24×24 icons, drawn with currentColor.
const FEATURES: { icon: string; title: Text; body: Text }[] = [
  {
    icon: "M12 8v4l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    title: { en: "Timed mock exams", bn: "সময়ভিত্তিক মডেল টেস্ট" },
    body: {
      en: "Real exam conditions with a countdown, negative marking and instant scoring.",
      bn: "কাউন্টডাউন, নেগেটিভ মার্কিং আর সঙ্গে সঙ্গে ফলাফল — একদম আসল পরীক্ষার মতো।",
    },
  },
  {
    icon: "M8 10h8M8 14h5M21 12c0 4.4-4 8-9 8a9.9 9.9 0 0 1-4-.8L3 20l1.3-3.9A7.6 7.6 0 0 1 3 12c0-4.4 4-8 9-8s9 3.6 9 8Z",
    title: { en: "AI tutor", bn: "এআই টিউটর" },
    body: {
      en: "Ask anything, in English or Bangla, and get clear step-by-step explanations.",
      bn: "ইংরেজি বা বাংলায় যেকোনো প্রশ্ন করুন, ধাপে ধাপে সহজ ব্যাখ্যা পান।",
    },
  },
  {
    icon: "M4 19.5V5a2 2 0 0 1 2-2h12v16H6.5a2.5 2.5 0 0 0 0 5H18M11 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Zm2.1 5.1L15 15",
    title: { en: "Search your PDFs", bn: "নিজের পিডিএফে খুঁজুন" },
    body: {
      en: "Upload notes and books; the tutor answers from them and shows the sources.",
      bn: "নোট ও বই আপলোড করুন; টিউটর সেখান থেকেই উত্তর দেবে, সূত্রসহ।",
    },
  },
  {
    icon: "M3 3v18h18M7 15l4-4 3 3 5-6",
    title: { en: "Progress & weak topics", bn: "অগ্রগতি ও দুর্বল বিষয়" },
    body: {
      en: "See your accuracy per topic and know exactly what to practise next.",
      bn: "প্রতিটি বিষয়ে আপনার নির্ভুলতা দেখুন, জানুন এরপর কী অনুশীলন করবেন।",
    },
  },
  {
    icon: "M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.6M12 17h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z",
    title: { en: "Explain any answer", bn: "যেকোনো উত্তরের ব্যাখ্যা" },
    body: {
      en: "Got one wrong? One tap explains why the right answer is right.",
      bn: "ভুল হয়েছে? এক ট্যাপেই জানুন সঠিক উত্তরটি কেন সঠিক।",
    },
  },
  {
    icon: "M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3Zm-3 9 2 2 4-4",
    title: { en: "Private & secure", bn: "নিরাপদ ও ব্যক্তিগত" },
    body: {
      en: "Your files and results are yours alone, locked behind your account.",
      bn: "আপনার ফাইল ও ফলাফল শুধু আপনারই — অ্যাকাউন্ট দিয়ে সুরক্ষিত।",
    },
  },
];

const TRACKS: { title: Text; body: Text; ready: boolean }[] = [
  {
    title: { en: "Bangladesh Bank AD", bn: "বাংলাদেশ ব্যাংক এডি" },
    body: {
      en: "Math, English, Bangla, general knowledge and more.",
      bn: "গণিত, ইংরেজি, বাংলা, সাধারণ জ্ঞান ও আরও অনেক কিছু।",
    },
    ready: true,
  },
  {
    title: { en: "IT / Software jobs", bn: "আইটি / সফটওয়্যার চাকরি" },
    body: {
      en: "Programming, data structures, databases and networking.",
      bn: "প্রোগ্রামিং, ডেটা স্ট্রাকচার, ডেটাবেস ও নেটওয়ার্কিং।",
    },
    ready: true,
  },
  {
    title: { en: "BCS & government jobs", bn: "বিসিএস ও সরকারি চাকরি" },
    body: {
      en: "Preliminary-style practice sets.",
      bn: "প্রিলিমিনারি ধাঁচের অনুশীলন সেট।",
    },
    ready: false,
  },
  {
    title: { en: "Languages", bn: "ভাষা শিক্ষা" },
    body: {
      en: "IELTS and spoken English practice.",
      bn: "আইইএলটিএস ও স্পোকেন ইংলিশ অনুশীলন।",
    },
    ready: false,
  },
];

const STEPS: { title: Text; body: Text }[] = [
  {
    title: { en: "Pick your track", bn: "ট্র্যাক বেছে নিন" },
    body: {
      en: "Choose the exam or job you are preparing for.",
      bn: "যে পরীক্ষা বা চাকরির প্রস্তুতি নিচ্ছেন, সেটি বেছে নিন।",
    },
  },
  {
    title: { en: "Practise & learn", bn: "অনুশীলন ও শেখা" },
    body: {
      en: "Take mock exams and ask the AI tutor whenever you are stuck.",
      bn: "মডেল টেস্ট দিন, আটকে গেলে এআই টিউটরকে জিজ্ঞেস করুন।",
    },
  },
  {
    title: { en: "Track & improve", bn: "যাচাই ও উন্নতি" },
    body: {
      en: "Watch weak topics turn into strong ones.",
      bn: "দুর্বল বিষয়গুলো ধীরে ধীরে শক্তিশালী হয়ে উঠবে।",
    },
  },
];

function Icon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="size-5"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

function SectionHeading({
  eyebrow,
  title,
  id,
}: {
  eyebrow: Text;
  title: Text;
  id: string;
}) {
  return (
    <div className="reveal mx-auto mb-12 max-w-2xl text-center">
      <p className="mb-3 text-sm font-semibold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
        <T {...eyebrow} />
      </p>
      <h2
        id={id}
        className="text-3xl font-bold tracking-tight text-balance sm:text-4xl"
      >
        <T {...title} />
      </h2>
    </div>
  );
}

const PRIMARY_BUTTON =
  "group inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-indigo-600 to-fuchsia-600 px-6 py-3 font-semibold text-white shadow-lg shadow-indigo-500/25 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-indigo-500/30 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500";

function Arrow() {
  return (
    <span aria-hidden className="transition group-hover:translate-x-1">
      →
    </span>
  );
}

function Section({
  id,
  labelledBy,
  children,
  className = "",
}: {
  id: string;
  labelledBy: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={`scroll-mt-20 px-6 py-24 ${className}`}
    >
      <div className="mx-auto max-w-6xl">{children}</div>
    </section>
  );
}

export default function Home() {
  return (
    <div className="relative flex-1 overflow-x-clip">
      {/* Background glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46rem] overflow-hidden"
      >
        <div className="absolute -top-24 left-1/4 size-[28rem] animate-float rounded-full bg-indigo-400/30 blur-3xl dark:bg-indigo-600/20" />
        <div className="absolute top-20 right-1/5 size-[24rem] animate-float rounded-full bg-fuchsia-400/25 blur-3xl [animation-delay:-5s] dark:bg-fuchsia-600/15" />
        <div className="absolute top-72 left-1/2 size-[20rem] animate-float rounded-full bg-sky-300/25 blur-3xl [animation-delay:-9s] dark:bg-sky-600/15" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(0_0_0/0.06)_1px,transparent_0)] [mask-image:linear-gradient(to_bottom,black,transparent)] bg-[size:24px_24px] dark:bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.06)_1px,transparent_0)]" />
      </div>

      <header className="sticky top-0 z-20 border-b border-transparent bg-white/60 backdrop-blur-lg supports-[backdrop-filter]:bg-white/40 dark:bg-zinc-950/60 dark:supports-[backdrop-filter]:bg-zinc-950/40">
        <nav
          aria-label="Main"
          className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-6"
        >
          <Link href="/" className="flex items-center gap-2 text-lg font-bold">
            <span
              aria-hidden
              className="grid size-8 place-items-center rounded-lg bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-sm text-white"
            >
              P
            </span>
            Prep Pilot
          </Link>
          <div className="hidden items-center gap-7 text-sm text-zinc-600 md:flex dark:text-zinc-400">
            <a
              href="#features"
              className="transition hover:text-zinc-950 dark:hover:text-white"
            >
              <T en="Features" bn="ফিচার" />
            </a>
            <a
              href="#tracks"
              className="transition hover:text-zinc-950 dark:hover:text-white"
            >
              <T en="Tracks" bn="ট্র্যাক" />
            </a>
            <a
              href="#try"
              className="transition hover:text-zinc-950 dark:hover:text-white"
            >
              <T en="Try it" bn="চেষ্টা করুন" />
            </a>
          </div>
          <div className="flex items-center gap-2">
            <LanguageToggle />
            <ThemeToggle />
            <Link
              href="/login"
              className="ml-1 hidden rounded-full bg-zinc-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-zinc-700 sm:block dark:bg-white dark:text-zinc-900 dark:hover:bg-zinc-200"
            >
              <T en="Sign in" bn="সাইন ইন" />
            </Link>
          </div>
        </nav>
      </header>

      <main>
        {/* Hero */}
        <section
          aria-labelledby="hero-title"
          className="px-6 pt-20 pb-24 sm:pt-28"
        >
          <div className="mx-auto grid max-w-6xl items-center gap-16 lg:grid-cols-[1.1fr_1fr]">
            <div>
              <p className="mb-6 inline-flex animate-fade-up items-center gap-2 rounded-full border border-indigo-200 bg-white/70 px-3 py-1 text-sm text-indigo-700 backdrop-blur dark:border-indigo-500/30 dark:bg-indigo-500/10 dark:text-indigo-300">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-indigo-500 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-indigo-500" />
                </span>
                <T
                  en="AI-powered exam preparation"
                  bn="এআই-চালিত পরীক্ষার প্রস্তুতি"
                />
              </p>

              <h1
                id="hero-title"
                className="animate-fade-up text-4xl leading-tight font-extrabold tracking-tight [animation-delay:100ms] sm:text-6xl sm:leading-[1.1]"
              >
                <span data-lang="en" lang="en">
                  Smarter prep for your next{" "}
                </span>
                <RotatingWords lang="en" />
                <RotatingWords lang="bn" />
                <span data-lang="bn" lang="bn">
                  {" "}
                  জন্য স্মার্ট প্রস্তুতি
                </span>
              </h1>

              <p className="mt-6 max-w-xl animate-fade-up text-lg text-zinc-600 [animation-delay:200ms] dark:text-zinc-400">
                <T
                  en="Mock exams, an AI tutor that reads your own notes, and progress tracking that shows exactly where to focus — for Bangladesh Bank, IT jobs and more."
                  bn="মডেল টেস্ট, আপনার নিজের নোট পড়ে উত্তর দেওয়া এআই টিউটর, আর অগ্রগতির হিসাব যা দেখায় ঠিক কোথায় মনোযোগ দিতে হবে — বাংলাদেশ ব্যাংক, আইটি চাকরি ও আরও অনেক কিছুর জন্য।"
                />
              </p>

              <div className="mt-10 flex animate-fade-up flex-wrap gap-4 [animation-delay:300ms]">
                <Link href="/login" className={PRIMARY_BUTTON}>
                  <T en="Start preparing" bn="প্রস্তুতি শুরু করুন" />
                  <Arrow />
                </Link>
                <a
                  href="#try"
                  className="inline-flex items-center rounded-full border border-zinc-300 bg-white/60 px-6 py-3 font-semibold backdrop-blur transition hover:-translate-y-0.5 hover:border-zinc-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/60 dark:hover:border-zinc-500"
                >
                  <T en="Try a question" bn="একটি প্রশ্ন চেষ্টা করুন" />
                </a>
              </div>
            </div>

            <HeroCard />
          </div>
        </section>

        <Section id="features" labelledBy="features-title">
          <SectionHeading
            id="features-title"
            eyebrow={{ en: "Everything in one place", bn: "সবকিছু এক জায়গায়" }}
            title={{
              en: "Built for how you actually study",
              bn: "আপনার পড়ার ধরন মাথায় রেখে তৈরি",
            }}
          />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map((f) => (
              <li
                key={f.title.en}
                className="reveal group relative overflow-hidden rounded-2xl border border-zinc-200 bg-white/70 p-6 backdrop-blur transition duration-300 hover:-translate-y-1 hover:border-indigo-300 hover:shadow-xl hover:shadow-indigo-500/10 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-indigo-500/50"
              >
                <div
                  aria-hidden
                  className="absolute -top-16 -right-16 size-40 rounded-full bg-gradient-to-br from-indigo-500/0 to-fuchsia-500/0 blur-2xl transition duration-500 group-hover:from-indigo-500/20 group-hover:to-fuchsia-500/20"
                />
                <div className="mb-4 grid size-11 place-items-center rounded-xl bg-gradient-to-br from-indigo-500 to-fuchsia-500 text-white shadow-md transition duration-300 group-hover:scale-110 group-hover:rotate-3">
                  <Icon d={f.icon} />
                </div>
                <h3 className="mb-2 font-semibold">
                  <T {...f.title} />
                </h3>
                <p className="text-sm leading-relaxed text-zinc-600 dark:text-zinc-400">
                  <T {...f.body} />
                </p>
              </li>
            ))}
          </ul>
        </Section>

        <Section
          id="tracks"
          labelledBy="tracks-title"
          className="bg-zinc-50/80 dark:bg-zinc-900/30"
        >
          <SectionHeading
            id="tracks-title"
            eyebrow={{ en: "Preparation tracks", bn: "প্রস্তুতির ট্র্যাক" }}
            title={{ en: "Pick your goal", bn: "আপনার লক্ষ্য বেছে নিন" }}
          />
          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRACKS.map((t) => (
              <li
                key={t.title.en}
                className={`reveal rounded-2xl border p-6 transition duration-300 ${
                  t.ready
                    ? "border-zinc-200 bg-white hover:-translate-y-1 hover:shadow-lg dark:border-zinc-800 dark:bg-zinc-900"
                    : "border-dashed border-zinc-300 bg-transparent dark:border-zinc-700"
                }`}
              >
                <span
                  className={`mb-4 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    t.ready
                      ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-300"
                      : "bg-zinc-100 text-zinc-500 dark:bg-zinc-800 dark:text-zinc-400"
                  }`}
                >
                  {t.ready ? (
                    <T en="Available" bn="চালু আছে" />
                  ) : (
                    <T en="Coming soon" bn="শীঘ্রই আসছে" />
                  )}
                </span>
                <h3
                  className={`mb-2 font-semibold ${t.ready ? "" : "text-zinc-500 dark:text-zinc-400"}`}
                >
                  <T {...t.title} />
                </h3>
                <p className="text-sm text-zinc-600 dark:text-zinc-400">
                  <T {...t.body} />
                </p>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="how" labelledBy="how-title">
          <SectionHeading
            id="how-title"
            eyebrow={{ en: "How it works", bn: "যেভাবে কাজ করে" }}
            title={{
              en: "Three steps to exam-ready",
              bn: "তিন ধাপে পরীক্ষার জন্য তৈরি",
            }}
          />
          <div className="relative">
            <div
              aria-hidden
              className="absolute top-6 right-[16%] left-[16%] hidden h-px bg-gradient-to-r from-indigo-500/0 via-indigo-500/50 to-fuchsia-500/0 md:block"
            />
            <ol className="grid gap-10 md:grid-cols-3">
              {STEPS.map((s, i) => (
                <li key={s.title.en} className="reveal relative text-center">
                  <div className="relative mx-auto mb-5 grid size-12 place-items-center rounded-full bg-gradient-to-br from-indigo-600 to-fuchsia-600 text-lg font-bold text-white shadow-lg shadow-indigo-500/30">
                    <T en={String(i + 1)} bn={"১২৩"[i]} />
                  </div>
                  <h3 className="mb-2 font-semibold">
                    <T {...s.title} />
                  </h3>
                  <p className="mx-auto max-w-xs text-sm text-zinc-600 dark:text-zinc-400">
                    <T {...s.body} />
                  </p>
                </li>
              ))}
            </ol>
          </div>
        </Section>

        <Section
          id="try"
          labelledBy="try-title"
          className="bg-zinc-50/80 dark:bg-zinc-900/30"
        >
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div className="reveal">
              <p className="mb-3 text-sm font-semibold tracking-wide text-indigo-600 uppercase dark:text-indigo-400">
                <T en="Try it now" bn="এখনই চেষ্টা করুন" />
              </p>
              <h2
                id="try-title"
                className="mb-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl"
              >
                <T
                  en="Answer a sample question"
                  bn="একটি নমুনা প্রশ্নের উত্তর দিন"
                />
              </h2>
              <p className="text-lg text-zinc-600 dark:text-zinc-400">
                <T
                  en="This is how practice feels: pick an answer and see the explanation right away. Inside, the AI tutor can go deeper on any question."
                  bn="অনুশীলন ঠিক এমনই: উত্তর বেছে নিন, সঙ্গে সঙ্গে ব্যাখ্যা দেখুন। ভেতরে এআই টিউটর যেকোনো প্রশ্ন আরও বিস্তারিত বুঝিয়ে দেবে।"
                />
              </p>
            </div>
            <div className="reveal">
              <DemoQuiz />
            </div>
          </div>
        </Section>

        {/* Call to action */}
        <section aria-labelledby="cta-title" className="px-6 py-24">
          <div className="reveal relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-[linear-gradient(120deg,#4f46e5,#c026d3,#0ea5e9,#4f46e5)] bg-[length:300%_300%] px-8 py-16 text-center text-white shadow-2xl shadow-indigo-500/20 animate-gradient sm:px-16">
            <h2
              id="cta-title"
              className="mb-4 text-3xl font-bold tracking-tight text-balance sm:text-4xl"
            >
              <T
                en="Your next exam starts here"
                bn="আপনার পরবর্তী পরীক্ষার প্রস্তুতি শুরু হোক এখানেই"
              />
            </h2>
            <p className="mx-auto mb-8 max-w-xl text-white/85">
              <T
                en="Sign in and take your first mock exam in under a minute."
                bn="সাইন ইন করুন আর এক মিনিটের মধ্যেই প্রথম মডেল টেস্ট দিন।"
              />
            </p>
            <Link
              href="/login"
              className="group inline-flex items-center gap-2 rounded-full bg-white px-7 py-3 font-semibold text-indigo-700 shadow-lg transition hover:-translate-y-0.5 hover:shadow-xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <T en="Get started" bn="শুরু করুন" />
              <Arrow />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-zinc-200 px-6 py-8 text-sm text-zinc-500 dark:border-zinc-800">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4">
          <p>© Prep Pilot</p>
          <div className="flex gap-6">
            <Link
              href="/dashboard"
              className="hover:text-zinc-900 dark:hover:text-white"
            >
              <T en="Dashboard" bn="ড্যাশবোর্ড" />
            </Link>
            <Link
              href="/tutor"
              className="hover:text-zinc-900 dark:hover:text-white"
            >
              <T en="AI tutor" bn="এআই টিউটর" />
            </Link>
            <Link
              href="/login"
              className="hover:text-zinc-900 dark:hover:text-white"
            >
              <T en="Sign in" bn="সাইন ইন" />
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
