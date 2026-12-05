// Runs a command against the LOCAL Supabase stack: `node scripts/with-local-env.mjs <command> [args...]`.
// .env points at the cloud project, and dotenv never overrides variables already set, so setting them
// here keeps tests, migrations and seeds off the cloud database.
import { execFileSync, spawnSync } from "node:child_process";

const [command, ...args] = process.argv.slice(2);
if (!command) {
  console.error("Usage: node scripts/with-local-env.mjs <command> [args...]");
  process.exit(2);
}

let status;
try {
  const out = execFileSync("npx", ["supabase", "status", "-o", "json"], { encoding: "utf8", shell: true, stdio: ["ignore", "pipe", "ignore"] });
  status = JSON.parse(out.slice(out.indexOf("{")));
} catch {
  console.error("The local Supabase stack is not running. Start it with `npx supabase start`.");
  process.exit(1);
}

const env = {
  ...process.env,
  DATABASE_URL: status.DB_URL,
  NEXT_PUBLIC_SUPABASE_URL: status.API_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: status.PUBLISHABLE_KEY,
  SUPABASE_SECRET_KEY: status.SECRET_KEY,
};
if (!/^postgres(ql)?:\/\/[^@]+@(127\.0\.0\.1|localhost):/.test(env.DATABASE_URL ?? "")) {
  console.error("Refusing to run: the local stack did not report a local database URL.");
  process.exit(1);
}

const result = spawnSync(command, args, { env, stdio: "inherit", shell: true });
process.exit(result.status ?? 1);
