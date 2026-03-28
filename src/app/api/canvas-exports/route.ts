/**
 * GET /api/canvas-exports
 *
 * Lists the user's saved canvas exports from Supabase Storage.
 * Used by the EmailSequenceBuilder to populate "Attach from Library" dropdown.
 */

import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

function getAuthClient() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

export async function GET() {
  const supabase = getAuthClient();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const admin = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );

  try {
    const { data: files, error } = await admin.storage
      .from("canvas-exports")
      .list(session.user.id, { limit: 50, sortBy: { column: "created_at", order: "desc" } });

    if (error) {
      return Response.json({ files: [], error: error.message });
    }

    const result = (files || []).map((f) => ({
      storage_path: `${session.user.id}/${f.name}`,
      name: f.name,
      content_type: f.name.endsWith(".pdf") ? "application/pdf" : "image/png",
      size: f.metadata?.size || 0,
    }));

    return Response.json({ files: result });
  } catch (err) {
    return Response.json({ files: [], error: err instanceof Error ? err.message : "Failed" });
  }
}
