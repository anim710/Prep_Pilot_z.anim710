type SyllabusSubject = { id: string; name: string; topics: { id: string; name: string }[] };
type WeakTopic = { topicId: string; accuracy: number | null };

export type PathTopic = { id: string; name: string; done: boolean; weak: boolean };

// The track's syllabus in order, with the learner's ticks, the next topic to study, and their weak
// topics (already ranked weakest first by the progress service) to revisit first.
export function buildPath(subjects: SyllabusSubject[], doneIds: Set<string>, weakest: WeakTopic[]) {
  const weakIds = new Set(weakest.map((w) => w.topicId));
  const pathSubjects = subjects.map((s) => ({
    ...s,
    topics: s.topics.map((t): PathTopic => ({ ...t, done: doneIds.has(t.id), weak: weakIds.has(t.id) })),
  }));

  const topics = pathSubjects.flatMap((s) => s.topics);
  const byId = new Map(topics.map((t) => [t.id, t]));
  const done = topics.filter((t) => t.done).length;

  return {
    subjects: pathSubjects,
    completed: { done, total: topics.length, percent: topics.length ? Math.round((done / topics.length) * 100) : 0 },
    next: topics.find((t) => !t.done) ?? null,
    focus: weakest.flatMap((w) => {
      const topic = byId.get(w.topicId);
      return topic ? [{ ...topic, accuracy: w.accuracy }] : [];
    }),
  };
}
