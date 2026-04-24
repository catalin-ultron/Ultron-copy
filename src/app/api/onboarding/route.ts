import { createClient, SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { User } from "@supabase/supabase-js";
import { Resend } from "resend";
import { identifyUser } from "@/lib/customerio";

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
      // Best-effort PostHog signup_completed — server-truth, fires once per user
      void (async () => {
        try {
          const { trackFirstTimeServer } = await import("@/lib/analytics/server");
          const { Events } = await import("@/lib/analytics/events");
          await trackFirstTimeServer(db, user.id, "has_completed_signup", Events.SIGNUP_COMPLETED, {
            method: "email",
            email: user.email || undefined,
          });
        } catch (e) {
          console.error("[analytics] signup_completed (onboarding insert branch):", e);
        }
      })();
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

    // Best-effort PostHog signup_completed — fires once per user on the first
    // onboarding POST (covers the DB-trigger path where profile already exists).
    void (async () => {
      try {
        const { trackFirstTimeServer } = await import("@/lib/analytics/server");
        const { Events } = await import("@/lib/analytics/events");
        await trackFirstTimeServer(db, user.id, "has_completed_signup", Events.SIGNUP_COMPLETED, {
          method: "email",
          email: user.email || undefined,
        });
      } catch (e) {
        console.error("[analytics] signup_completed (onboarding update branch):", e);
      }
    })();

    // Send welcome email (non-blocking)
    if (process.env.RESEND_API_KEY && user.email) {
      const firstName = user.user_metadata?.full_name?.split(" ")[0] || "";
      sendWelcomeEmail(user.email, firstName).catch((err) =>
        console.error("[Onboarding POST] Welcome email failed:", err)
      );
    }

    // Sync user to Customer.io for marketing (non-blocking)
    if (process.env.CUSTOMERIO_SITE_ID && user.email) {
      identifyUser({
        id: user.id,
        email: user.email,
        created_at: Math.floor(new Date(user.created_at).getTime() / 1000),
        full_name: user.user_metadata?.full_name || undefined,
        plan: "free",
      }).catch((err) =>
        console.error("[Onboarding POST] Customer.io sync failed:", err)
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

function buildWelcomeHtml(firstName: string) {
  const name = firstName || "there";
  const BASE = "https://app.51ultron.com";

  const section = (title: string, subtitle: string, body: string) => `
    <tr><td style="padding:0 0 16px">
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#111;border:1px solid rgba(255,255,255,0.06);border-radius:12px">
        <tr><td style="padding:24px 24px 20px">
          <p style="color:#fff;font-size:15px;font-weight:600;margin:0 0 4px">${title}</p>
          <p style="color:rgba(255,255,255,0.45);font-size:13px;margin:0 0 14px">${subtitle}</p>
          ${body}
        </td></tr>
      </table>
    </td></tr>`;

  const bullet = (text: string) =>
    `<tr><td style="padding:0 0 6px"><table cellpadding="0" cellspacing="0" border="0"><tr><td style="vertical-align:top;padding-right:8px;padding-top:7px"><div style="width:4px;height:4px;border-radius:2px;background:rgba(255,255,255,0.4)"></div></td><td style="color:#fff;font-size:14px;line-height:1.5">${text}</td></tr></table></td></tr>`;

  return `<!DOCTYPE html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="background:#000;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background:#000;padding:32px 16px">
<tr><td align="center">
<table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;background:#0a0a0a;border:1px solid rgba(255,255,255,0.06);border-radius:16px;overflow:hidden">

  <!-- Logo -->
  <tr><td style="padding:40px 32px 0">
    <img src="${BASE}/logo.png" alt="Ultron" width="48" height="48" style="border-radius:12px;display:block" />
  </td></tr>

  <!-- Header -->
  <tr><td style="padding:24px 32px 0">
    <h1 style="color:#fff;font-size:28px;font-weight:600;margin:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif">Welcome, ${name}</h1>
  </td></tr>

  <!-- Intro -->
  <tr><td style="padding:16px 32px 0">
    <p style="color:rgba(255,255,255,0.6);font-size:15px;line-height:1.7;margin:0 0 12px">I will point you to a couple of fast tracks to get me set up for your business regardless of your stage.</p>
    <p style="color:rgba(255,255,255,0.6);font-size:15px;line-height:1.7;margin:0 0 12px">Start by completing your profile. The more context I have about your company, market, and goals, the better I can tailor strategy, content, outreach, and research to your exact needs.</p>
    <p style="color:rgba(255,255,255,0.6);font-size:15px;line-height:1.7;margin:0">You can also switch my personality and operating mode depending on what you are working on.</p>
  </td></tr>

  <!-- Divider -->
  <tr><td style="padding:28px 32px 0"><div style="border-top:1px solid rgba(255,255,255,0.06)"></div></td></tr>

  <!-- Sections -->
  <tr><td style="padding:28px 32px 0">
    <table width="100%" cellpadding="0" cellspacing="0" border="0">

    ${section(
      "Complete your profile",
      "Set me up with the right business context",
      `<p style="color:rgba(255,255,255,0.6);font-size:14px;margin:0 0 12px">Your profile helps me understand:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px">
        ${bullet("Who you sell to")}
        ${bullet("What industry you operate in")}
        ${bullet("How you want me to sound")}
        ${bullet("What kind of outcomes you want me to optimize for")}
      </table>
      <p style="color:rgba(255,255,255,0.45);font-size:13px;line-height:1.6;margin:0">The better your profile, the better my outputs. Complete your profile before doing anything else.</p>`
    )}

    ${section(
      "Use templates for instant value",
      "Start with a template and I will do the heavy lifting",
      `<p style="color:rgba(255,255,255,0.6);font-size:14px;margin:0 0 12px">Inside the chat box, you will find a library of pre-built templates across:</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px">
        ${bullet("Marketing")}
        ${bullet("Sales")}
        ${bullet("Content")}
        ${bullet("Finance")}
        ${bullet("Fundraising")}
      </table>
      <p style="color:rgba(255,255,255,0.45);font-size:13px;line-height:1.6;margin:0">Choose one, and I will generate structured outputs, dashboards, and insights to help you quickly see what is missing, what can be improved, and what to do next.</p>`
    )}

    ${section(
      "Activate specialized agents",
      "Use agents when you want me to execute deeper work in parallel",
      `<p style="color:rgba(255,255,255,0.6);font-size:14px;margin:0 0 12px">If you want me to route work to specialized agents, use the / slash command in chat.</p>
      <table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px">
        ${bullet("I will dispatch the right tasks across research, prospecting, outreach, strategy, and content")}
        ${bullet("Work runs in parallel instead of one step at a time")}
      </table>
      <p style="color:rgba(255,255,255,0.45);font-size:13px;line-height:1.6;margin:0">Use this when you want more than a simple answer. Use it when you want execution.</p>`
    )}

    ${section(
      "Manage your content and social media",
      "Plan, schedule, and publish across all your channels",
      `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px">
        ${bullet("Connect your social accounts (X, LinkedIn, Instagram, Facebook, TikTok, YouTube)")}
        ${bullet("Create and schedule posts with a visual calendar")}
        ${bullet("Preview how your content will look on each platform")}
        ${bullet("Track performance with built-in analytics")}
      </table>
      <p style="color:rgba(255,255,255,0.45);font-size:13px;line-height:1.6;margin:0">You can also ask me to draft posts, repurpose content across platforms, or build a content calendar for you.</p>`
    )}

    ${section(
      "Track your leads and deals",
      "A lightweight CRM built into your workspace",
      `<table width="100%" cellpadding="0" cellspacing="0" border="0" style="margin-bottom:14px">
        ${bullet("Add and organize leads with status tracking")}
        ${bullet("Create deals and move them through your pipeline")}
        ${bullet("Log activities, tasks, and follow-ups")}
        ${bullet("Connect HubSpot, Apollo, or Apify for enrichment")}
      </table>
      <p style="color:rgba(255,255,255,0.45);font-size:13px;line-height:1.6;margin:0">You can also ask me to find leads, enrich contacts, create outreach sequences, or update your pipeline directly from chat.</p>`
    )}

    </table>
  </td></tr>

  <!-- Footer text -->
  <tr><td style="padding:8px 32px 0">
    <p style="color:rgba(255,255,255,0.45);font-size:14px;text-align:center;line-height:1.6;margin:0">You do not need to learn everything at once. Start with your profile and one template, and I will guide the rest from there.</p>
  </td></tr>

  <!-- CTA Button -->
  <tr><td style="padding:28px 32px 40px" align="center">
    <a href="${BASE}/dashboard/chat" style="display:inline-block;padding:12px 32px;background:#fff;color:#0a0a0a;border-radius:999px;font-size:15px;font-weight:600;text-decoration:none">Get Started</a>
  </td></tr>

</table>
</td></tr>
</table>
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
