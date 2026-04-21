/**
 * POST /api/cron/sequences
 *
 * Sequence execution engine — runs on a cron schedule (e.g. every 5 minutes).
 * Processes active enrollments that are due to send.
 *
 * Flow per enrollment:
 *   1. Check next_send_at <= now
 *   2. Get the current step from the sequence
 *   3. If step is "email" → resolve merge fields, fetch attachments, send via provider
 *   4. If step is "wait" → just advance and set next_send_at
 *   5. Advance current_step, set next next_send_at
 *   6. If no more steps → mark enrollment as "completed"
 *
 * Auth: CRON_SECRET header (Vercel cron or external scheduler)
 */

import { createClient } from "@supabase/supabase-js";
import { sendViaBrevo, sendViaGmail } from "@/lib/email/provider";
import { refreshGoogleToken } from "@/lib/google";
import type { EmailStepAttachment } from "@/lib/supabase";

export const runtime = "nodejs";
export const maxDuration = 300;
export const dynamic = "force-dynamic";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

function getDb() {
  return createClient(supabaseUrl, supabaseServiceKey);
}

interface SequenceStep {
  order: number;
  type: "email" | "wait" | "condition";
  subject: string;
  body: string;
  delay_days: number;
  send_via?: "gmail" | "brevo";
  attachments?: EmailStepAttachment[];
}

/** Replace merge fields: {{first_name}}, {{name}}, {{company}}, {{email}}, {{title}} */
function mergeLead(template: string, lead: Record<string, unknown>): string {
  const name = (lead.name as string) || "";
  const firstName = name.split(" ")[0] || name;
  return template
    .replace(/\{\{first_name\}\}/gi, firstName)
    .replace(/\{\{name\}\}/gi, name)
    .replace(/\{\{company\}\}/gi, (lead.company as string) || "")
    .replace(/\{\{email\}\}/gi, (lead.email as string) || "")
    .replace(/\{\{title\}\}/gi, (lead.title as string) || "")
    .replace(/\{\{industry\}\}/gi, (lead.industry as string) || "");
}

/** Download file from Supabase Storage and return base64 */
async function fetchAttachment(
  db: ReturnType<typeof getDb>,
  storagePath: string
): Promise<{ content: string; error?: string }> {
  const { data, error } = await db.storage
    .from("canvas-exports")
    .download(storagePath);

  if (error || !data) {
    return { content: "", error: error?.message || "File not found" };
  }

  const buffer = Buffer.from(await data.arrayBuffer());
  return { content: buffer.toString("base64") };
}

