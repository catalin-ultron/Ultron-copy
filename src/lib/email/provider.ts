/**
 * Email Provider Abstraction
 *
 * Gmail  = personal 1:1 emails (OAuth per user, no attachments yet)
 * Brevo  = campaigns + transactional with attachments (shared account, verified domains)
 *
 * The `sendEmail` function picks the right provider based on context:
 *   - If attachments are present → Brevo (Gmail MIME attachments not yet supported)
 *   - If `provider` is explicitly set → use that
 *   - Default → Gmail for personal, Brevo for campaigns
 */

export interface EmailAttachment {
  /** Base64-encoded file content */
  content: string;
  /** Filename with extension (e.g. "report.pdf") */
  name: string;
  /** MIME type (e.g. "application/pdf", "image/png") */
  contentType: string;
}

export interface SendEmailParams {
  to: string | string[];
  subject: string;
  /** HTML body */
  html: string;
  /** Plain text fallback (optional) */
  text?: string;
  from?: string;
  replyTo?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: EmailAttachment[];
  /** Force a specific provider */
  provider?: "gmail" | "brevo";
  /** Tags for tracking (Brevo only) */
  tags?: string[];
}

export interface SendEmailResult {
  ok: boolean;
  provider: "gmail" | "brevo";
  messageId?: string;
  error?: string;
}

// ─── Brevo Client ─────────────────────────────────────────────────────────────

const BREVO_API = "https://api.brevo.com/v3";

function getBrevoKey(): string | null {
  return process.env.BREVO_API_KEY || null;
}

