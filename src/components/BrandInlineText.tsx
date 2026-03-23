"use client";

import { useState, ReactNode, isValidElement, Children, cloneElement, ReactElement } from "react";
import { BRAND_REGEX, getBrandLogo } from "@/lib/brand-logos";

function BrandLogo({ src, alt }: { src: string; alt: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <img
      src={src}
      alt={alt}
      width={14}
      height={14}
      className="inline-block align-middle mx-[2px] -mt-[1px] rounded-sm flex-shrink-0"
      style={{ width: 14, height: 14 }}
      onError={() => setFailed(true)}
    />
  );
}

// Split a text string into segments, injecting logo elements before brand names
function injectLogos(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let lastIndex = 0;

  // Reset regex state
  BRAND_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = BRAND_REGEX.exec(text)) !== null) {
    const brandName = match[1];
    const logo = getBrandLogo(brandName);
    if (!logo) continue;

    // Add text before this match
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }

    // Add logo + brand name
    parts.push(
      <span key={`brand-${match.index}`} className="inline-flex items-center gap-[3px]">
        <BrandLogo src={logo} alt={brandName} />
        {match[0]}
      </span>
    );

    lastIndex = match.index + match[0].length;
  }

  // Add remaining text
  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }

  return parts.length > 0 ? parts : [text];
}

// Recursively process React children, injecting logos into text nodes
export function processChildren(children: ReactNode): ReactNode {
  return Children.map(children, (child) => {
    if (typeof child === "string") {
      const parts = injectLogos(child);
      return parts.length === 1 && typeof parts[0] === "string" ? child : <>{parts}</>;
    }
    if (isValidElement(child) && child.props.children) {
      return cloneElement(child as ReactElement<{ children?: ReactNode }>, {
        children: processChildren(child.props.children),
      });
    }
    return child;
  });
}
