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

export async function listTracks(): Promise<TrackSummary[]> {
  return prisma.track.findMany({
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      subjects: { orderBy: { position: "asc" }, select: { id: true, name: true } },
      exams: { orderBy: { title: "asc" }, select: { id: true, title: true, durationMinutes: true } },
    },
  });
}
