"use client";

import { memo, useMemo, ReactNode } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import { BRAND_REGEX, getBrandLogo } from "@/lib/brand-logos";

// Inject brand logo <img> elements into a plain text string, returning React nodes
function renderTextWithLogos(text: string): ReactNode {
  BRAND_REGEX.lastIndex = 0;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = BRAND_REGEX.exec(text)) !== null) {
    const brandName = match[0];
    const logo = getBrandLogo(brandName);
    if (!logo) continue;

    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    parts.push(
      // eslint-disable-next-line @next/next/no-img-element
      <img
        key={`logo-${key++}`}
        src={logo}
        alt=""
        width={14}
        height={14}
        className="inline-block align-middle mx-[2px] -mt-[1px] rounded-sm"
        style={{ width: 14, height: 14 }}
        onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }}
      />
    );
    parts.push(brandName);
    lastIndex = match.index + brandName.length;
  }

  if (parts.length === 0) return text;
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return <>{parts}</>;
}

// Recursively walk React children, replacing string nodes with logo-injected versions
function processChildren(children: ReactNode): ReactNode {
  if (typeof children === "string") return renderTextWithLogos(children);
  if (Array.isArray(children)) return children.map((c, i) => <span key={i}>{processChildren(c)}</span>);
  return children;
}

// Wrap a markdown component to inject brand logos into its text children
function withLogos<P extends { children?: ReactNode }>(
  Component: (props: P) => ReactNode
): (props: P) => ReactNode {
  return (props: P) => Component({ ...props, children: processChildren(props.children) });
}

export const mdComponents: Components = {
  p: withLogos(({ children }) => <p className="mb-3 last:mb-0">{children}</p>),
  strong: withLogos(({ children }) => <strong className="font-semibold text-white">{children}</strong>),
  em: withLogos(({ children }) => <em className="text-[rgba(255,255,255,0.7)] italic">{children}</em>),
  ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1 pl-4 list-decimal">{children}</ol>,
  li: withLogos(({ children }) => <li className="text-sm leading-relaxed text-[rgba(255,255,255,0.85)] before:content-['•'] before:text-[rgba(255,255,255,0.25)] before:mr-2 list-none">{children}</li>),
  h1: withLogos(({ children }) => <p className="font-semibold text-white mb-2">{children}</p>),
  h2: withLogos(({ children }) => <p className="font-semibold text-white mb-2">{children}</p>),
  h3: withLogos(({ children }) => <p className="font-medium text-white mb-1.5">{children}</p>),
  h4: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{children}</p>),
  h5: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>),
  h6: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{children}</p>),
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
  th: withLogos(({ children }) => <th className="text-left font-medium text-[rgba(255,255,255,0.5)] pb-1.5 pr-4 border-b border-[rgba(255,255,255,0.06)]">{children}</th>),
  td: withLogos(({ children }) => <td className="py-1.5 pr-4 text-[rgba(255,255,255,0.8)] border-b border-[rgba(255,255,255,0.04)]">{children}</td>),
};

const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown components={mdComponents}>
      {content}
    </ReactMarkdown>
  );
});

export default MarkdownContent;
