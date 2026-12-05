import type { WebLink } from "@/server/ai/provider";

// Hand-picked free sources shown on every topic page, so learners have somewhere to go when the
// AI web search is out of quota. Keyed by track slug, then subject slug ("" = whole track).
// shortcut: per-subject in code; move to a table when admins need to edit them.
const OFFICIAL: Record<string, Record<string, WebLink[]>> = {
  "bangladesh-bank-ad": {
    "": [
      { title: "Bangladesh Bank e-Recruitment (circulars and notices)", url: "https://erecruitment.bb.org.bd/" },
      { title: "Bangladesh Bank", url: "https://www.bb.org.bd/" },
    ],
    english: [{ title: "Khan Academy: Grammar", url: "https://www.khanacademy.org/humanities/grammar" }],
    mathematics: [
      { title: "Khan Academy: Arithmetic", url: "https://www.khanacademy.org/math/arithmetic" },
      { title: "Khan Academy: Algebra", url: "https://www.khanacademy.org/math/algebra" },
    ],
    "general-knowledge": [
      { title: "Bangladesh National Portal", url: "https://bangladesh.gov.bd/" },
      { title: "Bangladesh Bureau of Statistics", url: "https://bbs.gov.bd/" },
    ],
    ict: [{ title: "NCTB textbooks (ICT)", url: "https://nctb.gov.bd/" }],
  },
  "it-software-jobs": {
    "": [{ title: "CS50: Introduction to Computer Science (Harvard, free)", url: "https://cs50.harvard.edu/x/" }],
    javascript: [
      { title: "MDN: JavaScript Guide", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide" },
      { title: "The Modern JavaScript Tutorial", url: "https://javascript.info/" },
    ],
    dsa: [{ title: "VisuAlgo: data structures and algorithms, animated", url: "https://visualgo.net/en" }],
    databases: [
      { title: "PostgreSQL tutorial (official docs)", url: "https://www.postgresql.org/docs/current/tutorial.html" },
      { title: "SQLBolt: interactive SQL lessons", url: "https://sqlbolt.com/" },
    ],
    web: [{ title: "MDN: HTTP", url: "https://developer.mozilla.org/en-US/docs/Web/HTTP" }],
  },
};

export function officialResources(trackSlug: string, subjectSlug: string): WebLink[] {
  const track = OFFICIAL[trackSlug] ?? {};
  return [...(track[subjectSlug] ?? []), ...(track[""] ?? [])];
}
