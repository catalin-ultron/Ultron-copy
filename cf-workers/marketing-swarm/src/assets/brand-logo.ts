/**
 * Brand logo fetcher.
 *
 * Primary: Clearbit Logo API (https://logo.clearbit.com/<domain>) — free, no auth.
 * Secondary: try Google's favicon service at 256px as fallback.
 *
 * Accepts either a domain (canva.com) or company name (Canva); if no domain is given,
 * we best-effort guess `<name>.com`.
 */

export interface BrandLogoResult {
  bytes: ArrayBuffer;
  contentType: string;
  width?: number;
  height?: number;
  resolvedDomain: string;
}

function guessDomain(input: string): string {
  const trimmed = input.trim().toLowerCase();
  if (/^[a-z0-9-]+\.[a-z.]+$/i.test(trimmed)) return trimmed;
  // Strip anything non-alphanumeric and append .com
  const cleaned = trimmed.replace(/[^a-z0-9]/g, "");
  return `${cleaned}.com`;
}

export async function fetchBrandLogo(brandInput: string): Promise<BrandLogoResult> {
  const domain = guessDomain(brandInput);
  const clearbit = `https://logo.clearbit.com/${domain}?size=256`;

  const resp = await fetch(clearbit, {
    headers: { "User-Agent": "Mozilla/5.0 (ultron-swarm)" },
  });
  if (resp.ok) {
    const bytes = await resp.arrayBuffer();
    const ct = resp.headers.get("content-type") || "image/png";
    return { bytes, contentType: ct, resolvedDomain: domain };
  }

  // Fallback to Google favicon
  const google = `https://www.google.com/s2/favicons?domain=${domain}&sz=256`;
  const fallback = await fetch(google);
  if (!fallback.ok) {
    throw new Error(`brand logo not found for ${brandInput} (tried clearbit + google)`);
  }
  const bytes = await fallback.arrayBuffer();
  const ct = fallback.headers.get("content-type") || "image/png";
  return { bytes, contentType: ct, resolvedDomain: domain };
}
