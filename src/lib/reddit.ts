/**
 * Reddit public API client — no authentication required.
 *
 * Uses Reddit's public JSON endpoints (append .json to any URL).
 * Rate limit: ~10 req/min for unauthenticated access.
 */

interface RedditPost {
  title: string;
  author: string;
  subreddit: string;
  score: number;
  num_comments: number;
  url: string;
  permalink: string;
  selftext: string;
  created_utc: number;
  link_flair_text?: string;
}

interface RedditComment {
  author: string;
  body: string;
  score: number;
  created_utc: number;
}

// Reddit blocks datacenter IPs + UA strings that contain "bot"/"crawler" tokens
// on sight. Pretend to be a real browser — combined with the old.reddit.com
// fallback below this gets us through almost everywhere public JSON is served.
const REDDIT_USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36";
const REDDIT_TIMEOUT = 10000;

async function redditFetchOnce(url: string): Promise<Response> {
  return fetch(url, {
    headers: {
      "User-Agent": REDDIT_USER_AGENT,
      Accept: "application/json, text/plain, */*",
      "Accept-Language": "en-US,en;q=0.9",
    },
    signal: AbortSignal.timeout(REDDIT_TIMEOUT),
    // Don't send cookies — we want the anonymous JSON path.
    credentials: "omit",
    redirect: "follow",
  });
}

/**
 * Fetch a Reddit .json URL through a Browserbase session with residential
 * proxies enabled. This is the workaround for datacenter IP blocks: we open
 * the URL inside a real browser on a residential IP, grab the <pre> body
 * (which is raw JSON when you hit /...json), and parse it.
 */
