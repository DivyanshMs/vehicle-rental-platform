import { createClient } from "@supabase/supabase-js";
import { getSupabaseServiceRoleEnv } from "./env";

/**
 * Creates a privileged Supabase client using the service role key.
 * Strictly for server-side admin operations, webhooks, and cron jobs.
 */
export function createSupabaseAdminClient() {
  const { url, serviceRoleKey } = getSupabaseServiceRoleEnv();

  return createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
