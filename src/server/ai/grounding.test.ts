import { describe, expect, it } from "vitest";
import { MAX_WEB_LINKS, resolveGroundingLinks } from "./grounding";

const REDIRECT = "https://vertexaisearch.cloud.google.com/grounding-api-redirect/";

// Fake fetch: each redirect id answers 302 with the mapped Location, or fails.
function fakeFetch(targets: Record<string, string | Error>) {
  const requested: string[] = [];
  const impl = (async (input: string | URL | Request) => {
    const url = String(input);
    requested.push(url);
    const target = targets[url.slice(REDIRECT.length)];
    if (target instanceof Error) throw target;
    return new Response(null, { status: 302, headers: target ? { location: target } : {} });
  }) as typeof fetch;
  return { impl, requested };
}

const chunk = (uri: string, title?: string) => ({ web: { uri, title } });

describe("resolveGroundingLinks", () => {
  it("replaces Google redirect links with the page they lead to, keeping the source title", async () => {
    const { impl } = fakeFetch({ a: "https://developer.mozilla.org/en-US/docs/Web/JavaScript" });
    expect(await resolveGroundingLinks([chunk(`${REDIRECT}a`, "developer.mozilla.org")], impl)).toEqual([
      { title: "developer.mozilla.org", url: "https://developer.mozilla.org/en-US/docs/Web/JavaScript" },
    ]);
  });

  it("drops links whose redirect fails, has no target, or leads to a non-http(s) URL", async () => {
    const { impl } = fakeFetch({ fail: new Error("timeout"), none: "", js: "javascript:alert(1)", ok: "https://ok.example/" });
    const links = await resolveGroundingLinks(
      [chunk(`${REDIRECT}fail`), chunk(`${REDIRECT}none`), chunk(`${REDIRECT}js`), chunk(`${REDIRECT}ok`), chunk("ftp://x.example/")],
      impl,
    );
    expect(links).toEqual([{ title: "ok.example", url: "https://ok.example/" }]);
  });

  it("keeps direct http(s) links without fetching them, and removes duplicates", async () => {
    const { impl, requested } = fakeFetch({ dup: "https://same.example/page" });
    const links = await resolveGroundingLinks(
      [chunk("https://same.example/page", "Same"), chunk(`${REDIRECT}dup`, "Same again"), { web: {} }, {}],
      impl,
    );
    expect(links).toEqual([{ title: "Same", url: "https://same.example/page" }]);
    expect(requested).toEqual([`${REDIRECT}dup`]);
  });

  it(`returns at most ${MAX_WEB_LINKS} links`, async () => {
    const chunks = Array.from({ length: MAX_WEB_LINKS + 3 }, (_, i) => chunk(`https://site${i}.example/`));
    expect(await resolveGroundingLinks(chunks, fakeFetch({}).impl)).toHaveLength(MAX_WEB_LINKS);
  });
});
