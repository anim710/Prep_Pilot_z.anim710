import "server-only";
import { prisma } from "@/lib/db";

export type TrackSummary = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  subjects: { id: string; name: string }[];
  exams: { id: string; title: string; durationMinutes: number }[];
};

export type TopicOption = { id: string; label: string };

// Flat "Track › Subject › Topic" list for pickers.
export async function listTopicOptions(): Promise<TopicOption[]> {
  const topics = await prisma.topic.findMany({
    orderBy: [{ subject: { track: { name: "asc" } } }, { subject: { position: "asc" } }, { position: "asc" }],
    select: { id: true, name: true, subject: { select: { name: true, track: { select: { name: true } } } } },
  });
  return topics.map((t) => ({ id: t.id, label: `${t.subject.track.name} › ${t.subject.name} › ${t.name}` }));
}

// Only exams with a published blueprint are listed; the duration is that version's.
export async function listTracks(): Promise<TrackSummary[]> {
  const tracks = await prisma.track.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      subjects: { orderBy: { position: "asc" }, select: { id: true, name: true } },
      exams: {
        where: { blueprints: { some: { status: "PUBLISHED" } } },
        orderBy: { title: "asc" },
        select: { id: true, title: true, blueprints: { where: { status: "PUBLISHED" }, select: { durationMinutes: true } } },
      },
    },
  });
  return tracks.map(({ exams, ...track }) => ({
    ...track,
    exams: exams.map(({ blueprints, ...exam }) => ({ ...exam, durationMinutes: blueprints[0].durationMinutes })),
  }));
}
