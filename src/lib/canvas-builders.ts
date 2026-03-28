/**
 * Canvas Builders — parse tagged skill output and build exact canvas JSON.
 *
 * Skills return structured text in tagged format:
 *   [SECTION_TYPE]
 *   key = value
 *   key = value
 *
 * Builders take parsed sections and construct the exact JSON structure
 * that canvas components expect. No LLM involved in structure generation.
 */

// ─── Parser ────────────────────────────────────────────────────────────────

export interface ParsedSection {
  type: string;
  fields: Record<string, string>;
}

export function parseSections(text: string): ParsedSection[] {
  const sections: ParsedSection[] = [];
  let current: ParsedSection | null = null;
  let lastKey = "";

  for (const rawLine of text.split("\n")) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed === "---") continue;

    // Section header: [SECTION_TYPE]
    const headerMatch = trimmed.match(/^\[([A-Z_]+)\]$/i);
    if (headerMatch) {
      if (current) sections.push(current);
      current = { type: headerMatch[1].toUpperCase(), fields: {} };
      lastKey = "";
      continue;
    }

    if (!current) continue;

    // key = value (key can be camelCase or snake_case)
    const kvMatch = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=\s*(.*)$/);
    if (kvMatch) {
      lastKey = kvMatch[1];
      current.fields[lastKey] = kvMatch[2].trim();
    } else if (lastKey) {
      // Continuation of previous value (multi-line)
      current.fields[lastKey] += " " + trimmed;
    }
  }

  if (current) sections.push(current);
  return sections;
}

// ─── Helpers ───────────────────────────────────────────────────────────────

function str(val: string | undefined, fallback = ""): string {
  let s = val?.trim() || fallback;
  // Sanitize em dashes and smart quotes
  s = s.replace(/\u2014/g, " - ").replace(/\u2013/g, " - ");
  s = s.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
  // Also catch the ASCII em dash pattern " — "
  s = s.replace(/ — /g, " - ");
  return s;
}

function num(val: string | undefined, fallback = 0): number {
  if (!val) return fallback;
  const n = parseFloat(val.replace(/[^0-9.\-]/g, ""));
  return isNaN(n) ? fallback : n;
}

function pipeList(val: string | undefined): string[] {
  if (!val) return [];
  return val.split("|").map(s => str(s)).filter(Boolean);
}

function getSections(sections: ParsedSection[], type: string): ParsedSection[] {
  return sections.filter(s => s.type === type);
}

function getSection(sections: ParsedSection[], type: string): Record<string, string> {
  return sections.find(s => s.type === type)?.fields || {};
}

/**
 * Extract company name from sections — tries multiple section types and field names.
 * Falls back to scanning all sections for any company-like field.
 */
function extractCompanyName(sections: ParsedSection[]): string {
  const p = getSection(sections, "PROSPECT");

  // Try common field names in PROSPECT section
  const fromProspect = p.company || p.companyName || p.company_name || p.organization || p.org;
  if (fromProspect) return fromProspect.trim();

  // Try the prospect name (sometimes skill puts company name here)
  if (p.name && !p.name.includes(" ")) return p.name.trim(); // single word = likely company

  // Scan other sections for prospectName / company references
  for (const section of sections) {
    const val = section.fields.prospectName || section.fields.prospect_name || section.fields.companyName || section.fields.company_name;
    if (val) return val.trim();
  }

  // Last resort: if PROSPECT has a name field with multiple words, use it
  if (p.name) return p.name.trim();

  return "Prospect";
}

// ─── Lead Magnet Builder ───────────────────────────────────────────────────

