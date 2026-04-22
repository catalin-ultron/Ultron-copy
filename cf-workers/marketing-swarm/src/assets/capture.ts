/**
 * Screenshot capture helper.
 *
 * Primary path: POSTs to the remotion-studio's /screenshot endpoint, which
 * runs Puppeteer/Chromium on Cloud Run. Studio returns the PNG inline.
 *
 * Fallback: Microlink public API (no auth, low volume).
 *
 * Browserbase keys are saved in env for a future WebSocket-CDP implementation.
 */

export interface ScreenshotResult {
  bytes: ArrayBuffer;
  contentType: "image/png" | "image/jpeg";
  width: number;
  height: number;
}

export async function captureScreenshot(args: {
  studioEndpoint: string;
  studioAuth?: string;
  url: string;
  viewport?: { width: number; height: number };
  fullPage?: boolean;
}): Promise<ScreenshotResult> {
  const viewport = args.viewport ?? { width: 1280, height: 800 };
  // Try studio's screenshot endpoint first
  try {
    const resp = await fetch(`${args.studioEndpoint.replace(/\/+$/, "")}/screenshot`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(args.studioAuth ? { Authorization: args.studioAuth } : {}),
      },
      body: JSON.stringify({
        url: args.url,
        width: viewport.width,
        height: viewport.height,
        fullPage: !!args.fullPage,
      }),
    });
    if (resp.ok) {
      const bytes = await resp.arrayBuffer();
      return { bytes, contentType: "image/png", width: viewport.width, height: viewport.height };
    }
    // fall through to Microlink
  } catch {
    // fall through
  }

  // Fallback: Microlink
  const mlUrl = new URL("https://api.microlink.io/");
  mlUrl.searchParams.set("url", args.url);
  mlUrl.searchParams.set("screenshot", "true");
  mlUrl.searchParams.set("meta", "false");
  mlUrl.searchParams.set("embed", "screenshot.url");
  mlUrl.searchParams.set("viewport.width", String(viewport.width));
  mlUrl.searchParams.set("viewport.height", String(viewport.height));

  const mlResp = await fetch(mlUrl.toString());
  if (!mlResp.ok) {
    throw new Error(`screenshot capture failed: microlink ${mlResp.status}`);
  }
  const bytes = await mlResp.arrayBuffer();
  const ct = mlResp.headers.get("content-type") || "";
  const contentType: "image/png" | "image/jpeg" = ct.includes("jpeg") ? "image/jpeg" : "image/png";
  return { bytes, contentType, width: viewport.width, height: viewport.height };
}
