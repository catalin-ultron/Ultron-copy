import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";
import { Resend } from "resend";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function generateWorkspaceCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "UTR-";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

async function getAuth(req: Request): Promise<{ db: SupabaseClient; user: User } | null> {
  const authHeader = req.headers.get("authorization");
  const accessToken = authHeader?.replace("Bearer ", "");

  if (accessToken) {
    const client = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: `Bearer ${accessToken}` } },
    });
    const { data: { user }, error } = await client.auth.getUser(accessToken);
    if (user && !error) return { db: client, user };
  }

  const cookieStore = await cookies();
  const client = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() { return cookieStore.getAll(); },
      setAll() {},
    },
  });
  const { data: { user }, error } = await client.auth.getUser();
  if (user && !error) return { db: client, user };
  return null;
}

// PATCH — update profile fields during onboarding steps
export async function PATCH(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { db, user } = auth;

    const body = await req.json();

    const allowed = [
      "full_name",
      "business_name",
      "business_description",
      "icp_description",
      "voice_tone",
      "platforms",
      "website_url",
    ];
    const updates: Record<string, unknown> = {};
    for (const key of allowed) {
      if (key in body) updates[key] = body[key];
    }

    if (Object.keys(updates).length === 0) {
      return Response.json({ error: "No valid fields" }, { status: 400 });
    }

    // Ensure profile exists (upsert)
    const { data: existing } = await db
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .single();

    if (!existing) {
      const { error: insertError } = await db.from("profiles").insert({
        id: user.id,
        full_name: user.user_metadata?.full_name || null,
        plan: "free",
        workspace_code: generateWorkspaceCode(),
        onboarding_completed: false,
        ...updates,
      });
      if (insertError) {
        console.error("[Onboarding PATCH] Insert failed:", insertError.message);
        return Response.json({ error: insertError.message }, { status: 500 });
      }
      return Response.json({ ok: true });
    }

    const { error } = await db
      .from("profiles")
      .update(updates)
      .eq("id", user.id);

    if (error) {
      console.error("[Onboarding PATCH] Update failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Onboarding PATCH] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// POST — complete onboarding
export async function POST(req: Request) {
  try {
    const auth = await getAuth(req);
    if (!auth) {
      return Response.json({ error: "Unauthorized" }, { status: 401 });
    }
    const { db, user } = auth;

    // Ensure profile exists
    const { data: existing } = await db
      .from("profiles")
      .select("id")
      .eq("id", user.id)
      .single();

    if (!existing) {
      const { error: insertError } = await db.from("profiles").insert({
        id: user.id,
        full_name: user.user_metadata?.full_name || null,
        plan: "free",
        workspace_code: generateWorkspaceCode(),
        onboarding_completed: true,
      });
      if (insertError) {
        console.error("[Onboarding POST] Insert failed:", insertError.message);
        return Response.json({ error: insertError.message }, { status: 500 });
      }
      return Response.json({ ok: true });
    }

    // Backfill workspace_code if the profile exists but has none
    // (DB trigger creates profile without it, so the if(!existing) path never runs)
    const { data: profile } = await db
      .from("profiles")
      .select("workspace_code")
      .eq("id", user.id)
      .single();

    if (profile && !profile.workspace_code) {
      const adminDb = createClient(supabaseUrl, supabaseServiceKey);
      await adminDb
        .from("profiles")
        .update({ workspace_code: generateWorkspaceCode() })
        .eq("id", user.id);
    }

    const { error } = await db
      .from("profiles")
      .update({ onboarding_completed: true })
      .eq("id", user.id);

    if (error) {
      console.error("[Onboarding POST] Complete failed:", error.message);
      return Response.json({ error: error.message }, { status: 500 });
    }

    // Send welcome email (non-blocking)
    if (process.env.RESEND_API_KEY && user.email) {
      const firstName = user.user_metadata?.full_name?.split(" ")[0] || "";
      sendWelcomeEmail(user.email, firstName).catch((err) =>
        console.error("[Onboarding POST] Welcome email failed:", err)
      );
    }

    return Response.json({ ok: true });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[Onboarding POST] Error:", msg);
    return Response.json({ error: msg }, { status: 500 });
  }
}

// ── Welcome email ────────────────────────────────────────────────────────────

const FROM_EMAIL = process.env.FROM_EMAIL || "ultron@51ultron.com";

function welcomeSection(icon: string, title: string, subtitle: string, description: string, bullets: string[], footer: string, buttonLabel: string, buttonUrl: string) {
  return `
    <div style="border:1px solid #222;border-radius:12px;padding:24px;margin-bottom:20px">
      <div style="margin-bottom:16px">
        <div style="color:#fff;font-size:14px;font-weight:600">${icon} ${title}</div>
        <div style="color:#888;font-size:12px;margin-top:2px">${subtitle}</div>
      </div>
      <p style="color:#aaa;font-size:14px;margin:0 0 12px">${description}</p>
      <div style="margin-bottom:12px">
        ${bullets.map(b => `<div style="margin-bottom:6px"><span style="color:#666;font-size:8px">&#9679;</span> <span style="color:#fff;font-size:14px">${b}</span></div>`).join("")}
      </div>
      <p style="color:#888;font-size:13px;margin:0 0 16px;line-height:1.5">${footer}</p>
      <a href="${buttonUrl}" style="display:inline-block;padding:8px 16px;background:#1a1a1a;border:1px solid #333;border-radius:8px;color:#fff;font-size:13px;text-decoration:none;font-weight:500">${buttonLabel} &#8594;</a>
    </div>`;
}

function buildWelcomeHtml(firstName: string) {
  const name = firstName || "there";
  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="background:#000;color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;padding:32px;margin:0">
<div style="max-width:640px;margin:0 auto;background:#0a0a0a;border:1px solid #1a1a1a;border-radius:16px;overflow:hidden">
  <div style="padding:32px 32px 24px">
    <img src="https://app.51ultron.com/logo.png" alt="Ultron" width="48" height="48" style="border-radius:12px;display:block;margin-bottom:20px" />
    <h1 style="color:#fff;font-size:24px;font-weight:600;margin:0 0 12px">Welcome, ${name}</h1>
    <p style="color:#aaa;font-size:14px;margin:0 0 12px;line-height:1.6">I will point you to a couple of fast tracks to get me set up for your business regardless of your stage.</p>
    <p style="color:#aaa;font-size:14px;margin:0 0 12px;line-height:1.6">Start by completing your profile. The more context I have about your company, market, and goals, the better I can tailor strategy, content, outreach, and research to your exact needs.</p>
    <p style="color:#aaa;font-size:14px;margin:0;line-height:1.6">You can also switch my personality and operating mode depending on what you are working on.</p>
  </div>
  <div style="border-top:1px solid #1a1a1a"></div>
  <div style="padding:24px 32px 32px">
    ${welcomeSection(
      "&#128100;",
      "Complete your profile",
      "Set me up with the right business context",
      "Your profile helps me understand:",
      ["Who you sell to", "What industry you operate in", "How you want me to sound", "What kind of outcomes you want me to optimize for"],
      "The better your profile, the better my outputs. Complete your profile before doing anything else.",
      "Complete Profile",
      "https://app.51ultron.com/dashboard/chat"
    )}
    ${welcomeSection(
      "&#9638;&#9638;",
      "Use templates for instant value",
      "Start with a template and I will do the heavy lifting",
      "Inside the chat box, you will find a library of pre-built templates across:",
      ["Marketing", "Sales", "Content", "Finance", "Fundraising"],
      "Choose one, and I will generate structured outputs, dashboards, and insights to help you quickly see what is missing, what can be improved, and what to do next. This is the fastest way to get a first result.",
      "Browse Templates",
      "https://app.51ultron.com/dashboard/chat"
    )}
    ${welcomeSection(
      "&#9002;&#95;",
      "Activate specialized agents",
      "Use agents when you want me to execute deeper work in parallel",
      "If you want me to route work to specialized agents, use the / slash command in chat.",
      ["I will dispatch the right tasks across research, prospecting, outreach, strategy, and content", "Work runs in parallel instead of one step at a time"],
      "Use this when you want more than a simple answer. Use it when you want execution.",
      "Learn Agent Commands",
      "https://app.51ultron.com/dashboard/chat"
    )}
    ${welcomeSection(
      "&#9881;",
      "Build and deliver agent systems",
      "Create blueprints, deploy agents, and deliver work to clients",
      "If you want to build and deliver agent systems:",
      ["Go to the Agents tab", "Create a blueprint based on your client needs", "Use the Request for Proposal builder to gather requirements", "Finalize the spec and deploy the system"],
      "Once deployed, I can help spawn specialized subagents that run on demand. You can generate deliverables, share them through the client portal, and manage work from one place. This is how you turn Ultron into your operating layer for the businesses you serve.",
      "Go to Agents",
      "https://app.51ultron.com/dashboard/agents"
    )}
    <p style="color:#aaa;font-size:14px;text-align:center;margin:20px 0 0;line-height:1.6">You do not need to learn everything at once. Start with your profile and one template, and I will guide the rest from there.</p>
  </div>
</div>
</body></html>`;
}

async function sendWelcomeEmail(email: string, firstName: string) {
  const resend = new Resend(process.env.RESEND_API_KEY);
  await resend.emails.send({
    from: FROM_EMAIL,
    to: email,
    subject: `Welcome to Ultron${firstName ? `, ${firstName}` : ""}`,
    html: buildWelcomeHtml(firstName),
  });
}
