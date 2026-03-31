/**
 * GET /api/integrations/github/repos
 *
 * Returns the authenticated user's GitHub repos (up to 30, sorted by pushed_at).
 * Decrypts the stored GitHub token from the integrations table.
 */

import { createClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) {
    return Response.json({ error: "Not authenticated" }, { status: 401 });
  }

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  // Verify session and get user ID
  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user) {
    return Response.json({ error: "Invalid session" }, { status: 401 });
  }

  // Fetch encrypted GitHub token
  const { data: integration } = await supabase
    .from("integrations")
    .select("api_key_encrypted")
    .eq("user_id", user.id)
    .eq("provider", "github")
    .eq("status", "active")
    .single();

  if (!integration?.api_key_encrypted) {
    return Response.json({ repos: [], connected: false });
  }

  let githubToken: string;
  try {
    githubToken = decrypt(integration.api_key_encrypted);
  } catch {
    return Response.json({ error: "Failed to decrypt token" }, { status: 500 });
  }

  // Fetch repos from GitHub API
  const res = await fetch(
    "https://api.github.com/user/repos?sort=pushed&per_page=30&affiliation=owner,collaborator",
    {
      headers: {
        Authorization: `Bearer ${githubToken}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "Ultron",
      },
      signal: AbortSignal.timeout(8000),
    }
  );

  if (!res.ok) {
    return Response.json({ error: `GitHub API error ${res.status}` }, { status: 502 });
  }

  const data = await res.json();
  const repos = (data as Array<{ full_name: string; default_branch: string; private: boolean; pushed_at: string }>)
    .map(r => ({
      full_name: r.full_name,
      default_branch: r.default_branch,
      private: r.private,
    }));

  return Response.json({ repos, connected: true });
}