export async function POST(req: Request) {
  // Auth: accept CRON_SECRET or webhook secret
  const authHeader = req.headers.get("authorization")?.replace("Bearer ", "") || "";
  const cronSecret = process.env.CRON_SECRET || process.env.WEBHOOK_SECRET || "";

  if (!authHeader || authHeader !== cronSecret) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const db = getDb();
  const now = new Date().toISOString();
  let processed = 0;
  let sent = 0;
  let errors = 0;

  try {
    // Fetch enrollments that are due
    const { data: enrollments, error: fetchErr } = await db
      .from("crm_sequence_enrollments")
      .select("*")
      .eq("status", "active")
      .lte("next_send_at", now)
      .limit(50); // Process max 50 per run

    if (fetchErr) {
      return Response.json({ error: fetchErr.message }, { status: 500 });
    }

    if (!enrollments || enrollments.length === 0) {
      return Response.json({ ok: true, processed: 0, sent: 0, message: "No enrollments due" });
    }

    // Group by sequence_id to batch-fetch sequences
    const sequenceIds = Array.from(new Set(enrollments.map((e) => e.sequence_id)));
    const { data: sequences } = await db
      .from("crm_sequences")
      .select("id, steps, status, sender_id, sender_ids, exit_on_reply")
      .in("id", sequenceIds);

    const seqMap = new Map((sequences || []).map((s) => [s.id, s]));

    // Resolve sender emails for every sender referenced (primary + rotation pool)
    const senderIds = Array.from(new Set(
      (sequences || []).flatMap((s) => [
        s.sender_id,
        ...((s.sender_ids as string[] | null) || []),
      ]).filter(Boolean)
    )) as string[];
    const senderEmailMap = new Map<string, string>();
    if (senderIds.length) {
      const { data: senderRows } = await db
        .from("brevo_senders")
        .select("id, sender_email")
        .in("id", senderIds);
      (senderRows || []).forEach((r) => senderEmailMap.set(r.id, r.sender_email));
    }

    // Deterministic sender rotation: hash the lead id to pick from the rotation pool.
    // When sender_ids is empty, falls back to the primary sender_id.
    const pickSenderId = (seq: { sender_id: string | null; sender_ids: string[] | null }, leadId: string): string | null => {
      const pool = (seq.sender_ids || []).filter(Boolean);
      if (pool.length === 0) return seq.sender_id || null;
      let hash = 0;
      for (let i = 0; i < leadId.length; i++) hash = ((hash << 5) - hash + leadId.charCodeAt(i)) | 0;
      return pool[Math.abs(hash) % pool.length];
    };

    // Fetch all lead data
    const leadIds = Array.from(new Set(enrollments.map((e) => e.lead_id)));
    const { data: leads } = await db
      .from("leads")
      .select("id, name, email, company, title, industry")
      .in("id", leadIds);

    const leadMap = new Map((leads || []).map((l) => [l.id, l]));

    const failEnrollment = async (enrollmentId: string, reason: string) => {
      console.error(`[Sequence Cron] Enrollment ${enrollmentId} failed: ${reason}`);
      errors++;
      await db.from("crm_sequence_enrollments")
        .update({ status: "failed", last_error: reason, updated_at: now })
        .eq("id", enrollmentId);
    };

    for (const enrollment of enrollments) {
      processed++;
      const seq = seqMap.get(enrollment.sequence_id);
      const lead = leadMap.get(enrollment.lead_id);

      if (!seq) {
        await failEnrollment(enrollment.id, "sequence_not_found");
        continue;
      }
      if (!lead) {
        await failEnrollment(enrollment.id, "lead_not_found");
        continue;
      }
      if (seq.status !== "active") {
        // Sequence was paused/completed/drafted — pause the enrollment instead of silently completing.
        // When the sequence resumes, a manual re-enroll or UI action can re-activate it.
        console.warn(`[Sequence Cron] Enrollment ${enrollment.id} paused: sequence status=${seq.status}`);
        await db.from("crm_sequence_enrollments")
          .update({ status: "paused", last_error: `sequence_status_${seq.status}`, updated_at: now })
          .eq("id", enrollment.id);
        continue;
      }

      // Branch-on-engagement: if lead replied and sequence exits on reply, stop.
      if (enrollment.replied_at && seq.exit_on_reply !== false) {
        await db.from("crm_sequence_enrollments")
          .update({ status: "completed", last_error: null, updated_at: now })
          .eq("id", enrollment.id);
        continue;
      }

      const steps = (seq.steps as SequenceStep[]) || [];
      const currentStep = enrollment.current_step as number;

      if (currentStep >= steps.length) {
        // All steps done
        await db.from("crm_sequence_enrollments")
          .update({ status: "completed", last_error: null, updated_at: now })
          .eq("id", enrollment.id);
        continue;
      }

      const step = steps[currentStep];

      if (step.type === "email") {
        const leadEmail = lead.email as string;
        if (!leadEmail) {
          await failEnrollment(enrollment.id, "lead_missing_email");
          continue;
        }

        const subject = mergeLead(step.subject, lead);
        const html = mergeLead(step.body, lead);
        const provider = step.send_via || "brevo";

        // Resolve attachments from Supabase Storage
        let resolvedAttachments: Array<{ content: string; name: string; contentType: string }> | undefined;
        if (step.attachments?.length) {
          resolvedAttachments = [];
          for (const att of step.attachments) {
            const { content, error: attErr } = await fetchAttachment(db, att.storage_path);
            if (!attErr && content) {
              resolvedAttachments.push({
                content,
                name: att.name,
                contentType: att.content_type,
              });
            }
          }
        }

        // Send via chosen provider
        let sendOk = false;
        let sendError = "";
        let messageId: string | undefined;

        if (provider === "gmail") {
          const token = await refreshGoogleToken(enrollment.user_id);
          if (!token) {
            await failEnrollment(enrollment.id, "gmail_auth_expired");
            continue;
          }
          const result = await sendViaGmail(token, {
            to: leadEmail,
            subject,
            html,
            attachments: resolvedAttachments,
          });
          sendOk = result.ok;
          messageId = result.messageId;
          if (!sendOk) sendError = `gmail_send_failed:${result.error || "unknown"}`;
        } else {
          // Brevo: sender MUST be configured. No fallback — fail loudly.
          const chosenSenderId = pickSenderId(seq, enrollment.lead_id);
          if (!chosenSenderId) {
            await failEnrollment(enrollment.id, "missing_sender");
            continue;
          }
          const fromEmail = senderEmailMap.get(chosenSenderId);
          if (!fromEmail) {
            await failEnrollment(enrollment.id, "sender_not_found");
            continue;
          }
          const result = await sendViaBrevo({
            to: leadEmail,
            subject,
            html,
            attachments: resolvedAttachments,
            tags: ["sequence", seq.id],
            from: fromEmail,
          });
          sendOk = result.ok;
          messageId = result.messageId;
          if (!sendOk) sendError = `brevo_send_failed:${result.error || "unknown"}`;
        }

        if (!sendOk) {
          await failEnrollment(enrollment.id, sendError || "send_failed");
          continue;
        }

        sent++;

        // Log in email_sends (ignore errors — best effort)
        const loggedSenderId = provider === "brevo" ? pickSenderId(seq, enrollment.lead_id) : null;
        const fromEmail = loggedSenderId ? senderEmailMap.get(loggedSenderId) : undefined;
        const { error: insertErr } = await db.from("email_sends").insert({
          user_id: enrollment.user_id,
          provider,
          to_address: leadEmail,
          subject,
          message_id: messageId,
          status: "sent",
          lead_id: enrollment.lead_id,
          tags: ["sequence"],
          ...(fromEmail ? { sender_email: fromEmail } : {}),
        });
        if (insertErr) console.warn("[Sequence Cron] email_sends insert failed:", insertErr.message);

        // Update lead outreach history (best effort)
        const { error: updateErr } = await db.from("leads").update({
          status: "contacted",
          updated_at: now,
        }).eq("id", enrollment.lead_id);
        if (updateErr) console.warn("[Sequence Cron] lead update failed:", updateErr.message);
      }

      // Advance to next step (only reached on success or for wait steps)
      const nextStep = currentStep + 1;
      const isComplete = nextStep >= steps.length;

      if (isComplete) {
        await db.from("crm_sequence_enrollments")
          .update({ current_step: nextStep, status: "completed", last_error: null, updated_at: now })
          .eq("id", enrollment.id);
      } else {
        // Calculate next send time based on next step's delay
        const nextStepData = steps[nextStep];
        const delayMs = (nextStepData?.delay_days || 0) * 24 * 60 * 60 * 1000;
        const nextSendAt = new Date(Date.now() + delayMs).toISOString();

        await db.from("crm_sequence_enrollments")
          .update({
            current_step: nextStep,
            next_send_at: nextSendAt,
            last_error: null,
            updated_at: now,
          })
          .eq("id", enrollment.id);
      }
    }

    return Response.json({
      ok: true,
      processed,
      sent,
      errors,
      message: `Processed ${processed} enrollments, sent ${sent} emails, ${errors} errors`,
    });
  } catch (err) {
    console.error("[Sequence Cron] Error:", err);
    return Response.json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      processed,
      sent,
      errors,
    }, { status: 500 });
  }
}