export async function sendViaBrevo(params: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = getBrevoKey();
  if (!apiKey) return { ok: false, provider: "brevo", error: "BREVO_API_KEY not configured" };

  const toList = Array.isArray(params.to) ? params.to : [params.to];
  const ccList = params.cc ? (Array.isArray(params.cc) ? params.cc : [params.cc]) : undefined;
  const bccList = params.bcc ? (Array.isArray(params.bcc) ? params.bcc : [params.bcc]) : undefined;

  const body: Record<string, unknown> = {
    sender: params.from
      ? { email: params.from }
      : { email: "noreply@51ultron.com", name: "Ultron" },
    to: toList.map((email) => ({ email })),
    subject: params.subject,
    htmlContent: params.html,
  };

  if (params.text) body.textContent = params.text;
  if (params.replyTo) body.replyTo = { email: params.replyTo };
  if (ccList?.length) body.cc = ccList.map((email) => ({ email }));
  if (bccList?.length) body.bcc = bccList.map((email) => ({ email }));
  if (params.tags?.length) body.tags = params.tags;

  if (params.attachments?.length) {
    body.attachment = params.attachments.map((a) => ({
      content: a.content,
      name: a.name,
      contentType: a.contentType,
    }));
  }

  try {
    const res = await fetch(`${BREVO_API}/smtp/email`, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = (err as Record<string, string>).message || `Brevo returned ${res.status}`;
      return { ok: false, provider: "brevo", error: msg };
    }

    const data = await res.json();
    return {
      ok: true,
      provider: "brevo",
      messageId: data.messageId || data.messageIds?.[0],
    };
  } catch (err) {
    return {
      ok: false,
      provider: "brevo",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ─── Gmail Client (with attachment support) ──────────────────────────────────

/**
 * RFC 2047 encoded-word wrap for header values that contain non-ASCII.
 * Without this, an em-dash in a Subject line renders as "Ã¢Â€Â" because the
 * UTF-8 bytes get interpreted as Latin-1 by mail relays.
 */
function encodeHeaderValue(value: string): string {
  // eslint-disable-next-line no-control-regex
  if (/^[\x00-\x7F]*$/.test(value)) return value;
  const b64 = Buffer.from(value, "utf-8").toString("base64");
  return `=?UTF-8?B?${b64}?=`;
}

/**
 * Encode an address header. Accepts plain "user@host", "Name <user@host>", or
 * a comma-separated list of either. Only the display-name portion needs RFC
 * 2047 encoding; the address portion must stay raw ASCII.
 */
function encodeAddressList(value: string): string {
  return value
    .split(",")
    .map((raw) => {
      const trimmed = raw.trim();
      if (!trimmed) return "";
      const match = trimmed.match(/^(.*?)\s*<([^>]+)>$/);
      if (match) {
        const name = match[1].trim().replace(/^"|"$/g, "");
        const addr = match[2].trim();
        return name ? `${encodeHeaderValue(name)} <${addr}>` : `<${addr}>`;
      }
      return trimmed; // bare address
    })
    .filter(Boolean)
    .join(", ");
}

function buildMimeMessage(params: SendEmailParams): string {
  const toRaw = Array.isArray(params.to) ? params.to.join(", ") : params.to;
  const to = encodeAddressList(toRaw);
  const subject = encodeHeaderValue(params.subject);
  const hasAttachments = params.attachments && params.attachments.length > 0;

  // Body is UTF-8 — base64-encode so 8-bit content survives every SMTP hop.
  // Break every 76 chars per RFC 5322 recommended line length.
  const bodyB64 = Buffer.from(params.html, "utf-8")
    .toString("base64")
    .replace(/(.{76})/g, "$1\r\n");

  if (!hasAttachments) {
    // Simple message — no MIME boundary needed
    const headers = [
      `To: ${to}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      "Content-Type: text/html; charset=utf-8",
      "Content-Transfer-Encoding: base64",
    ];
    if (params.from) headers.splice(1, 0, `From: ${encodeAddressList(params.from)}`);
    if (params.cc) {
      const cc = Array.isArray(params.cc) ? params.cc.join(", ") : params.cc;
      headers.push(`Cc: ${encodeAddressList(cc)}`);
    }
    if (params.bcc) {
      const bcc = Array.isArray(params.bcc) ? params.bcc.join(", ") : params.bcc;
      headers.push(`Bcc: ${encodeAddressList(bcc)}`);
    }
    return headers.join("\r\n") + "\r\n\r\n" + bodyB64;
  }

  // Multipart/mixed with attachments
  const boundary = `----=_Part_${Date.now()}_${Math.random().toString(36).slice(2)}`;
  const headers = [
    `To: ${to}`,
    `Subject: ${subject}`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
  ];
  if (params.from) headers.splice(1, 0, `From: ${encodeAddressList(params.from)}`);
  if (params.cc) {
    const cc = Array.isArray(params.cc) ? params.cc.join(", ") : params.cc;
    headers.push(`Cc: ${encodeAddressList(cc)}`);
  }
  if (params.bcc) {
    const bcc = Array.isArray(params.bcc) ? params.bcc.join(", ") : params.bcc;
    headers.push(`Bcc: ${encodeAddressList(bcc)}`);
  }

  const parts: string[] = [];

  // HTML body part (base64 so non-ASCII is safe on any relay)
  parts.push(
    `--${boundary}\r\n` +
    "Content-Type: text/html; charset=utf-8\r\n" +
    "Content-Transfer-Encoding: base64\r\n\r\n" +
    bodyB64
  );

  // Attachment parts
  for (const att of params.attachments!) {
    parts.push(
      `--${boundary}\r\n` +
      `Content-Type: ${att.contentType}; name="${att.name}"\r\n` +
      "Content-Transfer-Encoding: base64\r\n" +
      `Content-Disposition: attachment; filename="${att.name}"\r\n\r\n` +
      att.content
    );
  }

  parts.push(`--${boundary}--`);

  return headers.join("\r\n") + "\r\n\r\n" + parts.join("\r\n");
}

export async function sendViaGmail(
  token: string,
  params: SendEmailParams
): Promise<SendEmailResult> {
  try {
    const rawEmail = buildMimeMessage(params);
    const encoded = Buffer.from(rawEmail).toString("base64url");

    const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: encoded }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return {
        ok: false,
        provider: "gmail",
        error: (err as Record<string, Record<string, string>>).error?.message || `Gmail returned ${res.status}`,
      };
    }

    const data = await res.json();
    return { ok: true, provider: "gmail", messageId: data.id };
  } catch (err) {
    return {
      ok: false,
      provider: "gmail",
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

// ─── Domain Management (Brevo) ──────────────────────────────────────────────

export interface BrevoDomain {
  id: number;
  domain_name: string;
  authenticated: boolean;
  dns_records?: Array<{
    type: string;
    host_name: string;
    value: string;
    status: boolean;
  }>;
}

export async function listBrevoDomains(): Promise<BrevoDomain[]> {
  const apiKey = getBrevoKey();
  if (!apiKey) return [];

  try {
    const res = await fetch(`${BREVO_API}/senders/domains`, {
      headers: { "api-key": apiKey, Accept: "application/json" },
    });
    if (!res.ok) return [];
    const data = await res.json();
    return data.domains || [];
  } catch {
    return [];
  }
}

export async function createBrevoDomain(domain: string): Promise<{
  ok: boolean;
  domain?: BrevoDomain;
  dns_records?: Array<{ type: string; host_name: string; value: string }>;
  error?: string;
}> {
  const apiKey = getBrevoKey();
  if (!apiKey) return { ok: false, error: "BREVO_API_KEY not configured" };

  try {
    const res = await fetch(`${BREVO_API}/senders/domains`, {
      method: "POST",
      headers: {
        "api-key": apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ name: domain }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = (err as Record<string, string>).message || `Brevo returned ${res.status}`;
      if (!/already exists/i.test(msg)) {
        return { ok: false, error: msg };
      }
    }

    // POST response does not include dns_records. Fetch the domain via GET
    // to retrieve the DKIM/DMARC/brevo-code records that Brevo generated.
    const getRes = await fetch(`${BREVO_API}/senders/domains/${encodeURIComponent(domain)}`, {
      headers: { "api-key": apiKey, Accept: "application/json" },
    });
    if (!getRes.ok) {
      return { ok: true, dns_records: [] };
    }
    const data = (await getRes.json()) as BrevoDomain;
    const rawRecords = Array.isArray(data.dns_records)
      ? data.dns_records
      : data.dns_records
        ? Object.values(data.dns_records as Record<string, { type: string; host_name: string; value: string; status: boolean }>)
        : [];
    const records = (rawRecords as Array<{ type?: string; host_name?: string; value?: string } | null>)
      .filter((r): r is { type: string; host_name: string; value: string } =>
        !!r && typeof r.type === "string" && typeof r.host_name === "string" && typeof r.value === "string"
      );
    return { ok: true, domain: data, dns_records: records };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export async function verifyBrevoDomain(domainName: string): Promise<{
  ok: boolean;
  authenticated?: boolean;
  error?: string;
}> {
  const apiKey = getBrevoKey();
  if (!apiKey) return { ok: false, error: "BREVO_API_KEY not configured" };

  try {
    const res = await fetch(
      `${BREVO_API}/senders/domains/${encodeURIComponent(domainName)}/authenticate`,
      {
        method: "PUT",
        headers: { "api-key": apiKey, Accept: "application/json" },
      }
    );

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      return { ok: false, error: (err as Record<string, string>).message || `Verification failed: ${res.status}` };
    }

    const data = await res.json().catch(() => ({}));
    return { ok: true, authenticated: (data as { authenticated?: boolean }).authenticated ?? true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// ─── Cloudflare DNS Automation ──────────────────────────────────────────────

interface CloudflareDnsRecord {
  type: string;
  name: string;
  content: string;
  ttl?: number;
  proxied?: boolean;
}

export async function addCloudflareDnsRecords(
  zoneId: string,
  records: CloudflareDnsRecord[]
): Promise<{ ok: boolean; created: number; errors: string[] }> {
  const token = process.env.CLOUDFLARE_DNS_TOKEN;
  if (!token) return { ok: false, created: 0, errors: ["CLOUDFLARE_DNS_TOKEN not configured"] };

  const errors: string[] = [];
  let created = 0;

  for (const record of records) {
    try {
      const res = await fetch(
        `https://api.cloudflare.com/client/v4/zones/${zoneId}/dns_records`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            type: record.type,
            name: record.name,
            content: record.content,
            ttl: record.ttl || 3600,
            proxied: false, // DNS records for email must NOT be proxied
          }),
        }
      );

      const data = await res.json();
      if (data.success) {
        created++;
      } else {
        const errMsg = data.errors?.[0]?.message || `Failed to create ${record.type} record for ${record.name}`;
        errors.push(errMsg);
      }
    } catch (err) {
      errors.push(`${record.type} ${record.name}: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return { ok: errors.length === 0, created, errors };
}

/** Look up a Cloudflare zone ID by domain name */
export async function findCloudflareZone(domain: string): Promise<string | null> {
  const token = process.env.CLOUDFLARE_DNS_TOKEN;
  if (!token) return null;

  try {
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/zones?name=${encodeURIComponent(domain)}&status=active`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
        },
      }
    );

    const data = await res.json();
    if (data.success && data.result?.length > 0) {
      return data.result[0].id;
    }
    return null;
  } catch {
    return null;
  }
}
export interface BrevoSender {
  id: number;
  email: string;
  name: string;
  active: boolean;
}

