const FALLBACK = "/dashboard";

// Only same-site paths: "//host" and "/\host" are treated by browsers as other origins.
export function safeRedirectPath(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/")) return FALLBACK;
  if (value.startsWith("//") || value.startsWith("/\\")) return FALLBACK;
  return value;
}
