import type { Env, CarouselAsset } from "../types.js";

/**
 * Store a binary blob in R2 under assets/<userIdOrAnon>/<assetId>.<ext> and
 * return the CarouselAsset record (with a public URL pointing at the worker's
 * signed-URL passthrough endpoint — we expose R2 content via /assets/get).
 */
export async function storeAsset(
  env: Env,
  args: {
    userId?: string;
    bytes: ArrayBuffer;
    contentType: string;
    description: string;
    kind: CarouselAsset["kind"];
    usage_hint?: string;
    width?: number;
    height?: number;
  },
): Promise<CarouselAsset> {
  const userId = args.userId || "anon";
  const assetId = crypto.randomUUID();
  const ext = extFromContentType(args.contentType);
  const key = `assets/${userId}/${assetId}.${ext}`;

  await env.CONTENT_FACTORY.put(key, args.bytes, {
    httpMetadata: { contentType: args.contentType },
    customMetadata: {
      description: args.description.slice(0, 500),
      kind: args.kind,
      usage_hint: (args.usage_hint ?? "").slice(0, 200),
      width: args.width ? String(args.width) : "",
      height: args.height ? String(args.height) : "",
    },
  });

  // Public URL: served through our own /assets/get/:key proxy so we don't need
  // the R2 bucket to be public and we avoid signed-URL expiry issues.
  const url = `/assets/get/${key}`;

  return {
    id: assetId,
    description: args.description,
    kind: args.kind,
    url,
    r2_key: key,
    width: args.width,
    height: args.height,
    usage_hint: args.usage_hint,
  };
}

/** Download a public URL into an ArrayBuffer. */
export async function downloadUrl(url: string): Promise<{ bytes: ArrayBuffer; contentType: string }> {
  const resp = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (ultron-swarm)" } });
  if (!resp.ok) throw new Error(`download ${url} -> ${resp.status}`);
  const contentType = resp.headers.get("content-type") || "application/octet-stream";
  const bytes = await resp.arrayBuffer();
  return { bytes, contentType };
}

function extFromContentType(ct: string): string {
  const lower = ct.toLowerCase();
  if (lower.includes("png")) return "png";
  if (lower.includes("jpeg") || lower.includes("jpg")) return "jpg";
  if (lower.includes("gif")) return "gif";
  if (lower.includes("webp")) return "webp";
  if (lower.includes("svg")) return "svg";
  return "bin";
}

/** Resolve an R2 object key to the worker's serving URL. */
export function resolveAssetUrl(origin: string, r2Key: string): string {
  return `${origin.replace(/\/+$/, "")}/assets/get/${r2Key}`;
}
