/**
 * GET /api/integrations/github/branches?repo=owner/name
 *
 * Returns branches for a given repo using the stored GitHub token.
 */

import { createClient } from "@supabase/supabase-js";
import { decrypt } from "@/lib/encryption";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(req: Request) {
  const url = new URL(req.url);
  const repo = url.searchParams.get("repo");

  const authHeader = req.headers.get("authorization");
  const token = authHeader?.replace("Bearer ", "");
  if (!token) return Response.json({ error: "Not authenticated" }, { status: 401 });
  if (!repo) return Response.json({ error: "repo is required" }, { status: 400 });

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  );

  const { data: { user } } = await supabase.auth.getUser(token);
  if (!user) return Response.json({ error: "Invalid session" }, { status: 401 });

  const { data: integration } = await supabase
    .from("integrations")
    .select("api_key_encrypted")
    .eq("user_id", user.id)
    .eq("provider", "github")
    .eq("status", "active")
    .single();

  if (!integration?.api_key_encrypted) return Response.json({ branches: [] });

  let githubToken: string;
  try { githubToken = decrypt(integration.api_key_encrypted); }
  catch { return Response.json({ error: "Failed to decrypt token" }, { status: 500 }); }

  const res = await fetch(
    `https://api.github.com/repos/${repo}/branches?per_page=50`,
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

  if (!res.ok) return Response.json({ branches: [] });

  const data = await res.json() as Array<{ name: string }>;
  return Response.json({ branches: data.map(b => b.name) });
}
