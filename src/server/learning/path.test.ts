import { describe, expect, it } from "vitest";
import { buildPath } from "./path";

const syllabus = [
  { id: "s1", name: "Maths", topics: [{ id: "t1", name: "Algebra" }, { id: "t2", name: "Geometry" }] },
  { id: "s2", name: "English", topics: [{ id: "t3", name: "Grammar" }] },
];

describe("buildPath", () => {
  it("keeps syllabus order and marks done topics", () => {
    const path = buildPath(syllabus, new Set(["t2"]), []);
    expect(path.subjects.map((s) => s.topics.map((t) => [t.name, t.done]))).toEqual([
      [["Algebra", false], ["Geometry", true]],
      [["Grammar", false]],
    ]);
    expect(path.completed).toEqual({ done: 1, total: 3, percent: 33 });
  });

  it("points to the first unfinished topic, or nothing once all are done", () => {
    expect(buildPath(syllabus, new Set(["t1"]), []).next?.name).toBe("Geometry");
    expect(buildPath(syllabus, new Set(["t1", "t2", "t3"]), []).next).toBeNull();
  });

  it("lists weak topics of this track first, weakest first, ignoring other tracks' topics", () => {
    const weakest = [
      { topicId: "t3", accuracy: 20 },
      { topicId: "elsewhere", accuracy: 10 },
      { topicId: "t1", accuracy: 40 },
    ];
    const path = buildPath(syllabus, new Set(["t1"]), weakest);
    expect(path.focus.map((t) => [t.name, t.accuracy])).toEqual([["Grammar", 20], ["Algebra", 40]]);
    expect(path.subjects[0].topics[0]).toMatchObject({ name: "Algebra", weak: true, done: true });
  });

  it("handles a track with no topics", () => {
    expect(buildPath([], new Set(), [])).toEqual({ subjects: [], completed: { done: 0, total: 0, percent: 0 }, next: null, focus: [] });
  });
});
