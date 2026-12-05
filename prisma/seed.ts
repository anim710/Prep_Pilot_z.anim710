import "dotenv/config";
import { prisma } from "../src/lib/db";
import type { TrackCategory } from "../src/generated/prisma/client";
import { DEFAULT_RULES, totalMarks } from "../src/server/exams/blueprint";
import { questionFingerprint } from "../src/server/question-bank/fingerprint";

type SeedQuestion = { stem: string; options: string[]; correct: number; explanation: string };
type SeedTopic = { slug: string; name: string; questions: SeedQuestion[] };
type SeedSubject = { slug: string; name: string; topics: SeedTopic[] };
type SeedExam = {
  slug: string;
  title: string;
  durationMinutes: number;
  negativeMarkPerWrong: number;
  perSubject: number;
};
type SeedTrack = {
  slug: string;
  name: string;
  description: string;
  category: TrackCategory;
  subjects: SeedSubject[];
  exam: SeedExam;
};

const SOURCE = "Prep Pilot sample question";

const tracks: SeedTrack[] = [
  {
    slug: "bangladesh-bank-ad",
    name: "Bangladesh Bank Assistant Director",
    description: "Preliminary MCQ preparation. Verify the exam format against the current official circular.",
    category: "BANK_JOB",
    exam: { slug: "practice-mock-1", title: "Practice Mock 1 (sample format)", durationMinutes: 10, negativeMarkPerWrong: 0.25, perSubject: 2 },
    subjects: [
      {
        slug: "english", name: "English",
        topics: [{
          slug: "grammar", name: "Grammar & Vocabulary",
          questions: [
            { stem: "Choose the correct sentence.", options: ["Neither of the boys have finished.", "Neither of the boys has finished.", "Neither of the boy has finished.", "Neither of boys have finished."], correct: 1, explanation: "'Neither' is singular, so it takes the singular verb 'has'." },
            { stem: "Choose the synonym of 'abundant'.", options: ["Scarce", "Plentiful", "Rare", "Meagre"], correct: 1, explanation: "'Abundant' means existing in large quantities: plentiful." },
            { stem: "He is fond ___ music.", options: ["of", "with", "for", "at"], correct: 0, explanation: "'Fond' is always followed by the preposition 'of'." },
          ],
        }],
      },
      {
        slug: "mathematics", name: "Mathematics",
        topics: [{
          slug: "percentage-interest", name: "Percentage & Interest",
          questions: [
            { stem: "What is 20% of 250?", options: ["40", "45", "50", "55"], correct: 2, explanation: "250 × 20 / 100 = 50." },
            { stem: "A price rises from 80 to 100. What is the percentage increase?", options: ["20%", "25%", "30%", "15%"], correct: 1, explanation: "Increase 20 on base 80: 20 / 80 × 100 = 25%." },
            { stem: "Simple interest on Tk 5,000 at 8% per annum for 3 years is:", options: ["Tk 1,000", "Tk 1,100", "Tk 1,200", "Tk 1,300"], correct: 2, explanation: "SI = P × r × t = 5000 × 0.08 × 3 = 1200." },
          ],
        }],
      },
      {
        slug: "general-knowledge", name: "General Knowledge",
        topics: [{
          slug: "bangladesh-affairs", name: "Bangladesh Affairs",
          questions: [
            { stem: "When is the Independence Day of Bangladesh?", options: ["16 December", "21 February", "26 March", "17 April"], correct: 2, explanation: "Independence Day is 26 March; 16 December is Victory Day." },
            { stem: "What is the currency of Bangladesh?", options: ["Rupee", "Taka", "Rupiah", "Ringgit"], correct: 1, explanation: "The Bangladeshi currency is the Taka (BDT)." },
          ],
        }],
      },
      {
        slug: "analytical-ability", name: "Analytical Ability",
        topics: [{
          slug: "series-reasoning", name: "Series & Reasoning",
          questions: [
            { stem: "Find the next number: 2, 6, 12, 20, 30, ?", options: ["40", "42", "44", "36"], correct: 1, explanation: "Differences are 4, 6, 8, 10, so the next difference is 12: 30 + 12 = 42." },
            { stem: "A is taller than B, and B is taller than C. Who is the shortest?", options: ["A", "B", "C", "Cannot be determined"], correct: 2, explanation: "A > B > C, so C is the shortest." },
          ],
        }],
      },
      {
        slug: "ict", name: "ICT",
        topics: [{
          slug: "computer-basics", name: "Computer Basics",
          questions: [
            { stem: "In binary units, 1 KB equals:", options: ["1000 bytes", "1024 bytes", "512 bytes", "2048 bytes"], correct: 1, explanation: "1 KB (kibibyte) = 2^10 = 1024 bytes." },
            { stem: "Which of these is an input device?", options: ["Monitor", "Printer", "Keyboard", "Speaker"], correct: 2, explanation: "A keyboard sends data into the computer; the others output data." },
          ],
        }],
      },
    ],
  },
  {
    slug: "it-software-jobs",
    name: "IT / Software Engineering Jobs",
    description: "Written tests and technical screening for software roles.",
    category: "IT_JOB",
    exam: { slug: "practice-mock-1", title: "Practice Mock 1", durationMinutes: 10, negativeMarkPerWrong: 0, perSubject: 2 },
    subjects: [
      {
        slug: "javascript", name: "JavaScript",
        topics: [{
          slug: "language-basics", name: "Language Basics",
          questions: [
            { stem: "What does `typeof null` return in JavaScript?", options: ["\"null\"", "\"object\"", "\"undefined\"", "\"number\""], correct: 1, explanation: "A long-standing language quirk: typeof null is \"object\"." },
            { stem: "What does `[1, 2, 3].map(x => x * 2)` return?", options: ["[1, 2, 3]", "[2, 4, 6]", "12", "undefined"], correct: 1, explanation: "map returns a new array with each element doubled." },
            { stem: "What is the result of `0.1 + 0.2 === 0.3`?", options: ["true", "false", "TypeError", "NaN"], correct: 1, explanation: "Binary floating point gives 0.30000000000000004, so the comparison is false." },
          ],
        }],
      },
      {
        slug: "dsa", name: "Data Structures & Algorithms",
        topics: [{
          slug: "complexity-basics", name: "Complexity & Basic Structures",
          questions: [
            { stem: "Time complexity of binary search on a sorted array of n items:", options: ["O(n)", "O(log n)", "O(n log n)", "O(1)"], correct: 1, explanation: "Each step halves the search space." },
            { stem: "A stack follows which order?", options: ["FIFO", "LIFO", "Random", "Priority"], correct: 1, explanation: "Last In, First Out: push and pop happen at the same end." },
          ],
        }],
      },
      {
        slug: "databases", name: "Databases & SQL",
        topics: [{
          slug: "sql-basics", name: "SQL Basics",
          questions: [
            { stem: "Which keyword removes duplicate rows from a SELECT result?", options: ["UNIQUE", "DISTINCT", "GROUP", "FILTER"], correct: 1, explanation: "SELECT DISTINCT returns only unique rows." },
            { stem: "Which normal form removes partial dependency on a composite key?", options: ["1NF", "2NF", "3NF", "BCNF"], correct: 1, explanation: "2NF requires every non-key attribute to depend on the whole key." },
          ],
        }],
      },
      {
        slug: "web", name: "Web Fundamentals",
        topics: [{
          slug: "http", name: "HTTP",
          questions: [
            { stem: "HTTP status code 404 means:", options: ["Server error", "Not Found", "Unauthorized", "Created"], correct: 1, explanation: "404 Not Found: the server cannot find the requested resource." },
            { stem: "Which HTTP status code means a resource was created?", options: ["200", "201", "204", "301"], correct: 1, explanation: "201 Created is returned after a successful create." },
          ],
        }],
      },
    ],
  },
];

