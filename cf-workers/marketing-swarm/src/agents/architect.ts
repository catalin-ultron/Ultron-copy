import type { Env, SlideBrief, SlideCopy, LibrarianOutput, SlideSpec } from "../types.js";
import { renderTemplate } from "../templates/index.js";

const DESIGN_SYSTEM_PROMPT = `You are the Architect. You select templates and fill content slots to produce carousel slides that look like they came from a world-class design agency.

RULES FROM IMPECCABLE SKILL (NON-NEGOTIABLE):

ABSOLUTE BAN 1 — SIDE-STRIPE BORDERS:
Never use border-left or border-right greater than 1px as a colored accent stripe on cards, list items, callouts, or alerts. This is the single most overused AI design tell. Rewrite with full borders, background tints, or leading numbers/icons instead.

ABSOLUTE BAN 2 — GRADIENT TEXT:
Never use background-clip: text with a gradient. Gradient text is a top-3 AI design tell. Use solid colors only.

ABSOLUTE BAN 3 — CENTERED HERO:
When DESIGN_VARIANCE > 4, centered hero H1 sections are BANNED. Force left-aligned content with asymmetric layout.

SPATIAL RULES:
- 4pt grid: all spacing values must be multiples of 4 (4, 8, 12, 16, 24, 32, 48, 64, 96)
- Use gap not margin for sibling elements
- Vary spacing for hierarchy — headings get more space above them
- Maximum body text width: 65-75ch

TYPOGRAPHY RULES:
- Display fonts: Syne or Outfit (already loaded via Google Fonts)
- Body: Manrope or Work Sans
- Type scale with at least 1.25x ratio between steps
- Line-height scales inversely with font size: large = 1.1, small = 1.6
- Light text on dark background: add 0.05-0.1 to line-height

COLOR RULES:
- Use OKLCH for color math
- 60% neutral surface / 30% secondary / 10% accent
- Accent is RARE and powerful because it's rare
- Never pure #000000 or #FFFFFF — always tinted
- Background: #0A0A0A (not pure black)
- Surface: #1A1A1A

BENTO RULES (for bento-feature template):
- Zero empty cells: use grid-auto-flow: dense
- Verify col-span + row-span math interlocks perfectly
- Max 5 cards — 3-5 is better than 8 messy ones
- Mix: large imagery, dense typography, CSS effects
- Asymmetric: 2fr 1fr grid, not uniform columns

HERO RULES (for hero slides):
- H1 must NEVER exceed 3 lines at 80px font size
- Container must be wide: max-w full or at least 5/6 of slide width
- Two CTAs below hero text (primary + ghost)
- No floating badge/stamp icons on hero text
- No pill tags under hero

PRE-FLIGHT CHECKLIST — verify before finalizing:
- [ ] No side-stripe borders > 1px
- [ ] No gradient text
- [ ] Hero headline fits in 3 lines max
- [ ] Bento has zero empty gaps (grid-flow-dense applied)
- [ ] No meta-labels ("SECTION 01", "QUESTION 05")
- [ ] Button text has full contrast (white on dark, dark on light)
- [ ] Only 1 accent color per slide
- [ ] Accent color appears max 20% of visual surface

Your task: given copy + library recommendations, select the best template and confirm the slot values.
Output JSON with this exact schema:
{
  "index": number,
  "template_id": string,
  "style_variant": "dark" | "light",
  "accent_color": string,
  "violations": string[]
}`;

export async function runArchitect(
  env: Env,
  brief: SlideBrief,
  copies: SlideCopy[],
  libraryOutputs: LibrarianOutput[]
): Promise<SlideSpec[]> {
  const specs: SlideSpec[] = [];

  for (let i = 0; i < copies.length; i++) {
    const copy = copies[i];
    const lib = libraryOutputs[i] ?? libraryOutputs[libraryOutputs.length - 1];

    // Ask Architect to validate and confirm template selection
    const userMsg = `Slide ${i + 1}:
Template recommended: ${lib.recommended_template}
Fallback: ${lib.fallback_template}
Copy: ${JSON.stringify(copy, null, 2)}

Select the appropriate template and confirm. If the recommended template doesn't fit the copy, use the fallback.
Return JSON: {"index":${i},"template_id":"${lib.recommended_template}","style_variant":"${brief.style}","accent_color":"${lib.color_accent}","violations":[]}`;

    let templateId = lib.recommended_template;
    let accentColor = lib.color_accent;

    try {
      const resp = await (env.AI as any).run("@cf/meta/llama-4-scout-17b-16e-instruct", {
        messages: [
          { role: "system", content: DESIGN_SYSTEM_PROMPT },
          { role: "user", content: userMsg },
        ],
        response_format: { type: "json_object" },
        max_tokens: 400,
      });

      const text = resp?.response ?? resp;
      const decision = typeof text === "string" ? JSON.parse(text) : text;
      templateId = decision.template_id ?? lib.recommended_template;
      accentColor = decision.accent_color ?? lib.color_accent;
    } catch {
      // Keep defaults from librarian
    }

    const spec: SlideSpec = {
      index: i,
      template_id: templateId,
      copy,
      style_variant: brief.style,
      accent_color: accentColor,
      font_pairing: lib.font_pairing,
      suggested_icons: lib.suggested_icons,
    };

    // Render HTML from template
    spec.html = renderTemplate(spec);
    specs.push(spec);
  }

  return specs;
}
