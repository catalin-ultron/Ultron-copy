import type { SlideSpec, EnforcerResult } from "../types.js";

// Deterministic rule checks — no AI needed, pure logic from skills absolute bans
export function runEnforcer(specs: SlideSpec[]): EnforcerResult[] {
  return specs.map((spec) => {
    const violations: string[] = [];
    const html = spec.html ?? "";

    // BAN 1: Side-stripe borders (impeccable absolute ban)
    if (/border-(left|right):\s*[2-9]\d*px/.test(html) || /border-(l|r)-[2-9]/.test(html)) {
      violations.push("BANNED: side-stripe border > 1px detected. Replace with full border or background tint.");
    }

    // BAN 2: Gradient text (impeccable absolute ban)
    if (/background-clip:\s*text/.test(html) || /-webkit-background-clip:\s*text/.test(html)) {
      violations.push("BANNED: gradient text detected. Use solid color only.");
    }

    // BAN 3: Meta labels (gpt-taste ban)
    if (/SECTION\s+0?\d|QUESTION\s+0?\d|SLIDE\s+0?\d/.test(html)) {
      violations.push("BANNED: meta-label like SECTION 01 or QUESTION 05. Use descriptive labels.");
    }

    // BAN 4: Pure black or white (impeccable color rules)
    if (/#000000|#FFFFFF|#000;|#FFF;/.test(html)) {
      violations.push("WARNING: pure black/white detected. Use tinted values (#0A0A0A, #F5F5F5).");
    }

    // BAN 5: Forbidden filler words in copy (taste anti-slop)
    const copyText = JSON.stringify(spec.copy).toLowerCase();
    const fillerWords = ["elevate", "seamless", "unleash", "revolutionary", "next-gen", "empower", "transform", "streamline", "leverage", "synergy", "game-changing", "cutting-edge"];
    for (const word of fillerWords) {
      if (copyText.includes(word)) {
        violations.push(`BANNED copy word: "${word}". Use concrete, specific language.`);
      }
    }

    // BAN 6: Inter font (impeccable reflex font list)
    if (/font-family:.*Inter|'Inter'|"Inter"/.test(html)) {
      violations.push("BANNED font: Inter is on the reflex_fonts_to_reject list. Use Syne or Outfit.");
    }

    // BAN 7: Emoji (design-taste-frontend anti-emoji policy)
    if (/[\u{1F300}-\u{1F9FF}]/u.test(html)) {
      violations.push("BANNED: emojis in output. Replace with Lucide icons.");
    }

    // CHECK: Headline length (gpt-taste 2-line iron rule — proxy check on word count)
    if (spec.copy.headline && spec.copy.headline.split(" ").length > 10) {
      violations.push(`WARNING: headline "${spec.copy.headline}" may exceed 3 lines at display size. Aim for max 8 words.`);
    }

    const score = Math.max(0, 100 - violations.length * 15);
    const pass = violations.filter((v) => v.startsWith("BANNED")).length === 0;

    return {
      slide_index: spec.index,
      pass,
      violations,
      score,
    };
  });
}
