/**
 * Local preview route for the email templates.
 *
 *   /preview                → index with every slug
 *   /preview/welcome        → rendered HTML for the welcome template
 *
 * Gated in production: only available when NODE_ENV !== "production" OR when
 * the viewer hits it with ?key=<WEBHOOK_SECRET>. We don't want prospects
 * stumbling onto marketing copy dressed up as a real email.
 */
import { notFound } from "next/navigation";
import { isEmailSlug, renderBySlug, listEmails } from "@/emails/render";

export const dynamic = "force-dynamic";

export default async function PreviewPage({
  params,
  searchParams,
}: {
  params: { slug: string };
  searchParams: { key?: string };
}) {
  const isProd = process.env.NODE_ENV === "production";
  const secret = process.env.WEBHOOK_SECRET;
  if (isProd && (!secret || searchParams.key !== secret)) {
    notFound();
  }

  if (!isEmailSlug(params.slug)) {
    return (
      <main style={{ fontFamily: "system-ui", padding: 32 }}>
        <h1>Template not found</h1>
        <p>
          Available templates:
        </p>
        <ul>
          {listEmails().map((e) => (
            <li key={e.slug}>
              <a href={`/preview/${e.slug}${secret ? `?key=${secret}` : ""}`}>
                {e.slug}
              </a>{" "}
              <span style={{ color: "#999" }}>({e.category})</span>{" "}
              — {e.description}
            </li>
          ))}
        </ul>
      </main>
    );
  }

  const { subject, html } = await renderBySlug(params.slug);

  return (
    <main style={{ fontFamily: "system-ui", padding: 0 }}>
      <div
        style={{
          background: "#0a0a0a",
          color: "white",
          padding: "12px 24px",
          fontSize: 13,
          display: "flex",
          justifyContent: "space-between",
        }}
      >
        <span>
          <strong>{params.slug}</strong> · {subject}
        </span>
        <a href="/preview/__index" style={{ color: "#fef08a" }}>
          All templates
        </a>
      </div>
      <iframe
        title={params.slug}
        srcDoc={html}
        style={{ width: "100%", height: "calc(100vh - 44px)", border: 0 }}
      />
    </main>
  );
}