export function buildLeadMagnet(
  sections: ParsedSection[],
  sellerName: string,
  date: string,
): Record<string, unknown> {
  const p = getSection(sections, "PROSPECT");
  const h = getSection(sections, "HOOK");
  const quickWins = getSections(sections, "QUICKWIN");
  const traj = getSection(sections, "GROWTH_TRAJECTORY");
  const phases = getSections(sections, "GROWTH_PHASE");
  const steps = getSections(sections, "PROCESS");
  const proof = getSection(sections, "PROOF");
  const cta = getSection(sections, "CTA");
  const meta = getSection(sections, "LEAD_MAGNET");

  const companyName = str(extractCompanyName(sections), "Prospect");

  return {
    type: "lead_magnet",
    data: {
      headline: str(meta.headline) || str(h.headline) || `Growth Playbook for ${companyName}`,
      subheadline: str(meta.subheadline) || str(h.summary, ""),
      preparedFor: companyName,
      preparedBy: sellerName,
      date,
      hook: {
        metric: str(h.metric, "0%"),
        label: str(h.label, "Key Metric"),
        benchmark: num(h.benchmark),
        benchmarkLabel: str(h.benchmarkLabel, "Industry Average"),
        insight: str(h.insight, ""),
      },
      quickWins: quickWins.length > 0
        ? quickWins.map(qw => ({
            title: str(qw.fields.title, "Quick Win"),
            metric: str(qw.fields.metric, "+20%"),
            description: str(qw.fields.description, ""),
            icon: str(qw.fields.icon, "zap"),
            impact: num(qw.fields.impact, 70),
          }))
        : [
            { title: "Optimization Opportunity", metric: "+25%", description: "Based on research findings", icon: "zap", impact: 75 },
          ],
      impact: phases.length > 0 ? {
        title: str(traj.title, "Growth Trajectory"),
        subtitle: str(traj.subtitle, ""),
        currentValue: num(traj.currentValue, 30),
        currentLabel: str(traj.currentLabel, "Today"),
        unit: str(traj.unit, "%"),
        yAxisLabel: str(traj.yAxisLabel, ""),
        milestoneValue: num(traj.milestoneValue, 85),
        milestoneLabel: str(traj.milestoneLabel, "Target"),
        phases: phases.map(ph => ({
          label: str(ph.fields.label, ""),
          title: str(ph.fields.title, ""),
          value: num(ph.fields.value, 50),
        })),
      } : undefined,
      process: steps.length > 0
        ? steps.map((s, i) => ({
            step: num(s.fields.step, i + 1),
            title: str(s.fields.title, `Step ${i + 1}`),
            description: str(s.fields.description, ""),
            status: (str(s.fields.status, "planned")) as "ready" | "in-progress" | "planned",
          }))
        : [],
      proof: proof.metric ? {
        metric: str(proof.metric),
        context: str(proof.context, ""),
        detail: str(proof.detail, ""),
      } : undefined,
      cta: {
        label: str(cta.label, "Book a Call"),
        url: str(cta.url, "#"),
        note: str(cta.note, "No commitment required"),
      },
    },
  };
}

// ─── Sales Blueprint Builder ───────────────────────────────────────────────

export function buildSalesBlueprint(
  sections: ParsedSection[],
  sellerName: string,
  date: string,
): Record<string, unknown> {
  const p = getSection(sections, "PROSPECT");
  const sit = getSection(sections, "SITUATION");
  const opps = getSections(sections, "OPPORTUNITY");
  const land = getSection(sections, "LANDSCAPE");
  const positions = getSections(sections, "LANDSCAPE_POSITION");
  const approach = getSections(sections, "APPROACH");
  const outcomes = getSections(sections, "OUTCOME");
  const testimonials = getSections(sections, "TESTIMONIAL");
  const coi = getSection(sections, "COST_OF_INACTION");
  const next = getSection(sections, "NEXT_STEPS");
  const meta = getSection(sections, "SALES_BLUEPRINT");

  const companyName = str(extractCompanyName(sections), "Prospect");

  return {
    type: "sales_blueprint",
    data: {
      prospectName: companyName,
      preparedBy: sellerName,
      date,
      marketInsight: str(meta.marketInsight) || str(sit.marketInsight, ""),
      situation: {
        metric: str(sit.metric, "0%"),
        label: str(sit.label, "Key Metric"),
        benchmark: num(sit.benchmark),
        benchmarkLabel: str(sit.benchmarkLabel, "Industry Average"),
        summary: str(sit.summary, ""),
      },
      opportunities: opps.length > 0
        ? opps.map(o => ({
            title: str(o.fields.title, "Opportunity"),
            insight: str(o.fields.insight, ""),
            projectedImpact: str(o.fields.projectedImpact) || str(o.fields.impact, "+20%"),
            confidence: (str(o.fields.confidence, "medium")) as "high" | "medium" | "low",
            dataPoints: pipeList(o.fields.dataPoints),
            icon: str(o.fields.icon, "trending-up"),
          }))
        : [],
      landscape: positions.length > 0 ? {
        title: str(land.title, "Where You Stand"),
        subtitle: str(land.subtitle, ""),
        currentValue: num(land.currentValue, 30),
        currentLabel: str(land.currentLabel, "You today"),
        unit: str(land.unit, "%"),
        milestoneValue: num(land.milestoneValue, 90),
        milestoneLabel: str(land.milestoneLabel, "Industry Best"),
        positions: positions.map(pos => ({
          label: str(pos.fields.label, ""),
          title: str(pos.fields.title, ""),
          value: num(pos.fields.value, 50),
        })),
      } : undefined,
      approach: approach.length > 0
        ? approach.map((a, i) => ({
            step: num(a.fields.step, i + 1),
            title: str(a.fields.title, `Phase ${i + 1}`),
            description: str(a.fields.description, ""),
            duration: str(a.fields.duration, `Week ${i + 1}`),
          }))
        : [],
      outcomes: outcomes.map(o => ({
        icon: str(o.fields.icon, "trending-up"),
        label: str(o.fields.label, "Result"),
        value: str(o.fields.value, "+20%"),
        sub: str(o.fields.sub, ""),
      })),
      testimonials: testimonials.map(t => ({
        company: str(t.fields.company, "Reference"),
        metric: str(t.fields.metric, ""),
        quote: str(t.fields.quote, ""),
        similarity: str(t.fields.similarity, ""),
      })),
      costOfInaction: coi.headline ? {
        headline: str(coi.headline),
        points: pipeList(coi.points),
      } : undefined,
      nextSteps: next.headline ? {
        headline: str(next.headline, "Proposed Next Steps"),
        deliverables: pipeList(next.deliverables),
        timeline: str(next.timeline, "2 weeks"),
        note: str(next.note, ""),
      } : undefined,
    },
  };
}

