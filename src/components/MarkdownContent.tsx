"use client";

import { memo, ReactNode } from "react";
import ReactMarkdown, { Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { cn } from "@/lib/utils";
import { BRAND_REGEX, getBrandLogo } from "@/lib/brand-logos";
import { X, AlertTriangle, Check, Circle, Zap, Star, ArrowRight, Info, Flame, Target, Shield, Rocket, TrendingUp, Clock, Eye } from "lucide-react";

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

// Map common emojis to Lucide icons with colors
const EMOJI_ICON_MAP: Record<string, { icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>; color: string }> = {
  "❌": { icon: X, color: "#EF4444" },
  "🔴": { icon: Circle, color: "#EF4444" },
  "⚠️": { icon: AlertTriangle, color: "#F59E0B" },
  "✅": { icon: Check, color: "#22C55E" },
  "✓": { icon: Check, color: "#22C55E" },
  "🟡": { icon: Circle, color: "#F59E0B" },
  "🟢": { icon: Circle, color: "#22C55E" },
  "⚡": { icon: Zap, color: "#F59E0B" },
  "⭐": { icon: Star, color: "#F59E0B" },
  "🌟": { icon: Star, color: "#F59E0B" },
  "➡️": { icon: ArrowRight, color: "rgba(255,255,255,0.6)" },
  "→": { icon: ArrowRight, color: "rgba(255,255,255,0.6)" },
  "ℹ️": { icon: Info, color: "#60A5FA" },
  "🔥": { icon: Flame, color: "#F97316" },
  "🎯": { icon: Target, color: "#DA4E24" },
  "🛡️": { icon: Shield, color: "#60A5FA" },
  "🛡": { icon: Shield, color: "#60A5FA" },
  "🚀": { icon: Rocket, color: "#DA4E24" },
  "📈": { icon: TrendingUp, color: "#22C55E" },
  "🕐": { icon: Clock, color: "rgba(255,255,255,0.6)" },
  "🕑": { icon: Clock, color: "rgba(255,255,255,0.6)" },
  "👁": { icon: Eye, color: "rgba(255,255,255,0.6)" },
  "👁️": { icon: Eye, color: "rgba(255,255,255,0.6)" },
};

const EMOJI_REGEX = new RegExp(
  Object.keys(EMOJI_ICON_MAP)
    .sort((a, b) => b.length - a.length) // longer matches first
    .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
    .join("|"),
  "g"
);

function renderTextWithIcons(text: string): ReactNode {
  EMOJI_REGEX.lastIndex = 0;
  const parts: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = EMOJI_REGEX.exec(text)) !== null) {
    const emoji = match[0];
    const mapping = EMOJI_ICON_MAP[emoji];
    if (!mapping) continue;

    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    const IconComp = mapping.icon;
    parts.push(
      <IconComp
        key={`emoji-${key++}`}
        className="inline-block align-middle mx-[1px] -mt-[1px]"
        style={{ width: 14, height: 14, color: mapping.color }}
      />
    );
    lastIndex = match.index + emoji.length;
  }

  if (parts.length === 0) return text;
  if (lastIndex < text.length) parts.push(text.slice(lastIndex));
  return <>{parts}</>;
}