async function redditFetchViaBrowserbase(url: string): Promise<unknown> {
  if (!process.env.BROWSERBASE_API_KEY || !process.env.BROWSERBASE_PROJECT_ID) {
    throw new Error(
      "Reddit blocked the direct request and Browserbase credentials are not configured " +
        "(BROWSERBASE_API_KEY / BROWSERBASE_PROJECT_ID). Cannot fall back to proxy fetch."
    );
  }

  // Both packages are marked `serverComponentsExternalPackages` + traced via
  // `outputFileTracingIncludes` in next.config.mjs so they resolve at runtime
  // in serverless (Vercel/Railway). Do NOT add /* webpackIgnore: true */ here:
  // that hides the import from Next's file tracer → MODULE_NOT_FOUND in prod.
  const { default: Browserbase } = await import("@browserbasehq/sdk");
  const { chromium } = await import("playwright-core");

  const bb = new Browserbase({ apiKey: process.env.BROWSERBASE_API_KEY! });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const session = (await bb.sessions.create({
    projectId: process.env.BROWSERBASE_PROJECT_ID!,
    timeout: 60,
    proxies: true, // residential proxy — routes around Reddit's datacenter IP blocks
    browserSettings: {
      blockAds: true,
      solveCaptchas: true,
    },
    userMetadata: {
      source: "ultron-reddit-fallback",
    },
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
  } as any)) as unknown as { id: string; connectUrl: string };

  const browser = await chromium.connectOverCDP(session.connectUrl);
  try {
    const context = browser.contexts()[0] || (await browser.newContext());
    const page = context.pages()[0] || (await context.newPage());

    const resp = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    const status = resp?.status() ?? 0;

    if (status === 403 || status === 429) {
      throw new Error(
        `Reddit blocked even the residential-proxy request (HTTP ${status}). ` +
          `Try again in a moment — the proxy IP may have been rate-limited.`
      );
    }
    if (status >= 400) {
      throw new Error(`Reddit proxy fetch error: HTTP ${status}`);
    }

    // Chrome renders .json endpoints as raw text inside a <pre>. innerText of
    // body is the full JSON string.
    const raw = await page.evaluate(() => {
      const pre = document.querySelector("pre");
      if (pre) return (pre as HTMLElement).innerText || pre.textContent || "";
      return document.body.innerText || document.body.textContent || "";
    });

    const trimmed = (raw || "").trim();
    if (!trimmed) {
      throw new Error("Reddit proxy fetch returned empty body");
    }

    try {
      return JSON.parse(trimmed);
    } catch (err) {
      // If we got HTML back (login wall etc.), surface that explicitly.
      if (trimmed.startsWith("<")) {
        throw new Error(
          "Reddit returned HTML (login wall or block page) instead of JSON via proxy"
        );
      }
      throw new Error(
        `Reddit proxy fetch returned non-JSON body: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  } finally {
    await browser.close().catch(() => {});
    try {
      await bb.sessions.update(session.id, {
        projectId: process.env.BROWSERBASE_PROJECT_ID!,
        status: "REQUEST_RELEASE",
      });
    } catch {
      // non-fatal
    }
  }
}

async function redditFetch(url: string): Promise<unknown> {
  let res: Response | null = null;
  let networkErr: unknown = null;

  try {
    res = await redditFetchOnce(url);
  } catch (err) {
    networkErr = err;
    // Network error / timeout — try old.reddit.com once before giving up.
    const fallback = url.replace(
      /^https?:\/\/(?:www\.)?reddit\.com/i,
      "https://old.reddit.com"
    );
    if (fallback !== url) {
      try {
        res = await redditFetchOnce(fallback);
        networkErr = null;
      } catch {
        // keep networkErr for potential Browserbase fallback below
      }
    }
  }

  // On 403/429 from www.reddit.com, retry once against old.reddit.com — it
  // historically rate-limits less aggressively and accepts traffic that www
  // rejects from datacenter IPs.
  if (res && (res.status === 403 || res.status === 429) && /\/\/(?:www\.)?reddit\.com/i.test(url)) {
    const fallback = url.replace(
      /^https?:\/\/(?:www\.)?reddit\.com/i,
      "https://old.reddit.com"
    );
    if (fallback !== url) {
      try {
        const retry = await redditFetchOnce(fallback);
        if (retry.ok) return retry.json();
        res = retry;
      } catch {
        // keep the original response for error surfacing
      }
    }
  }

  // Direct + old.reddit.com both failed with a block or network error:
  // fall through to Browserbase residential-proxy fetch. This is the
  // reliable workaround when our egress IP is on Reddit's blocklist.
  const isBlocked = res && (res.status === 403 || res.status === 429);
  const isNetworkError = !res && networkErr;
  if (isBlocked || isNetworkError) {
    try {
      return await redditFetchViaBrowserbase(url);
    } catch (bbErr) {
      if (isBlocked && res) {
        throw new Error(
          `Reddit blocked the request (HTTP ${res.status}) and Browserbase fallback failed: ${
            bbErr instanceof Error ? bbErr.message : String(bbErr)
          }`
        );
      }
      throw new Error(
        `Reddit request failed (network) and Browserbase fallback failed: ${
          bbErr instanceof Error ? bbErr.message : String(bbErr)
        }`
      );
    }
  }

  if (!res) {
    throw new Error(
      `Reddit request failed (network): ${networkErr instanceof Error ? networkErr.message : String(networkErr)}`
    );
  }

  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(`Reddit: not found (HTTP 404) at ${res.url}`);
    }
    throw new Error(`Reddit API error: HTTP ${res.status}`);
  }
  return res.json();
}

/**
 * Search Reddit for posts matching a query.
 */
export async function searchReddit(
  query: string,
  options: {
    subreddit?: string;
    sort?: "relevance" | "hot" | "top" | "new" | "comments";
    time?: "hour" | "day" | "week" | "month" | "year" | "all";
    limit?: number;
  } = {}
): Promise<string> {
  const { subreddit, sort = "relevance", time = "month", limit = 10 } = options;
  const safeLimit = Math.min(Math.max(limit, 1), 25);

  const baseUrl = subreddit
    ? `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json`
    : "https://www.reddit.com/search.json";

  const params = new URLSearchParams({
    q: query,
    sort,
    t: time,
    limit: String(safeLimit),
    restrict_sr: subreddit ? "true" : "false",
  });

  try {
    const data = await redditFetch(`${baseUrl}?${params}`) as {
      data?: { children?: Array<{ data: RedditPost }> };
    };

    const posts = data?.data?.children?.map(c => c.data) || [];
    if (posts.length === 0) return "No Reddit posts found matching the query.";

    return `Found ${posts.length} Reddit posts:\n\n` + posts.map((p, i) => {
      const age = timeAgo(p.created_utc);
      const text = p.selftext ? p.selftext.slice(0, 200) + (p.selftext.length > 200 ? "..." : "") : "";
      const parts = [
        `${i + 1}. [${p.score} pts, ${p.num_comments} comments] ${p.title}`,
        `   r/${p.subreddit} • u/${p.author} • ${age}`,
        p.link_flair_text ? `   Flair: ${p.link_flair_text}` : null,
        text ? `   ${text}` : null,
        `   https://reddit.com${p.permalink}`,
      ].filter(Boolean);
      return parts.join("\n");
    }).join("\n\n");
  } catch (err) {
    return `Reddit search failed: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/**
 * Get hot/top posts from a subreddit.
 */
export async function getSubredditPosts(
  subreddit: string,
  options: {
    sort?: "hot" | "top" | "new" | "rising";
    time?: "hour" | "day" | "week" | "month" | "year" | "all";
    limit?: number;
  } = {}
): Promise<string> {
  const { sort = "hot", time = "week", limit = 10 } = options;
  const safeLimit = Math.min(Math.max(limit, 1), 25);

  const url = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}.json?t=${time}&limit=${safeLimit}`;

  try {
    const data = await redditFetch(url) as {
      data?: { children?: Array<{ data: RedditPost }> };
    };

    const posts = data?.data?.children?.map(c => c.data) || [];
    if (posts.length === 0) return `No posts found in r/${subreddit}.`;

    return `r/${subreddit} — ${sort} posts (${posts.length}):\n\n` + posts.map((p, i) => {
      const age = timeAgo(p.created_utc);
      const text = p.selftext ? p.selftext.slice(0, 200) + (p.selftext.length > 200 ? "..." : "") : "";
      const parts = [
        `${i + 1}. [${p.score} pts, ${p.num_comments} comments] ${p.title}`,
        `   u/${p.author} • ${age}`,
        text ? `   ${text}` : null,
        `   https://reddit.com${p.permalink}`,
      ].filter(Boolean);
      return parts.join("\n");
    }).join("\n\n");
  } catch (err) {
    return `Failed to fetch r/${subreddit}: ${err instanceof Error ? err.message : String(err)}`;
  }
}