// ─── Post-Call Blueprint Builder ───────────────────────────────────────────

export function buildPostCallBlueprint(
  sections: ParsedSection[],
  sellerName: string,
  date: string,
): Record<string, unknown> {
  const p = getSection(sections, "PROSPECT");
  const meta = getSection(sections, "POST_CALL");
  const recaps = getSections(sections, "RECAP");
  const audiences = getSections(sections, "AUDIENCE");
  const contents = getSections(sections, "CONTENT");
  const outreaches = getSections(sections, "OUTREACH");
  const competitors = getSections(sections, "COMPETITOR");
  const playbook = getSections(sections, "PLAYBOOK");
  const outcomes = getSections(sections, "OUTCOME");
  const proofs = getSections(sections, "POST_PROOF");
  const quickWins = getSections(sections, "POST_QUICKWIN");
  const cta = getSection(sections, "POST_CTA");

  const companyName = str(extractCompanyName(sections), "Prospect");

  return {
    type: "post_call_blueprint",
    data: {
      prospectName: companyName,
      preparedBy: sellerName,
      date,
      type: (str(meta.type, "service")) as "product" | "service",
      recap: recaps.map(r => ({
        label: str(r.fields.label, "Discussion Point"),
        detail: str(r.fields.detail, ""),
      })),
      audience: audiences.map(a => ({
        title: str(a.fields.title, "Target Persona"),
        description: str(a.fields.description, ""),
        channels: pipeList(a.fields.channels).length > 0
          ? pipeList(a.fields.channels)
          : [str(a.fields.channel, "LinkedIn")],
      })),
      content: contents.map(c => ({
        title: str(c.fields.title, "Content Piece"),
        platform: str(c.fields.platform, "LinkedIn"),
        preview: str(c.fields.preview, ""),
        status: (str(c.fields.status, "ready")) as "ready" | "draft",
      })),
      outreach: outreaches.map(o => ({
        day: num(o.fields.day, 0),
        subject: str(o.fields.subject, "Follow-up"),
        preview: str(o.fields.preview, ""),
      })),
      competitors: competitors.map(c => ({
        name: str(c.fields.name, "Competitor"),
        description: str(c.fields.description, ""),
        weakness: str(c.fields.weakness, ""),
        yourEdge: str(c.fields.yourEdge) || str(c.fields.your_edge, ""),
      })),
      playbook: playbook.map(pb => ({
        week: str(pb.fields.week, "W1"),
        title: str(pb.fields.title, "Phase"),
        actions: pipeList(pb.fields.actions),
      })),
      outcomes: outcomes.map(o => ({
        icon: str(o.fields.icon, "trending-up"),
        label: str(o.fields.label, "Result"),
        value: str(o.fields.value, "+20%"),
        sub: str(o.fields.sub, ""),
      })),
      proof: proofs.map(pr => ({
        company: str(pr.fields.company, "Reference"),
        metric: str(pr.fields.metric, ""),
        quote: str(pr.fields.quote, ""),
      })),
      quickWins: quickWins.map(qw => ({
        title: str(qw.fields.title, "Quick Win"),
        description: str(qw.fields.description, ""),
        effort: str(qw.fields.effort, "30 min"),
      })),
      cta: {
        label: str(cta.label, "Get Started"),
        sublabel: str(cta.sublabel, ""),
        href: str(cta.href, "#"),
      },
    },
  };
}