export async function listBrevoSenders(): Promise<BrevoSender[]> {
  const apiKey = getBrevoKey();
  if (!apiKey) {
    console.error("Brevo API key is missing");
    throw new Error("Brevo API key is missing");
  }

  try {
    const response = await fetch(`${BREVO_API}/senders`, {
      method: 'GET',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json'
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Failed to list Brevo senders: ${errorText}`);
      throw new Error(errorText);
    }

    const data = await response.json();
    return data.senders || [];
  } catch (error) {
    console.error(`Error listing Brevo senders: ${error}`);
    throw error;
  }
}

export async function createBrevoSender(email: string, name: string): Promise<{ok: boolean; sender?: BrevoSender; error?: string}> {
  const apiKey = getBrevoKey();
  if (!apiKey) {
    console.error("Brevo API key is missing");
    return { ok: false, error: "Brevo API key is missing" };
  }

  try {
    const response = await fetch(`${BREVO_API}/senders`, {
      method: 'POST',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json'
      },
      body: JSON.stringify({ email, name })
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Failed to create Brevo sender: ${errorText}`);
      return { ok: false, error: errorText };
    }

    const sender = await response.json();
    return { ok: true, sender };
  } catch (error) {
    console.error(`Error creating Brevo sender: ${error}`);
    return { ok: false, error: String(error) };
  }
}

