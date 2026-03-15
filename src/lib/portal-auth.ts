import { createHash } from "crypto";
import { createClient } from "@supabase/supabase-js";
import type { Deployment } from "@/lib/supabase";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Validate a portal share token.
 * Hashes the incoming token with SHA256 and looks up the deployment.
 * Returns the deployment row if valid and active, null otherwise.
 */
export async function validatePortalToken(
  token: string
): Promise<Deployment | null> {
  if (!token || token.length < 16) return null;

  const hash = hashToken(token);
  const db = createClient(supabaseUrl, supabaseServiceKey);

  const { data, error } = await db
    .from("deployments")
    .select("*")
    .eq("share_token_hash", hash)
    .single();

  if (error || !data) return null;
  if (!data.share_token_active) return null;

  return data as Deployment;
}