// Recursively walk React children, replacing string nodes with logo-injected versions
function processChildren(children: ReactNode): ReactNode {
  if (typeof children === "string") {
    // First replace emojis with icons, then inject brand logos into remaining text segments
    const withIcons = renderTextWithIcons(children);
    if (typeof withIcons === "string") return renderTextWithLogos(withIcons);
    // If emoji replacement produced React nodes, we need to process text segments for logos
    if (Array.isArray((withIcons as React.ReactElement)?.props?.children)) {
      const processed = ((withIcons as React.ReactElement).props.children as ReactNode[]).map((node: ReactNode, i: number) => {
        if (typeof node === "string") return <span key={`logo-wrap-${i}`}>{renderTextWithLogos(node)}</span>;
        return node;
      });
      return <>{processed}</>;
    }
    return withIcons;
  }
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
  em: withLogos(({ children }) => <em className="text-[rgba(255,255,255,0.8)] italic">{children}</em>),
  ul: ({ children }) => <ul className="mb-3 last:mb-0 space-y-1 pl-4">{children}</ul>,
  ol: ({ children }) => <ol className="mb-3 last:mb-0 space-y-1 pl-4 list-decimal">{children}</ol>,
  li: withLogos(({ children, ...props }) => {
    const className = (props as Record<string, unknown>).className as string | undefined;
    const isTask = className?.includes("task-list-item");
    return (
      <li className={cn(
        "text-sm leading-relaxed text-[rgba(255,255,255,0.92)] list-none",
        !isTask && "before:content-['•'] before:text-[rgba(255,255,255,0.4)] before:mr-2"
      )}>
        {children}
      </li>
    );
  }),
  h1: withLogos(({ children }) => <p className="font-semibold text-white mb-2">{children}</p>),
  h2: withLogos(({ children }) => <p className="font-semibold text-white mb-2">{children}</p>),
  h3: withLogos(({ children }) => <p className="font-medium text-white mb-1.5">{children}</p>),
  h4: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.92)] mb-1">{children}</p>),
  h5: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{children}</p>),
  h6: withLogos(({ children }) => <p className="font-medium text-[rgba(255,255,255,0.85)] mb-1">{children}</p>),
  hr: () => <div className="my-3 border-t border-[rgba(255,255,255,0.06)]" />,
  blockquote: ({ children }) => <blockquote className="border-l-2 border-[rgba(255,255,255,0.12)] pl-3 text-[rgba(255,255,255,0.75)] mb-3 last:mb-0">{children}</blockquote>,
  code: ({ children, className }) => {
    const isBlock = className?.includes("language-");
    if (isBlock) {
      return <code className="block bg-[rgba(255,255,255,0.04)] rounded-lg p-3 text-xs font-mono text-[rgba(255,255,255,0.88)] overflow-x-auto mb-3 last:mb-0">{children}</code>;
    }
    return <code className="bg-[rgba(255,255,255,0.06)] rounded px-1.5 py-0.5 text-xs font-mono text-[#DA4E24]">{children}</code>;
  },
  pre: ({ children }) => <pre className="mb-3 last:mb-0">{children}</pre>,
  input: ({ type, checked }) => {
    if (type === "checkbox") {
      return (
        <span className={cn(
          "inline-flex items-center justify-center w-4 h-4 rounded border mr-2 -mt-0.5 align-middle flex-shrink-0",
          checked
            ? "bg-[#DA4E24] border-[#DA4E24]"
            : "border-[rgba(255,255,255,0.25)] bg-transparent"
        )}>
          {checked && <Check className="w-2.5 h-2.5 text-white" />}
        </span>
      );
    }
    return <input type={type} />;
  },
  a: ({ href, children }) => <a href={href} className="text-[#DA4E24] hover:underline" target="_blank" rel="noopener noreferrer">{children}</a>,
  table: ({ children }) => <div className="overflow-x-auto mb-3 last:mb-0"><table className="text-xs w-full">{children}</table></div>,
  th: withLogos(({ children }) => <th className="text-left font-medium text-[rgba(255,255,255,0.65)] pb-1.5 pr-4 border-b border-[rgba(255,255,255,0.06)]">{children}</th>),
  td: withLogos(({ children }) => <td className="py-1.5 pr-4 text-[rgba(255,255,255,0.9)] border-b border-[rgba(255,255,255,0.04)]">{children}</td>),
};

const MarkdownContent = memo(function MarkdownContent({ content }: { content: string }) {
  return (
    <ReactMarkdown remarkPlugins={[remarkGfm]} components={mdComponents}>
      {content}
    </ReactMarkdown>
  );
});

export default MarkdownContent;