export async function deleteBrevoSender(senderBrevoId: number): Promise<{ok: boolean; error?: string}> {
  const apiKey = getBrevoKey();
  if (!apiKey) {
    console.error("Brevo API key is missing");
    return { ok: false, error: "Brevo API key is missing" };
  }

  try {
    const response = await fetch(`${BREVO_API}/senders/${senderBrevoId}`, {
      method: 'DELETE',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json'
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Failed to delete Brevo sender: ${errorText}`);
      return { ok: false, error: errorText };
    }

    return { ok: true };
  } catch (error) {
    console.error(`Error deleting Brevo sender: ${error}`);
    return { ok: false, error: String(error) };
  }
}

export async function resendBrevoSenderVerification(senderBrevoId: number): Promise<{ok: boolean; error?: string}> {
  const apiKey = getBrevoKey();
  if (!apiKey) {
    console.error("Brevo API key is missing");
    return { ok: false, error: "Brevo API key is missing" };
  }

  try {
    const response = await fetch(`${BREVO_API}/senders/${senderBrevoId}`, {
      method: 'PUT',
      headers: {
        'api-key': apiKey,
        'content-type': 'application/json'
      }
    });

    if (!response.ok) {
      const errorText = await response.text();
      console.error(`Failed to resend verification for Brevo sender: ${errorText}`);
      return { ok: false, error: errorText };
    }

    return { ok: true };
  } catch (error) {
    console.error(`Error resending verification for Brevo sender: ${error}`);
    return { ok: false, error: String(error) };
  }
}