/**
 * Get comments from a specific post.
 */
export async function getPostComments(
  permalink: string,
  limit = 15
): Promise<string> {
  // Normalize permalink
  let url = permalink;
  if (!url.startsWith("http")) {
    url = `https://www.reddit.com${url.startsWith("/") ? "" : "/"}${url}`;
  }
  if (!url.endsWith(".json")) {
    url = url.replace(/\/?$/, ".json");
  }
  url += `?limit=${Math.min(limit, 25)}&sort=top`;

  try {
    const data = await redditFetch(url) as Array<{
      data?: { children?: Array<{ data: RedditComment & RedditPost; kind: string }> };
    }>;

    // First element is the post, second is comments
    const post = data?.[0]?.data?.children?.[0]?.data;
    const comments = data?.[1]?.data?.children
      ?.filter(c => c.kind === "t1")
      ?.map(c => c.data) || [];

    const parts: string[] = [];

    if (post) {
      parts.push(`Post: ${post.title}`);
      parts.push(`r/${post.subreddit} • u/${post.author} • ${post.score} pts • ${post.num_comments} comments`);
      if (post.selftext) {
        parts.push(post.selftext.slice(0, 500) + (post.selftext.length > 500 ? "..." : ""));
      }
      parts.push("---");
    }

    if (comments.length === 0) {
      parts.push("No comments found.");
    } else {
      parts.push(`Top ${comments.length} comments:\n`);
      for (let i = 0; i < comments.length; i++) {
        const c = comments[i];
        const body = c.body.slice(0, 300) + (c.body.length > 300 ? "..." : "");
        parts.push(`${i + 1}. [${c.score} pts] u/${c.author}:\n   ${body}`);
      }
    }

    return parts.join("\n");
  } catch (err) {
    return `Failed to fetch comments: ${err instanceof Error ? err.message : String(err)}`;
  }
}

