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

const REDDIT_USER_AGENT = "UltronBot/1.0 (Business Intelligence)";
const REDDIT_TIMEOUT = 10000;

async function redditFetch(url: string): Promise<unknown> {
  const res = await fetch(url, {
    headers: {
      "User-Agent": REDDIT_USER_AGENT,
      Accept: "application/json",
    },
    signal: AbortSignal.timeout(REDDIT_TIMEOUT),
  });
  if (!res.ok) {
    if (res.status === 429) throw new Error("Reddit rate limit hit. Try again in a minute.");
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
