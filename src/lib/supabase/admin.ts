import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { publicEnv } from "@/lib/env";

export { RESOURCES_BUCKET } from "./buckets";

let client: SupabaseClient | undefined;

// Secret-key client for Storage. It bypasses Supabase policies, so only service-layer code that has
// already checked ownership may use it. Never import it from a Client Component.
export function getSupabaseAdmin(): SupabaseClient {
  if (client) return client;
  const secretKey = z.string().min(1).safeParse(process.env.SUPABASE_SECRET_KEY);
  if (!secretKey.success) {
    throw new Error("SUPABASE_SECRET_KEY is not set. See .env.example (`npx supabase status` prints the local key).");
  }
  client = createClient(publicEnv.NEXT_PUBLIC_SUPABASE_URL, secretKey.data, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