function timeAgo(utcSeconds: number): string {
  const diff = Math.floor(Date.now() / 1000 - utcSeconds);
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  if (diff < 2592000) return `${Math.floor(diff / 86400)}d ago`;
  return `${Math.floor(diff / 2592000)}mo ago`;
}

// ─── URL interception ────────────────────────────────────────────────────────
// Any scraper that receives a reddit.com URL should route through these helpers
// instead of a real browser. The JSON endpoint returns complete post + comment
// data without auth, Browserbase/Playwright is pure waste here.

const REDDIT_HOST_RX = /(^|\.)reddit\.com$/i;

export function isRedditUrl(input: string): boolean {
  if (!input) return false;
  try {
    const u = new URL(input.trim());
    return REDDIT_HOST_RX.test(u.hostname);
  } catch {
    return false;
  }
}

/**
 * Rewrite a reddit.com URL to its public .json endpoint per the interception
 * rules. Leaves the .json ending and query params consistent with the shape
 * of the source URL:
 *   - /r/<sub>             -> /r/<sub>.json?limit=100&sort=top
 *   - /r/<sub>/<sort>      -> /r/<sub>/<sort>.json?limit=100 (preserves ?t=…)
 *   - /r/<sub>/comments/.. -> .../...json (thread endpoint, leave limits alone)
 *   - /search              -> /search.json (all original query params kept)
 *   - /u/<user> or /user/  -> .../<user>.json?limit=100
 *   - anything else on reddit.com -> append .json with no params added
 * Returns the input unchanged if it doesn't parse as a URL.
 */
export function rewriteRedditUrl(input: string): string {
  let u: URL;
  try {
    u = new URL(input.trim());
  } catch {
    return input;
  }
  if (!REDDIT_HOST_RX.test(u.hostname)) return input;

  // Always route through www for consistent caching / fewer 301s.
  u.hostname = "www.reddit.com";

  // Strip trailing slash from pathname (but leave root "/" alone).
  if (u.pathname.length > 1 && u.pathname.endsWith("/")) {
    u.pathname = u.pathname.replace(/\/+$/, "");
  }

  // Already points at .json — nothing to do.
  if (u.pathname.endsWith(".json")) return u.toString();

  const segments = u.pathname.split("/").filter(Boolean);
  // Detect shape.
  const isCommentThread = segments.includes("comments");
  const isSearch = segments[0] === "search";
  const isSubredditListing =
    segments[0] === "r" &&
    segments.length >= 2 &&
    !isCommentThread; // /r/<sub>, /r/<sub>/hot, /r/<sub>/top, etc.
  const isUserListing =
    (segments[0] === "u" || segments[0] === "user") && segments.length >= 2;

  u.pathname += ".json";

  if (isCommentThread || isSearch) {
    // Thread: keep whatever limits the caller provided.
    // Search: preserve original query params (q, sort, t, restrict_sr, etc.).
    return u.toString();
  }

  if (isSubredditListing || isUserListing) {
    // Default to a generous listing. Don't clobber params the caller set.
    if (!u.searchParams.has("limit")) u.searchParams.set("limit", "100");
    // Only the base /r/<sub> gets a default sort=top; /r/<sub>/<sort> already
    // encodes the sort in the path.
    const hasExplicitSort = segments.length >= 3 && segments[0] === "r";
    if (!hasExplicitSort && !u.searchParams.has("sort")) {
      u.searchParams.set("sort", "top");
    }
    return u.toString();
  }

  // Fallback: just .json, no param mutations.
  return u.toString();
}

/**
 * Fetch any reddit URL (subreddit, thread, search, user) and return it as
 * clean structured text the agent can reason over — no raw JSON dumps.
 *
 * This is the interception target: when a generic scraper (Browserbase,
 * fetch-based) receives a reddit.com URL, call this instead.
 */
