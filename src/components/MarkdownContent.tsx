"use client";

import { memo } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import { processChildren } from "./BrandInlineText";

// Wrap children with brand logo injection for text-containing elements
const b = processChildren;

export const mdComponents: Components = {
  p: ({ children }) => <p className="mb-3 last:mb-0">{b(children)}</p>,
  strong: ({ children }) => <strong className="font-semibold text-white">{b(children)}</strong>,
  em: ({ children }) => <em className="text-[rgba(255,255,255,0.7)] italic">{b(children)}</em>,
  ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1 pl-4 list-decimal">{children}</ol>,
  li: ({ children }) => <li className="text-sm leading-relaxed text-[rgba(255,255,255,0.85)] before:content-['•'] before:text-[rgba(255,255,255,0.25)] before:mr-2 list-none">{b(children)}</li>,
  h1: ({ children }) => <p className="font-semibold text-white mb-2">{b(children)}</p>,
  h2: ({ children }) => <p className="font-semibold text-white mb-2">{b(children)}</p>,
  h3: ({ children }) => <p className="font-medium text-white mb-1.5">{b(children)}</p>,
  h4: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{b(children)}</p>,
  h5: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{b(children)}</p>,
  h6: ({ children }) => <p className="font-medium text-[rgba(255,255,255,0.7)] mb-1">{b(children)}</p>,
  hr: () => <div className="my-3 border-t border-[rgba(255,255,255,0.06)]" />,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-[rgba(255,255,255,0.12)] pl-3 text-[rgba(255,255,255,0.6)] mb-3 last:mb-0">{b(children)}</blockquote>,
  code: ({ children, className }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return <code className="block bg-[rgba(255,255,255,0.04)] rounded-lg p-3 text-xs font-mono text-[rgba(255,255,255,0.8)] overflow-x-auto mb-3 last:mb-0">{children}</code>;
    }
    return <code className="bg-[rgba(255,255,255,0.06)] rounded px-1.5 py-0.5 text-xs font-mono text-[#DA4E24]">{children}</code>;
  },
  pre: ({ children }) => <pre className="mb-3 last:mb-0">{children}</pre>,
  a: ({ href, children }) => <a href={href} className="text-[#DA4E24] hover:underline" target="_blank" rel="noopener noreferrer">{b(children)}</a>,
  table: ({ children }) => <div className="overflow-x-auto mb-3 last:mb-0"><table className="text-xs w-full">{children}</table></div>,
  th: ({ children }) => <th className="text-left font-medium text-[rgba(255,255,255,0.5)] pb-1.5 pr-4 border-b border-[rgba(255,255,255,0.06)]">{b(children)}</th>,
  td: ({ children }) => <td className="py-1.5 pr-4 text-[rgba(255,255,255,0.8)] border-b border-[rgba(255,255,255,0.04)]">{b(children)}</td>,
};

const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown components={mdComponents}>
      {content}
    </ReactMarkdown>
  );
});

export default MarkdownContent;
