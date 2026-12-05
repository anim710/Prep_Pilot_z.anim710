import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";

afterAll(() => prisma.$disconnect());

describe("seeded catalogue", () => {
  it("contains the Bangladesh Bank AD and IT/Software tracks", async () => {
    const slugs = (await prisma.track.findMany({ select: { slug: true } })).map((t) => t.slug);
    expect(slugs).toEqual(expect.arrayContaining(["bangladesh-bank-ad", "it-software-jobs"]));
  });

  it("has enough approved questions to fill every exam section", async () => {
    const sections = await prisma.examSection.findMany({ include: { subject: true } });
    expect(sections.length).toBeGreaterThan(0);
    for (const section of sections) {
      const available = await prisma.question.count({
        where: { status: "APPROVED", topic: { subjectId: section.subjectId } },
      });
      expect(available, `subject ${section.subject.slug}`).toBeGreaterThanOrEqual(section.questionCount);
    }
  });

  it("gives every approved question exactly one correct option", async () => {
    const questions = await prisma.question.findMany({
      where: { status: "APPROVED" },
      select: { stem: true, options: { where: { isCorrect: true }, select: { id: true } } },
    });
    for (const q of questions) expect(q.options, q.stem).toHaveLength(1);
  });
});