export async function fetchAndFormatRedditUrl(input: string): Promise<string> {
  const rewritten = rewriteRedditUrl(input);
  if (!rewritten.endsWith(".json") && !/\.json\?/i.test(rewritten)) {
    return `Reddit URL interception skipped — not a recognized reddit.com shape: ${input}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(rewritten);
  } catch {
    return `Invalid Reddit URL: ${input}`;
  }

  try {
    const raw = await redditFetch(rewritten);
    const segments = parsed.pathname.replace(/\.json$/, "").split("/").filter(Boolean);
    const isCommentThread = segments.includes("comments");

    if (isCommentThread) {
      return formatThreadPayload(raw);
    }
    return formatListingPayload(raw, parsed);
  } catch (err) {
    return `Failed to fetch Reddit URL (${rewritten}): ${err instanceof Error ? err.message : String(err)}`;
  }
}

function formatListingPayload(raw: unknown, parsed: URL): string {
  const data = raw as { data?: { children?: Array<{ data: RedditPost }> } };
  const posts = data?.data?.children?.map((c) => c.data) || [];
  if (posts.length === 0) return `No Reddit posts found at ${parsed.pathname}.`;

  const header =
    parsed.pathname.startsWith("/r/")
      ? `${parsed.pathname.split("/")[2] ? `r/${parsed.pathname.split("/")[2]}` : "Reddit"} (${posts.length} posts):`
      : `Reddit (${posts.length} posts):`;

  return `${header}\n\n` + posts
    .map((p, i) => {
      const age = timeAgo(p.created_utc);
      const text = p.selftext ? p.selftext.slice(0, 300) + (p.selftext.length > 300 ? "..." : "") : "";
      const parts = [
        `${i + 1}. [${p.score} pts, ${p.num_comments} comments] ${p.title}`,
        `   r/${p.subreddit} • u/${p.author} • ${age}`,
        p.link_flair_text ? `   Flair: ${p.link_flair_text}` : null,
        text ? `   ${text}` : null,
        `   https://reddit.com${p.permalink}`,
      ].filter(Boolean);
      return parts.join("\n");
    })
    .join("\n\n");
}

interface RedditCommentRaw {
  author?: string;
  body?: string;
  score?: number;
  created_utc?: number;
  stickied?: boolean;
  replies?: unknown;
}

function formatThreadPayload(raw: unknown): string {
  const data = raw as Array<{
    data?: { children?: Array<{ kind: string; data: RedditPost & RedditCommentRaw }> };
  }>;
  const post = data?.[0]?.data?.children?.[0]?.data as RedditPost | undefined;
  const comments = (data?.[1]?.data?.children || [])
    .filter((c) => c.kind === "t1")
    .map((c) => c.data as RedditCommentRaw);

  const lines: string[] = [];
  if (post) {
    lines.push(`Post: ${post.title}`);
    lines.push(
      `r/${post.subreddit} • u/${post.author} • ${post.score} pts • ${post.num_comments} comments • ${timeAgo(post.created_utc)}`
    );
    if (post.link_flair_text) lines.push(`Flair: ${post.link_flair_text}`);
    if (post.selftext) {
      lines.push("");
      lines.push(post.selftext.slice(0, 800) + (post.selftext.length > 800 ? "..." : ""));
    }
    lines.push("---");
  }

  if (comments.length === 0) {
    lines.push("No comments found.");
  } else {
    lines.push(`Top ${comments.length} comments:\n`);
    for (let i = 0; i < comments.length; i++) {
      const c = comments[i];
      if (c.stickied || !c.body) continue;
      const body = c.body.slice(0, 400) + (c.body.length > 400 ? "..." : "");
      lines.push(`${i + 1}. [${c.score ?? 0} pts] u/${c.author ?? "[deleted]"}:\n   ${body}`);
    }
  }

  return lines.join("\n");
}

// ─── scrape_reddit: subreddit snapshot with top 3 comments per post ─────────

