"use client";

import { memo, useMemo } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import { injectBrandLogos, BRAND_MAP } from "@/lib/brand-logos";

export const mdComponents: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{children}</p>,
  strong: ({ children }) => <strong className="font-semibold text-white">{children}</strong>,
  em: ({ children }) => <em className="text-[rgba(255,255,255,0.7)] italic">{children}</em>,
  ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1 pl-4 list-decimal">{children}</ol>,
  li: ({ children }) => <li className="text-sm leading-relaxed text-[rgba(255,255,255,0.85)] before:content-['•'] before:text-[rgba(255,255,255,0.25)] before:mr-2 list-none">{children}</li>,
  h1: ({ children }) => <p className="font-semibold text-white mb-2">{children}</p>,
  h2: ({ children }) => <p className="font-semibold text-white mb-2">{children}</p>,
  h3: ({ children }) => <p className="font-medium text-white mb-1.5">{children}</p>,
  h4: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{children}</p>,
  h5: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>,
  h6: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>,
  hr: () => <div className="my-3 border-t border-[rgba(255,255,255,0.06)]" />,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-[rgba(255,255,255,0.12)] pl-3 text-[rgba(255,255,255,0.6)] mb-3 last:mb-0">{children}</blockquote>,
  code: ({ children, className }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return <code className="block bg-[rgba(255,255,255,0.04)] rounded-lg p-3 text-xs font-mono text-[rgba(255,255,255,0.8)] overflow-x-auto mb-3 last:mb-0">{children}</code>;
    }
    return <code className="bg-[rgba(255,255,255,0.06)] rounded px-1.5 py-0.5 text-xs font-mono text-[#DA4E24]">{children}</code>;
  },
  pre: ({ children }) => <pre className="mb-3 last:mb-0">{children}</pre>,
  a: ({ href, children }) => <a href={href} className="text-[#DA4E24] hover:underline" target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="overflow-x-auto mb-3 last:mb-0"><table className="text-xs w-full">{children}</table></div>,
  th: ({ children }) => <th className="text-left font-medium text-[rgba(255,255,255,0.5)] pb-1.5 pr-4 border-b border-[rgba(255,255,255,0.06)]">{children}</th>,
  td: ({ children }) => <td className="py-1.5 pr-4 text-[rgba(255,255,255,0.8)] border-b border-[rgba(255,255,255,0.04)]">{children}</td>,
  // Brand logo images — rendered inline as tiny icons
  img: ({ src, alt }) => {
    // Check if this is a brand logo (alt text matches a brand name)
    const isBrand = alt && BRAND_MAP.has(alt.toLowerCase());
    if (isBrand && src) {
      return (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt=""
          width={14}
          height={14}
          className="inline-block align-middle mx-[2px] -mt-[1px] rounded-sm"
          style={{ width: 14, height: 14 }}
          onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
        />
      );
    }
    // Regular images
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={src} alt={alt || ""} className="max-w-full rounded-lg my-2" />;
  },
};

const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  const processed = useMemo(() => injectBrandLogos(content), [content]);

  return (
    <ReactMarkdown components={mdComponents}>
      {processed}
    </ReactMarkdown>
  );
});

export default MarkdownContent;
