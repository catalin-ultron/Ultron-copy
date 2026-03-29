import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

function getSupabase() {
  const cookieStore = cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { cookies: { getAll() { return cookieStore.getAll(); }, setAll() {} } },
  );
}

// eslint-disable-next-line @typescript-eslint/no-unused-vars
export async function GET(_req: NextRequest) {
  const start = Date.now();
  console.log("[Content Automations] GET request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Automations] GET auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Automations] GET user:", session.user.id.slice(0, 8));

  const { data, error } = await supabase
    .from("automation_rules")
    .select("*")
    .eq("user_id", session.user.id)
    .order("created_at", { ascending: false });

  if (error) {
    console.error("[Content Automations] GET query error:", error.message, "code:", error.code, "details:", error.details, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Automations] GET success — returned", data?.length ?? 0, "rules, activeCount:", data?.filter((r: { is_active: boolean }) => r.is_active).length ?? 0, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ rules: data });
}

export async function POST(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Automations] POST request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Automations] POST auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Automations] POST user:", session.user.id.slice(0, 8));

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Content Automations] POST JSON parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "stack:", parseErr instanceof Error ? parseErr.stack : undefined, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  if (body.id) {
    // Update existing rule via POST with id
    const { id, ...rest } = body;
    console.log("[Content Automations] POST updating existing rule:", {
      ruleId: id,
      updateFields: Object.keys(rest),
    });

    const { data, error } = await supabase
      .from("automation_rules")
      .update({ ...rest, updated_at: new Date().toISOString() })
      .eq("id", id as string)
      .eq("user_id", session.user.id)
      .select()
      .single();

    if (error) {
      console.error("[Content Automations] POST update error:", error.message, "code:", error.code, "details:", error.details, "ruleId:", id, "duration:", Date.now() - start, "ms");
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    console.log("[Content Automations] POST update success — ruleId:", data.id, "name:", data.name, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ rule: data });
  }

  // Create new rule
  console.log("[Content Automations] POST creating new rule:", {
    name: body.name,
    triggerType: body.trigger_type,
    actionType: body.action_type,
    platforms: body.platforms,
    hasDescription: !!body.description,
    hasTriggerConfig: !!body.trigger_config,
    hasActionConfig: !!body.action_config,
  });

  const { data, error } = await supabase.from("automation_rules").insert({
    user_id: session.user.id,
    name: body.name,
    description: body.description || null,
    trigger_type: body.trigger_type,
    trigger_config: body.trigger_config || {},
    action_type: body.action_type,
    action_config: body.action_config || {},
    platforms: body.platforms || [],
    is_active: true,
  }).select().single();

  if (error) {
    console.error("[Content Automations] POST insert error:", error.message, "code:", error.code, "details:", error.details, "name:", body.name, "triggerType:", body.trigger_type, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Automations] POST create success — ruleId:", data.id, "name:", data.name, "triggerType:", data.trigger_type, "actionType:", data.action_type, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ rule: data });
}

export async function PATCH(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Automations] PATCH request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Automations] PATCH auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Automations] PATCH user:", session.user.id.slice(0, 8));

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch (parseErr) {
    console.error("[Content Automations] PATCH JSON parse error:", parseErr instanceof Error ? parseErr.message : parseErr, "stack:", parseErr instanceof Error ? parseErr.stack : undefined, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const { id, ...updates } = body;
  if (!id) {
    console.error("[Content Automations] PATCH missing id in body, bodyKeys:", Object.keys(body), "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }

  console.log("[Content Automations] PATCH updating rule:", {
    ruleId: id,
    updateFields: Object.keys(updates),
    hasIsActive: "is_active" in updates,
    isActive: updates.is_active,
  });

  const { data, error } = await supabase
    .from("automation_rules")
    .update({ ...updates, updated_at: new Date().toISOString() })
    .eq("id", id as string)
    .eq("user_id", session.user.id)
    .select()
    .single();

  if (error) {
    console.error("[Content Automations] PATCH update error:", error.message, "code:", error.code, "details:", error.details, "ruleId:", id, "updateFields:", Object.keys(updates), "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Automations] PATCH success — ruleId:", data.id, "name:", data.name, "isActive:", data.is_active, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ rule: data });
}

export async function DELETE(req: NextRequest) {
  const start = Date.now();
  console.log("[Content Automations] DELETE request received");

  const supabase = getSupabase();
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) {
    console.log("[Content Automations] DELETE auth failed — no session, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  console.log("[Content Automations] DELETE user:", session.user.id.slice(0, 8));

  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) {
    console.error("[Content Automations] DELETE missing id param, duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  console.log("[Content Automations] DELETE ruleId:", id);

  const { error } = await supabase
    .from("automation_rules")
    .delete()
    .eq("id", id)
    .eq("user_id", session.user.id);

  if (error) {
    console.error("[Content Automations] DELETE error:", error.message, "code:", error.code, "ruleId:", id, "duration:", Date.now() - start, "ms");
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  console.log("[Content Automations] DELETE success — ruleId:", id, "duration:", Date.now() - start, "ms");
  return NextResponse.json({ success: true });
}
