import { createClient } from "@supabase/supabase-js";

export const runtime = "edge";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export async function GET(req: Request) {
  // Auth — Bearer token or session cookie
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  const supabase = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: authHeader ? { Authorization: authHeader } : {} },
  });

  let userId: string | null = null;

  if (accessToken) {
    const { data: { user }, error } = await supabase.auth.getUser(accessToken);
    if (user && !error) userId = user.id;
  }

  if (!userId) {
    const cookieHeader = req.headers.get("cookie");
    if (cookieHeader) {
      const cookieClient = createClient(supabaseUrl, supabaseAnonKey, {
        global: { headers: { Cookie: cookieHeader } },
      });
      const { data: { user }, error } = await cookieClient.auth.getUser();
      if (user && !error) userId = user.id;
    }
  }

  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("conversations")
    .select("id, title, updated_at, department")
    .eq("user_id", userId)
    .order("updated_at", { ascending: false })
    .limit(20);

  if (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }

  const conversations = (data || []).map((c) => ({
    id: c.id as string,
    updated_at: c.updated_at as string,
    preview: ((c.title as string) || "New conversation").slice(0, 40),
    department: c.department as string | null,
  }));

  return Response.json({ conversations });
}
