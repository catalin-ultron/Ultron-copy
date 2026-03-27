import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

function getAdmin() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
  );
}

interface SegmentFilter {
  field: string;
  operator: string;
  value: string | number | boolean | null;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function applyFilter(query: any, filter: SegmentFilter) {
  const { field, operator, value } = filter;

  switch (operator) {
    case "equals":
      return query.eq(field, value);
    case "not_equals":
      return query.neq(field, value);
    case "contains":
      return query.ilike(field, `%${value}%`);
    case "not_contains":
      return query.not(field, "ilike", `%${value}%`);
    case "starts_with":
      return query.ilike(field, `${value}%`);
    case "ends_with":
      return query.ilike(field, `%${value}`);
    case "greater_than":
      return query.gt(field, value);
    case "less_than":
      return query.lt(field, value);
    case "is_empty":
      return query.is(field, null);
    case "is_not_empty":
      return query.not(field, "is", null);
    default:
      return query.eq(field, value);
  }
}

export async function POST(req: NextRequest) {
  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const { filters, match_type } = body as {
    filters: SegmentFilter[];
    match_type: "all" | "any";
  };

  if (!filters || !match_type) {
    return NextResponse.json({ error: "Missing required fields: filters, match_type" }, { status: 400 });
  }

  const admin = getAdmin();

  if (match_type === "any" && filters.length > 1) {
    // For "any" match, run each filter separately and union the results
    const leadIdSets = await Promise.all(
      filters.map(async (filter) => {
        let query = admin
          .from("leads")
          .select("id")
          .eq("user_id", session.user.id);
        query = applyFilter(query, filter);
        const { data } = await query;
        return (data || []).map((row: { id: string }) => row.id);
      }),
    );

    const union = new Set<string>();
    for (const ids of leadIdSets) {
      for (const id of ids) union.add(id);
    }

    return NextResponse.json({ count: union.size });
  }

  // For "all" match, chain all filters on a single query
  let query = admin
    .from("leads")
    .select("id", { count: "exact", head: true })
    .eq("user_id", session.user.id);

  for (const filter of filters) {
    query = applyFilter(query, filter);
  }

  const { count, error } = await query;

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ count: count || 0 });
}