export async function scrapeReddit(options: {
  subreddit: string;
  query?: string;
  sort?: "hot" | "top" | "new" | "rising";
  time?: "day" | "week" | "month" | "year";
  limit?: number;
  commentsPerPost?: number;
}): Promise<string> {
  const {
    subreddit,
    query,
    sort = "top",
    time = "week",
    limit = 10,
    commentsPerPost = 3,
  } = options;

  if (!subreddit) return "Error: subreddit is required for scrape_reddit.";
  const safeLimit = Math.min(Math.max(limit, 1), 25);
  const safeCommentsPerPost = Math.min(Math.max(commentsPerPost, 0), 5);

  // Build the listing URL. Search flavor is different from pure listing.
  let listingUrl: string;
  if (query && query.trim()) {
    const params = new URLSearchParams({
      q: query.trim(),
      restrict_sr: "true",
      sort: sort === "rising" ? "hot" : sort, // /search doesn't support 'rising'
      t: time,
      limit: String(safeLimit),
    });
    listingUrl = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/search.json?${params}`;
  } else {
    const params = new URLSearchParams({ t: time, limit: String(safeLimit) });
    listingUrl = `https://www.reddit.com/r/${encodeURIComponent(subreddit)}/${sort}.json?${params}`;
  }

  let posts: RedditPost[] = [];
  try {
    const data = (await redditFetch(listingUrl)) as {
      data?: { children?: Array<{ data: RedditPost }> };
    };
    posts = data?.data?.children?.map((c) => c.data) || [];
  } catch (err) {
    return `Failed to list r/${subreddit}: ${err instanceof Error ? err.message : String(err)}`;
  }

  if (posts.length === 0) {
    return query
      ? `No posts in r/${subreddit} matching "${query}".`
      : `No posts in r/${subreddit} (${sort}, ${time}).`;
  }

  // Fetch top N comments per post — in parallel but bounded to avoid rate limits.
  const commentLookups = safeCommentsPerPost > 0
    ? await runBounded(
        posts,
        3,
        async (p) => {
          try {
            const url = `https://www.reddit.com${p.permalink.replace(/\/$/, "")}.json?limit=${safeCommentsPerPost}&sort=top`;
            const raw = (await redditFetch(url)) as Array<{
              data?: { children?: Array<{ kind: string; data: RedditCommentRaw }> };
            }>;
            const cs = (raw?.[1]?.data?.children || [])
              .filter((c) => c.kind === "t1")
              .map((c) => c.data)
              .filter((c) => !c.stickied && c.body)
              .slice(0, safeCommentsPerPost);
            return cs;
          } catch {
            return [] as RedditCommentRaw[];
          }
        }
      )
    : posts.map(() => [] as RedditCommentRaw[]);

  const header = query
    ? `r/${subreddit} — search "${query}" (${sort}, ${time}, ${posts.length} posts):`
    : `r/${subreddit} — ${sort} (${time}, ${posts.length} posts):`;

  const sections = posts.map((p, i) => {
    const age = timeAgo(p.created_utc);
    const text = p.selftext ? p.selftext.slice(0, 300) + (p.selftext.length > 300 ? "..." : "") : "";
    const head = [
      `${i + 1}. [${p.score} pts, ${p.num_comments} comments] ${p.title}`,
      `   u/${p.author} • ${age}${p.link_flair_text ? ` • ${p.link_flair_text}` : ""}`,
      text ? `   ${text}` : null,
      `   https://reddit.com${p.permalink}`,
    ].filter(Boolean);

    const cs = commentLookups[i];
    if (cs && cs.length > 0) {
      head.push(`   Top comments:`);
      for (const c of cs) {
        const body = (c.body || "").slice(0, 250).replace(/\n+/g, " ");
        head.push(`     - [${c.score ?? 0} pts] u/${c.author ?? "[deleted]"}: ${body}${(c.body || "").length > 250 ? "..." : ""}`);
      }
    }
    return head.join("\n");
  });

  return `${header}\n\n${sections.join("\n\n")}`;
}

async function runBounded<T, R>(items: T[], concurrency: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i]);
    }
  });
  await Promise.all(workers);
  return results;
}
