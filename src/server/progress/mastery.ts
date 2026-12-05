export type TopicTally = { topicId: string; track: string; subject: string; topic: string; correct: number; wrong: number; skipped: number };
export type TopicMastery = TopicTally & { seen: number; answered: number; accuracy: number | null };

// A topic is weak once there is enough evidence (answers, not skips) and accuracy is below the bar.
export const WEAK_TOPIC = { minAnswered: 3, belowAccuracy: 60, show: 5 };

const percent = (part: number, whole: number) => (whole === 0 ? null : Math.round((part / whole) * 100));

export function summarizeMastery(tallies: TopicTally[]) {
  const topics: TopicMastery[] = tallies.map((t) => {
    const answered = t.correct + t.wrong;
    return { ...t, seen: answered + t.skipped, answered, accuracy: percent(t.correct, answered) };
  });

  // weak is every weak topic (learning paths filter it by track); weakest is the top few to display.
  const weak = topics
    .filter((t) => t.answered >= WEAK_TOPIC.minAnswered && t.accuracy !== null && t.accuracy < WEAK_TOPIC.belowAccuracy)
    .toSorted((a, b) => a.accuracy! - b.accuracy! || b.answered - a.answered);
  const weakest = weak.slice(0, WEAK_TOPIC.show);

  const sum = (pick: (t: TopicMastery) => number) => topics.reduce((n, t) => n + pick(t), 0);
  const answered = sum((t) => t.answered);
  const correct = sum((t) => t.correct);
  const overall = { seen: sum((t) => t.seen), answered, correct, accuracy: percent(correct, answered) };

  return { topics, weak, weakest, overall };
}
