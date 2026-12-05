import { describe, expect, it } from "vitest";
import { officialResources } from "./official-resources";

describe("officialResources", () => {
  it("lists the subject's own links first, then the whole track's", () => {
    const links = officialResources("it-software-jobs", "databases");
    expect(links.map((l) => l.url)).toEqual([
      "https://www.postgresql.org/docs/current/tutorial.html",
      "https://sqlbolt.com/",
      "https://cs50.harvard.edu/x/",
    ]);
  });

  it("falls back to the track's links for a subject without its own, and to none for an unknown track", () => {
    expect(officialResources("bangladesh-bank-ad", "analytical-ability").map((l) => l.url)).toEqual([
      "https://erecruitment.bb.org.bd/",
      "https://www.bb.org.bd/",
    ]);
    expect(officialResources("no-such-track", "ict")).toEqual([]);
  });
});