async function seedTrack(t: SeedTrack): Promise<void> {
  const track = await prisma.track.upsert({
    where: { slug: t.slug },
    update: { name: t.name, description: t.description, category: t.category },
    create: { slug: t.slug, name: t.name, description: t.description, category: t.category },
  });

  const subjectIds: string[] = [];
  for (const [si, s] of t.subjects.entries()) {
    const subject = await prisma.subject.upsert({
      where: { trackId_slug: { trackId: track.id, slug: s.slug } },
      update: { name: s.name, position: si },
      create: { trackId: track.id, slug: s.slug, name: s.name, position: si },
    });
    subjectIds.push(subject.id);

    for (const [ti, tp] of s.topics.entries()) {
      const topic = await prisma.topic.upsert({
        where: { subjectId_slug: { subjectId: subject.id, slug: tp.slug } },
        update: { name: tp.name, position: ti },
        create: { subjectId: subject.id, slug: tp.slug, name: tp.name, position: ti },
      });
      for (const q of tp.questions) {
        const contentHash = questionFingerprint({ type: "MCQ", stem: q.stem, options: q.options });
        const exists = await prisma.question.findFirst({ where: { topicId: topic.id, stem: q.stem }, select: { id: true } });
        if (exists) {
          await prisma.question.updateMany({ where: { id: exists.id, contentHash: null }, data: { contentHash } });
          continue;
        }
        await prisma.question.create({
          data: {
            topicId: topic.id, stem: q.stem, explanation: q.explanation, status: "APPROVED", source: SOURCE, contentHash,
            options: { create: q.options.map((text, position) => ({ text, position, isCorrect: position === q.correct })) },
          },
        });
      }
    }
  }

  const exam = await prisma.exam.upsert({
    where: { trackId_slug: { trackId: track.id, slug: t.exam.slug } },
    update: { title: t.exam.title, durationMinutes: t.exam.durationMinutes, negativeMarkPerWrong: t.exam.negativeMarkPerWrong },
    create: { trackId: track.id, slug: t.exam.slug, title: t.exam.title, durationMinutes: t.exam.durationMinutes, negativeMarkPerWrong: t.exam.negativeMarkPerWrong },
  });
  for (const [position, subjectId] of subjectIds.entries()) {
    await prisma.examSection.upsert({
      where: { examId_position: { examId: exam.id, position } },
      update: { subjectId, questionCount: t.exam.perSubject },
      create: { examId: exam.id, subjectId, position, questionCount: t.exam.perSubject },
    });
  }

  // Published blueprints are frozen, so an existing one is left alone; change the rules with a new version.
  const hasBlueprint = await prisma.examBlueprint.count({ where: { examId: exam.id } });
  if (hasBlueprint === 0) {
    const marks = "1";
    // Created as a draft because sections can't be added to a published blueprint, then published.
    const blueprint = await prisma.examBlueprint.create({
      data: {
        examId: exam.id,
        version: 1,
        durationMinutes: t.exam.durationMinutes,
        marksPerQuestion: marks,
        negativeMarkPerWrong: String(t.exam.negativeMarkPerWrong),
        totalMarks: totalMarks(marks, subjectIds.map(() => ({ questionCount: t.exam.perSubject, marksPerQuestion: null }))),
        rules: DEFAULT_RULES,
        sections: { create: subjectIds.map((subjectId, position) => ({ subjectId, position, questionCount: t.exam.perSubject })) },
      },
      select: { id: true },
    });
    await prisma.examBlueprint.update({ where: { id: blueprint.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
  }
}

async function main(): Promise<void> {
  for (const t of tracks) await seedTrack(t);
  const counts = { tracks: await prisma.track.count(), questions: await prisma.question.count(), exams: await prisma.exam.count() };
  console.info("Seed complete", counts);
}

main()
  .catch((error: unknown) => {
    console.error("Seed failed", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
