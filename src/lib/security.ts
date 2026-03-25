/**
 * Security utilities — shared across all API routes.
 */

/**
 * Constant-time string comparison to prevent timing attacks.
 * Returns true if `a` and `b` are equal.
 * Works in both Node.js and Edge runtimes.
 */
export function safeCompare(a: string | null | undefined, b: string | null | undefined): boolean {
  if (!a || !b) return false;
  if (a.length !== b.length) return false;
  try {
    // Node.js runtime
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const crypto = require("crypto");
    return crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  } catch {
    // Edge runtime fallback — constant-time XOR comparison
    const encoder = new TextEncoder();
    const bufA = encoder.encode(a);
    const bufB = encoder.encode(b);
    let diff = 0;
    for (let i = 0; i < bufA.length; i++) {
      diff |= bufA[i] ^ bufB[i];
    }
    return diff === 0;
  }
}

/**
 * Build CORS headers allowing both localhost (dev) and production.
 */
export function getCorsHeaders(): Record<string, string> {
  const allowedOrigins = [
    process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
    "http://localhost:3000",
    "http://localhost:3001",
  ];

  // In server context we don't have the request origin easily,
  // so we return a dynamic handler via getAllowedOrigin().
  // For static headers, allow the production domain.
  return {
    "Access-Control-Allow-Origin": allowedOrigins[0],
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, x-workspace-code, Authorization",
  };
}

/**
 * Return the correct Access-Control-Allow-Origin for the given request.
 * Checks the Origin header against the allowlist.
 */
export function corsHeadersForRequest(req: Request): Record<string, string> {
  const origin = req.headers.get("origin") || "";
  const allowed = [
    process.env.NEXT_PUBLIC_APP_URL || "https://app.51ultron.com",
    "http://localhost:3000",
    "http://localhost:3001",
  ];

  const matchedOrigin = allowed.includes(origin) ? origin : allowed[0];

  return {
    "Access-Control-Allow-Origin": matchedOrigin,
    "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, x-webhook-secret, x-workspace-code, Authorization",
    "Vary": "Origin",
  };
}

/**
 * Safe math expression evaluator — no eval/Function constructor.
 * Only supports: numbers, +, -, *, /, %, parentheses.
 */
export function safeCalculate(expression: string): string {
  try {
    const sanitized = expression.replace(/[^0-9+\-*/().%\s]/g, "");
    if (!sanitized.trim()) return "Empty expression";

    // Handle percentage: convert "X%" to "(X/100)"
    const withPercent = sanitized.replace(/(\d+(?:\.\d+)?)%/g, "($1/100)");

    // Parse and evaluate safely using a recursive descent parser
    const result = parseExpression(withPercent.replace(/\s+/g, ""));

    if (typeof result !== "number" || !isFinite(result)) {
      return `Invalid result: ${result}`;
    }

    const formatted = Number.isInteger(result)
      ? result.toLocaleString()
      : result.toLocaleString(undefined, { maximumFractionDigits: 4 });

    return `${expression} = ${formatted}`;
  } catch (err) {
    return `Calculation error: ${err instanceof Error ? err.message : String(err)}`;
  }
}

// ── Recursive descent math parser (no eval) ─────────────────────────────────

let pos: number;
let expr: string;

function parseExpression(input: string): number {
  pos = 0;
  expr = input;
  const result = parseAddSub();
  if (pos < expr.length) throw new Error(`Unexpected character: ${expr[pos]}`);
  return result;
}

function parseAddSub(): number {
  let left = parseMulDiv();
  while (pos < expr.length && (expr[pos] === "+" || expr[pos] === "-")) {
    const op = expr[pos++];
    const right = parseMulDiv();
    left = op === "+" ? left + right : left - right;
  }
  return left;
}

function parseMulDiv(): number {
  let left = parseUnary();
  while (pos < expr.length && (expr[pos] === "*" || expr[pos] === "/")) {
    const op = expr[pos++];
    const right = parseUnary();
    if (op === "/" && right === 0) throw new Error("Division by zero");
    left = op === "*" ? left * right : left / right;
  }
  return left;
}

function parseUnary(): number {
  if (expr[pos] === "-") {
    pos++;
    return -parsePrimary();
  }
  if (expr[pos] === "+") {
    pos++;
  }
  return parsePrimary();
}

function parsePrimary(): number {
  if (expr[pos] === "(") {
    pos++; // skip (
    const result = parseAddSub();
    if (expr[pos] !== ")") throw new Error("Missing closing parenthesis");
    pos++; // skip )
    return result;
  }

  // Parse number
  const start = pos;
  while (pos < expr.length && (expr[pos] >= "0" && expr[pos] <= "9" || expr[pos] === ".")) {
    pos++;
  }
  if (pos === start) throw new Error(`Expected number at position ${pos}`);
  return parseFloat(expr.slice(start, pos));
}

/**
 * Validate a URL for SSRF protection.
 * Only allows http/https, blocks private IPs and localhost.
 */
export function isUrlSafe(url: string): boolean {
  try {
    const parsed = new URL(url);
    // Only allow http(s)
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return false;
    // Block localhost and private IPs
    const hostname = parsed.hostname.toLowerCase();
    if (
      hostname === "localhost" ||
      hostname === "127.0.0.1" ||
      hostname === "0.0.0.0" ||
      hostname === "::1" ||
      hostname.startsWith("10.") ||
      hostname.startsWith("192.168.") ||
      hostname.startsWith("172.16.") ||
      hostname.startsWith("172.17.") ||
      hostname.startsWith("172.18.") ||
      hostname.startsWith("172.19.") ||
      hostname.startsWith("172.2") ||
      hostname.startsWith("172.30.") ||
      hostname.startsWith("172.31.") ||
      hostname.endsWith(".internal") ||
      hostname.endsWith(".local")
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
