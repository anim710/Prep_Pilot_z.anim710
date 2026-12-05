import type { Metadata } from "next";
import { Geist, Geist_Mono, Noto_Sans_Bengali } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const notoBengali = Noto_Sans_Bengali({
  variable: "--font-bengali",
  subsets: ["bengali"],
});

// Runs before first paint so the saved theme and language never flash the wrong way.
// Keys are written by _components/site-prefs.tsx.
const PREFS_SCRIPT = `(function(){try{var d=document.documentElement,t=localStorage.getItem("theme");
if(t==="dark"||(!t&&matchMedia("(prefers-color-scheme: dark)").matches))d.classList.add("dark");
d.dataset.lang=localStorage.getItem("lang")==="bn"?"bn":"en"}catch(e){}})()`;

export const metadata: Metadata = {
  title: "Prep Pilot",
  description: "Personal preparation for job exams, interviews and languages.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // The prefs script changes class and data-lang before hydration, by design.
    <html
      lang="en"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${notoBengali.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
