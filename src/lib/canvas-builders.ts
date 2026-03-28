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

/**
 * Extract a short metric from a value that may contain extra words.
 * "3x content output" → "3x", "+40% qualified pipeline" → "+40%", "$67K" → "$67K"
 * If the value is already short (≤ 8 chars), return as-is.
 */
function shortMetric(val: string | undefined, fallback = ""): string {
  const s = str(val, fallback);
  if (!s) return fallback;
  if (s.length <= 8) return s;
  // Try to extract a metric-like token (e.g. +40%, 3x, $67K, <30 days, 8-12%)
  const metricMatch = s.match(/^([<>]?\$?[+-]?\d[\d.,]*[%xX]?(?:\s*-\s*\d[\d.,]*[%xX]?)?(?:\s*(?:days?|mo|wks?|hrs?))?)/);
  if (metricMatch) return metricMatch[1].trim();
  // Fallback: take first word if it looks numeric
  const firstWord = s.split(/\s+/)[0];
  if (/\d/.test(firstWord)) return firstWord;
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

/**
 * Try multiple field names for a pipe-separated list, also collect numbered keys.
 * e.g. tryPipeList(fields, "points", "items", "reasons") tries each,
 * and also collects point1, point2, ... / item1, item2, ...
 */
function tryPipeList(fields: Record<string, string>, ...keys: string[]): string[] {
  // Try each key as a pipe list
  for (const key of keys) {
    const result = pipeList(fields[key]);
    if (result.length > 0) return result;
  }
  // Collect numbered keys: key1, key2, ... for each base key
  for (const key of keys) {
    const collected: string[] = [];
    for (let i = 1; i <= 20; i++) {
      const val = fields[`${key}${i}`] || fields[`${key}_${i}`];
      if (val) collected.push(str(val));
    }
    if (collected.length > 0) return collected;
  }
  return [];
}

/**
 * Try multiple field names, return first non-empty value.
 */
function tryStr(fields: Record<string, string>, fallback: string, ...keys: string[]): string {
  for (const key of keys) {
    const val = str(fields[key]);
    if (val) return val;
  }
  return fallback;
}

/**
 * Get all sections matching ANY of the given type names.
 * Models sometimes use variant names like CALL_RECAP instead of RECAP.
 */
function getSections(sections: ParsedSection[], ...types: string[]): ParsedSection[] {
  const typeSet = new Set(types.map(t => t.toUpperCase()));
  return sections.filter(s => typeSet.has(s.type));
}

/**
 * Get first section matching ANY of the given type names.
 */
function getSection(sections: ParsedSection[], ...types: string[]): Record<string, string> {
  const typeSet = new Set(types.map(t => t.toUpperCase()));
  return sections.find(s => typeSet.has(s.type))?.fields || {};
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
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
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

  // Benchmark: default to 25 (low position on gauge) if not provided
  const benchmarkVal = num(h.benchmark, 25);

  return {
    type: "lead_magnet",
    data: {
      headline: str(meta.headline) || str(h.headline) || `Growth Playbook for ${companyName}`,
      subheadline: str(meta.subheadline) || str(h.summary, ""),
      preparedFor: companyName,
      preparedBy: sellerName,
      date,
      hook: {
        metric: shortMetric(h.metric, "0%"),
        label: str(h.label, "Key Metric"),
        benchmark: benchmarkVal,
        benchmarkLabel: str(h.benchmarkLabel) || str(h.benchmark_label, "Industry Average"),
        insight: str(h.insight, ""),
      },
      quickWins: quickWins.length > 0
        ? quickWins.slice(0, 3).map(qw => ({
            title: str(qw.fields.title, "Quick Win"),
            metric: shortMetric(qw.fields.metric, "+20%"),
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
        currentValue: num(traj.currentValue) || num(traj.current_value, 30),
        currentLabel: str(traj.currentLabel) || str(traj.current_label, "Today"),
        unit: str(traj.unit, "%"),
        yAxisLabel: str(traj.yAxisLabel) || str(traj.y_axis_label, ""),
        milestoneValue: num(traj.milestoneValue) || num(traj.milestone_value, 85),
        milestoneLabel: str(traj.milestoneLabel) || str(traj.milestone_label, "Target"),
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
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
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
  const demo = getSection(sections, "DEMO");

  // Debug logging for diagnosing empty fields
  console.log(`[SalesBlueprint Builder] Sections found: ${sections.map(s => s.type).join(", ")}`);
  console.log(`[SalesBlueprint Builder] OUTCOME sections: ${outcomes.length}, fields:`, outcomes.map(o => Object.keys(o.fields)));
  console.log(`[SalesBlueprint Builder] TESTIMONIAL sections: ${testimonials.length}, fields:`, testimonials.map(t => Object.keys(t.fields)));
  console.log(`[SalesBlueprint Builder] COST_OF_INACTION fields:`, Object.keys(coi));
  console.log(`[SalesBlueprint Builder] NEXT_STEPS fields:`, Object.keys(next));
  console.log(`[SalesBlueprint Builder] APPROACH sections: ${approach.length}`);
  console.log(`[SalesBlueprint Builder] LANDSCAPE_POSITION sections: ${positions.length}`);

  const companyName = str(extractCompanyName(sections), "Prospect");

  // Benchmark: default to 25 (a low-but-visible gauge position) if not provided
  const benchmarkVal = num(sit.benchmark, 25);

  // Market insight: try multiple sources
  const marketInsight = str(meta.marketInsight) || str(meta.market_insight)
    || str(sit.marketInsight) || str(sit.market_insight, "");

  // Build demo section if DEMO section exists OR items can be inferred
  const demoItems = tryPipeList(demo, "items", "topics", "agenda");
  const demoSection = (demo.mode || demo.title || demoItems.length > 0) ? {
    mode: (str(demo.mode, "screenshare")) as "embedded" | "screenshare" | "none",
    title: str(demo.title, "Live Walkthrough"),
    items: demoItems,
  } : undefined;

  return {
    type: "sales_blueprint",
    data: {
      prospectName: companyName,
      preparedBy: sellerName,
      date,
      marketInsight,
      situation: {
        metric: shortMetric(sit.metric) || str(sit.metric, "0%"),
        label: tryStr(sit, "Key Metric", "label", "context", "description"),
        benchmark: benchmarkVal,
        benchmarkLabel: tryStr(sit, "Industry Average", "benchmarkLabel", "benchmark_label", "benchmarkContext"),
        summary: tryStr(sit, "", "summary", "insight", "detail", "description"),
      },
      opportunities: opps.length > 0
        ? opps.slice(0, 3).map(o => ({
            title: str(o.fields.title, "Opportunity"),
            insight: tryStr(o.fields, "", "insight", "description", "detail"),
            projectedImpact: shortMetric(o.fields.projectedImpact) || shortMetric(o.fields.projected_impact) || shortMetric(o.fields.impact, "+20%"),
            confidence: (str(o.fields.confidence, "medium")) as "high" | "medium" | "low",
            dataPoints: tryPipeList(o.fields, "dataPoints", "data_points", "evidence", "sources", "data"),
            icon: str(o.fields.icon, "trending-up"),
          }))
        : [],
      landscape: positions.length > 0 ? {
        title: tryStr(land, "Where You Stand", "title"),
        subtitle: tryStr(land, "", "subtitle", "description"),
        currentValue: num(land.currentValue) || num(land.current_value, 30),
        currentLabel: tryStr(land, "You today", "currentLabel", "current_label"),
        unit: str(land.unit, "%"),
        milestoneValue: num(land.milestoneValue) || num(land.milestone_value, 90),
        milestoneLabel: tryStr(land, "Industry Best", "milestoneLabel", "milestone_label"),
        positions: positions.slice(0, 3).map(pos => ({
          label: str(pos.fields.label, ""),
          title: str(pos.fields.title, ""),
          value: num(pos.fields.value, 50),
        })),
      } : undefined,
      demo: demoSection,
      approach: approach.length > 0
        ? approach.slice(0, 4).map((a, i) => ({
            step: num(a.fields.step, i + 1),
            title: str(a.fields.title, `Phase ${i + 1}`),
            description: tryStr(a.fields, "", "description", "detail"),
            duration: tryStr(a.fields, `Week ${i + 1}`, "duration", "timeline"),
          }))
        : [],
      outcomes: outcomes.slice(0, 4).map(o => ({
        icon: str(o.fields.icon, "trending-up"),
        label: tryStr(o.fields, "Result", "label", "title", "name"),
        value: shortMetric(o.fields.value) || shortMetric(o.fields.metric) || shortMetric(o.fields.result, "+20%"),
        sub: tryStr(o.fields, "", "sub", "subtitle", "detail", "description"),
      })),
      testimonials: testimonials.map(t => ({
        company: tryStr(t.fields, "Reference", "company", "name", "client"),
        metric: shortMetric(t.fields.metric) || shortMetric(t.fields.value) || shortMetric(t.fields.result, ""),
        quote: tryStr(t.fields, "", "quote", "testimonial", "text"),
        similarity: tryStr(t.fields, "", "similarity", "context", "relevance"),
      })),
      costOfInaction: coi.headline ? {
        headline: str(coi.headline),
        points: tryPipeList(coi, "points", "items", "reasons", "bullets", "point"),
      } : undefined,
      nextSteps: next.headline ? {
        headline: str(next.headline, "Proposed Next Steps"),
        deliverables: tryPipeList(next, "deliverables", "items", "actions", "steps", "deliverable"),
        timeline: tryStr(next, "2 weeks", "timeline", "timing"),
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
  // Section name fallbacks — model may use variant names
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const p = getSection(sections, "PROSPECT", "CONTACT", "CLIENT");
  const meta = getSection(sections, "POST_CALL", "POSTCALL", "META", "CONFIG");
  const recaps = getSections(sections, "RECAP", "CALL_RECAP", "CONTEXT_RECAP", "DISCUSSION", "CONTEXT", "KEY_POINT", "CALL_POINT");
  const audiences = getSections(sections, "AUDIENCE", "TARGET_AUDIENCE", "PERSONA", "TARGET", "ICP");
  const contents = getSections(sections, "CONTENT", "CONTENT_SPRINT", "CONTENT_PIECE", "POST", "ARTICLE");
  const outreaches = getSections(sections, "OUTREACH", "EMAIL", "EMAIL_SEQUENCE", "OUTREACH_EMAIL", "SEQUENCE", "FOLLOW_UP");
  const competitors = getSections(sections, "COMPETITOR", "COMPETITIVE", "COMPETITION", "COMPETITIVE_INTEL");
  const playbook = getSections(sections, "PLAYBOOK", "GROWTH_PLAYBOOK", "PHASE", "WEEK", "TIMELINE");
  const outcomes = getSections(sections, "OUTCOME", "EXPECTED_OUTCOME", "RESULT", "METRIC");
  const proofs = getSections(sections, "POST_PROOF", "PROOF", "SOCIAL_PROOF", "TESTIMONIAL", "REFERENCE");
  const quickWins = getSections(sections, "POST_QUICKWIN", "QUICKWIN", "QUICK_WIN", "ACTION");
  const cta = getSection(sections, "POST_CTA", "CTA", "CALL_TO_ACTION", "NEXT_STEP");

  const companyName = str(extractCompanyName(sections), "Prospect");

  // Debug logging for diagnosing empty fields
  console.log(`[PostCallBlueprint Builder] Sections found: ${sections.map(s => s.type).join(", ")}`);
  console.log(`[PostCallBlueprint Builder] RECAP: ${recaps.length}, AUDIENCE: ${audiences.length}, CONTENT: ${contents.length}`);
  console.log(`[PostCallBlueprint Builder] OUTREACH: ${outreaches.length}, COMPETITOR: ${competitors.length}, PLAYBOOK: ${playbook.length}`);
  console.log(`[PostCallBlueprint Builder] OUTCOME: ${outcomes.length}, POST_PROOF: ${proofs.length}, POST_QUICKWIN: ${quickWins.length}`);
  console.log(`[PostCallBlueprint Builder] POST_CTA fields:`, Object.keys(cta));

  return {
    type: "post_call_blueprint",
    data: {
      prospectName: companyName,
      preparedBy: sellerName,
      date,
      type: (str(meta.type, "service")) as "product" | "service",
      recap: recaps.map(r => ({
        label: tryStr(r.fields, "Discussion Point", "label", "title", "name"),
        detail: tryStr(r.fields, "", "detail", "description", "summary", "insight"),
      })),
      audience: audiences.map(a => ({
        title: tryStr(a.fields, "Target Persona", "title", "name", "persona"),
        description: tryStr(a.fields, "", "description", "detail", "summary"),
        channels: pipeList(a.fields.channels).length > 0
          ? pipeList(a.fields.channels)
          : [str(a.fields.channel, "LinkedIn")],
      })),
      content: contents.map(c => ({
        title: tryStr(c.fields, "Content Piece", "title", "name", "headline"),
        platform: tryStr(c.fields, "LinkedIn", "platform", "channel"),
        preview: tryStr(c.fields, "", "preview", "description", "body", "text"),
        status: (str(c.fields.status, "ready")) as "ready" | "draft",
      })),
      outreach: outreaches.map(o => ({
        day: num(o.fields.day, 0),
        subject: tryStr(o.fields, "Follow-up", "subject", "title", "headline"),
        preview: tryStr(o.fields, "", "preview", "body", "description", "text"),
      })),
      competitors: competitors.map(c => ({
        name: tryStr(c.fields, "Competitor", "name", "company", "title"),
        description: tryStr(c.fields, "", "description", "detail", "summary"),
        weakness: tryStr(c.fields, "", "weakness", "gap", "limitation"),
        yourEdge: tryStr(c.fields, "", "yourEdge", "your_edge", "edge", "advantage", "strength"),
      })),
      playbook: playbook.slice(0, 4).map((pb, i) => ({
        week: tryStr(pb.fields, `W${i + 1}`, "week", "period", "number", "phase", "w"),
        title: tryStr(pb.fields, "Phase", "title", "name", "label", "focus", "goal", "theme", "heading", "phase"),
        actions: tryPipeList(pb.fields, "actions", "items", "tasks", "action", "steps", "activities", "bullets", "deliverables"),
      })),
      outcomes: outcomes.slice(0, 4).map(o => ({
        icon: str(o.fields.icon, "trending-up"),
        label: tryStr(o.fields, "Result", "label", "title", "name"),
        value: shortMetric(o.fields.value) || shortMetric(o.fields.metric) || shortMetric(o.fields.result, "+20%"),
        sub: tryStr(o.fields, "", "sub", "subtitle", "detail", "description"),
      })),
      proof: proofs.map(pr => ({
        company: tryStr(pr.fields, "Reference", "company", "name", "client"),
        metric: shortMetric(pr.fields.metric) || shortMetric(pr.fields.value, ""),
        quote: tryStr(pr.fields, "", "quote", "testimonial", "text"),
      })),
      quickWins: quickWins.slice(0, 3).map(qw => ({
        title: tryStr(qw.fields, "Quick Win", "title", "name"),
        description: tryStr(qw.fields, "", "description", "detail", "summary"),
        effort: str(qw.fields.effort, "30 min"),
      })),
      cta: {
        label: tryStr(cta, "Get Started", "label", "title", "text", "heading", "button", "cta", "cta_label"),
        sublabel: tryStr(cta, "", "sublabel", "subtitle", "description", "note", "detail", "subtext", "body"),
        href: tryStr(cta, "#", "href", "url", "link", "action_url"),
      },
    },
  };
}
