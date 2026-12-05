// Integration tests create and delete rows. .env points at the cloud database, so stop before any
// test runs unless DATABASE_URL is local. Run tests with `npm test`, which sets the local stack's env.
const url = process.env.DATABASE_URL ?? "";
if (!/^postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/.test(url)) {
  throw new Error("Tests must run against the local database. Use `npm test` (scripts/with-local-env.mjs).");
}
