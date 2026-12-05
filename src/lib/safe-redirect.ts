const FALLBACK = "/dashboard";
const BASE = "http://same-site.invalid";

// Only same-site paths. Browsers strip tabs/newlines and treat "\" as "/", so "/\t/evil" or
// "/\evil" become "//evil" (another origin). Reject those characters, then let the URL parser
// confirm the result stays on our origin.
export function safeRedirectPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return FALLBACK;
  if (/[\x00-\x1F\x7F\s\\]/.test(value)) return FALLBACK;
  const url = new URL(value, BASE);
  if (url.origin !== BASE) return FALLBACK;
  // Dot segments can normalise "/.//evil" into "//evil", so validate what we actually return.
  const path = url.pathname + url.search + url.hash;
  return path.startsWith("//") ? FALLBACK : path;
}
