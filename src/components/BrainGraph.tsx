"use client";

import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import {
  Search, Plus, Upload, ChevronRight, ChevronDown,
  Brain, Sparkles, FileText, MessageSquare, X, Maximize2, Minimize2,
} from "lucide-react";

// Dynamic import to avoid SSR issues with canvas
const ForceGraph2D = dynamic(() => import("react-force-graph-2d"), { ssr: false });

// ── Types ──────────────────────────────────────────────────────────────────

interface BrainNode {
  id: string;
  label: string;
  category: string;
  layer: "l1" | "l2";
  type: "knowledge" | "conversation" | "note" | "file";
  tags: string[];
  size: number; // node radius
  color: string;
  x?: number;
  y?: number;
}

interface BrainLink {
  source: string;
  target: string;
  strength: number;
}

interface GraphData {
  nodes: BrainNode[];
  links: BrainLink[];
}

// ── Category Colors ────────────────────────────────────────────────────────

const CATEGORY_COLORS: Record<string, string> = {
  sales: "#E74C3C",          // red
  marketing: "#F39C12",      // amber
  operations: "#3498DB",     // blue
  finance: "#2ECC71",        // green
  fundraising: "#9B59B6",    // purple
  automation: "#1ABC9C",     // teal
  "product-design": "#E67E22", // orange
  leadership: "#EC407A",     // pink
  // L2 user types
  conversation: "#60A5FA",   // light blue
  note: "#34D399",           // emerald
  file: "#FBBF24",           // yellow
};

const CATEGORIES = [
  { id: "sales", label: "Sales", icon: "🎯" },
  { id: "marketing", label: "Marketing", icon: "📣" },
  { id: "operations", label: "Operations", icon: "⚙️" },
  { id: "finance", label: "Finance", icon: "💰" },
  { id: "fundraising", label: "Fundraising", icon: "🚀" },
  { id: "automation", label: "Automation", icon: "🤖" },
  { id: "product-design", label: "Product Design", icon: "🎨" },
  { id: "leadership", label: "Leadership", icon: "👑" },
];

// ── Mock Data Generator ────────────────────────────────────────────────────

function generateMockBrainData(): GraphData {
  const nodes: BrainNode[] = [];
  const links: BrainLink[] = [];

  // Subcategories for dense clustering
  const subcategories: Record<string, string[]> = {
    sales: [
      "cold-outreach", "email-templates", "linkedin-outreach", "follow-up-sequences",
      "personalization", "objection-handling", "price-objections", "timing-objections",
      "competitor-objections", "authority-objections", "discovery-calls", "qualification",
      "bant-vs-meddic", "pain-point-mapping", "closing-techniques", "urgency-tactics",
      "trial-closes", "negotiation-plays", "pipeline-management", "lead-scoring",
      "deal-velocity", "forecasting", "crm-best-practices", "social-selling",
      "referral-strategies", "account-mapping", "value-propositions", "demo-techniques",
      "proposal-writing", "contract-negotiation", "territory-planning", "quota-management",
      "sales-enablement", "buyer-personas", "champion-building", "multi-threading",
      "enterprise-sales-cycles", "proof-of-concept", "roi-calculators", "case-studies",
      "win-loss-analysis", "sales-methodology", "spin-selling", "challenger-sale",
      "sandler-method", "gap-selling", "command-of-message", "mutual-action-plans",
      "sales-compensation", "sdr-playbook", "ae-playbook", "renewals-strategy",
    ],
    marketing: [
      "content-strategy", "copywriting-frameworks", "aida-model", "pas-framework",
      "headline-formulas", "social-media-playbooks", "instagram-growth", "linkedin-strategy",
      "twitter-engagement", "tiktok-marketing", "seo-fundamentals", "keyword-research",
      "on-page-seo", "link-building", "email-marketing", "newsletter-growth",
      "drip-campaigns", "ab-testing", "conversion-optimization", "landing-pages",
      "brand-positioning", "competitor-analysis", "market-research", "influencer-marketing",
      "paid-advertising", "google-ads", "meta-ads", "retargeting",
      "content-distribution", "thought-leadership", "podcast-marketing", "webinar-funnels",
      "community-building", "viral-loops", "referral-programs", "product-led-growth",
      "demand-generation", "account-based-marketing", "intent-data", "lead-magnets",
      "marketing-attribution", "funnel-analytics", "cohort-analysis", "customer-acquisition-cost",
      "lifetime-value", "brand-storytelling", "visual-content", "video-marketing",
      "ugc-strategy", "affiliate-marketing", "press-releases", "media-outreach",
    ],
    operations: [
      "project-management", "agile-methodology", "scrum-framework", "kanban-systems",
      "okr-framework", "kpi-tracking", "process-automation", "workflow-design",
      "team-productivity", "meeting-frameworks", "async-communication", "documentation",
      "sop-creation", "quality-assurance", "vendor-management", "supply-chain",
      "inventory-management", "logistics", "resource-allocation", "capacity-planning",
      "incident-management", "post-mortems", "runbook-creation", "service-level-agreements",
      "change-management-ops", "compliance-frameworks", "risk-assessment", "business-continuity",
      "data-governance", "security-protocols", "access-management", "audit-trails",
      "performance-monitoring", "cost-optimization", "infrastructure-planning", "scaling-operations",
      "customer-support-ops", "ticket-management", "knowledge-base-design", "onboarding-systems",
    ],
    finance: [
      "financial-modeling", "unit-economics", "pricing-strategies", "revenue-models",
      "cash-flow-management", "budgeting", "financial-forecasting", "tax-planning",
      "expense-optimization", "payment-processing", "invoicing", "accounts-receivable",
      "profit-margins", "break-even-analysis", "valuation-methods", "cap-table",
      "financial-reporting", "balance-sheet-analysis", "income-statement", "cash-flow-statement",
      "working-capital", "debt-management", "equity-financing", "convertible-notes",
      "safe-agreements", "revenue-recognition", "deferred-revenue", "mrr-calculation",
      "arr-tracking", "churn-rate-analysis", "expansion-revenue", "net-dollar-retention",
      "payroll-management", "benefits-administration", "stock-options", "409a-valuation",
      "transfer-pricing", "international-taxation", "audit-preparation", "financial-compliance",
    ],
    fundraising: [
      "pitch-deck-structure", "investor-outreach", "term-sheets", "due-diligence",
      "pre-seed-strategy", "seed-round", "series-a-prep", "venture-capital",
      "angel-investors", "crowdfunding", "revenue-based-financing", "grants",
      "investor-relations", "board-management", "exit-strategies", "ipo-readiness",
      "fundraising-timeline", "warm-introductions", "cold-investor-emails", "data-room-setup",
      "financial-projections", "market-sizing", "tam-sam-som", "competitive-landscape",
      "founder-story", "traction-metrics", "unit-economics-pitch", "cap-table-management",
      "post-money-valuation", "pre-money-valuation", "dilution-modeling", "pro-rata-rights",
      "bridge-rounds", "extension-rounds", "secondary-sales", "spv-structure",
      "venture-debt", "strategic-investors", "corporate-vc", "accelerator-programs",
    ],
    automation: [
      "workflow-automation", "zapier-integrations", "n8n-workflows", "api-integrations",
      "chatbot-design", "ai-agents", "data-pipelines", "etl-processes",
      "scheduling-automation", "email-automation", "crm-automation", "reporting-automation",
      "no-code-tools", "low-code-platforms", "webhook-design", "event-driven-architecture",
      "robotic-process-automation", "document-processing", "ocr-automation", "form-automation",
      "notification-systems", "alert-pipelines", "monitoring-automation", "log-analysis",
      "ci-cd-pipelines", "deployment-automation", "infrastructure-as-code", "terraform",
      "docker-orchestration", "kubernetes-basics", "serverless-functions", "edge-computing",
      "ai-workflow-orchestration", "prompt-engineering", "llm-fine-tuning", "rag-systems",
      "vector-databases", "embedding-pipelines", "model-evaluation", "ai-safety-guardrails",
    ],
    "product-design": [
      "user-research", "persona-creation", "journey-mapping", "wireframing",
      "prototyping", "usability-testing", "design-systems", "component-libraries",
      "color-theory", "typography", "layout-principles", "responsive-design",
      "accessibility", "micro-interactions", "onboarding-flows", "feature-prioritization",
      "design-sprints", "design-thinking", "jobs-to-be-done", "outcome-driven-innovation",
      "information-architecture", "navigation-patterns", "search-ux", "filter-ux",
      "mobile-first-design", "progressive-disclosure", "empty-states", "error-handling-ux",
      "loading-states", "skeleton-screens", "animation-principles", "motion-design",
      "dark-mode-design", "theming-systems", "icon-design", "illustration-style",
      "data-visualization", "dashboard-design", "table-design", "chart-best-practices",
    ],
    leadership: [
      "team-building", "hiring-frameworks", "interview-techniques", "onboarding-programs",
      "performance-reviews", "feedback-culture", "conflict-resolution", "delegation",
      "decision-making", "strategic-planning", "vision-setting", "culture-building",
      "remote-team-management", "cross-functional-leadership", "executive-communication",
      "change-management", "coaching-skills", "mentorship-programs", "succession-planning",
      "diversity-inclusion", "psychological-safety", "team-motivation", "recognition-systems",
      "goal-alignment", "one-on-ones", "skip-levels", "all-hands-meetings",
      "crisis-leadership", "stakeholder-management", "board-communication", "investor-updates",
      "founder-mental-health", "work-life-balance", "time-management", "energy-management",
      "public-speaking", "thought-leadership-building", "personal-branding", "networking-strategy",
    ],
  };

  // Generate L1 nodes (shared brain)
  let nodeIndex = 0;
  for (const [category, subs] of Object.entries(subcategories)) {
    // Category hub node (larger)
    const hubId = `l1-hub-${category}`;
    nodes.push({
      id: hubId,
      label: category.replace("-", " "),
      category,
      layer: "l1",
      type: "knowledge",
      tags: [category],
      size: 6,
      color: CATEGORY_COLORS[category] || "#888",
    });

    // Sub-topic nodes
    for (const sub of subs) {
      const nodeId = `l1-${category}-${nodeIndex++}`;
      nodes.push({
        id: nodeId,
        label: sub.replace(/-/g, " "),
        category,
        layer: "l1",
        type: "knowledge",
        tags: [category, sub],
        size: 1.5 + Math.random() * 2.5,
        color: CATEGORY_COLORS[category] || "#888",
      });

      // Link to hub
      links.push({ source: hubId, target: nodeId, strength: 0.6 + Math.random() * 0.4 });

      // Random cross-links within same category
      const sameCatNodes = nodes.filter(n => n.category === category && n.id !== nodeId && n.id !== hubId);
      for (const other of sameCatNodes) {
        if (Math.random() < 0.2) {
          links.push({ source: nodeId, target: other.id, strength: 0.2 + Math.random() * 0.3 });
        }
      }
    }
  }

  // Add detail/chunk nodes for density — small satellite nodes orbiting subcategories
  const allSubNodes = nodes.filter(n => n.layer === "l1" && !n.id.includes("hub"));
  const detailSuffixes = [
    "tip", "insight", "tactic", "example", "template", "metric", "framework",
    "checklist", "guide", "playbook", "strategy", "benchmark", "case study",
    "best practice", "workflow", "process", "model", "analysis",
  ];
  for (const subNode of allSubNodes) {
    // Each subcategory gets 1-3 tiny detail nodes for good density
    const numDetails = 1 + Math.floor(Math.random() * 3);
    for (let d = 0; d < numDetails; d++) {
      const detailId = `l1-detail-${nodeIndex++}`;
      nodes.push({
        id: detailId,
        label: `${subNode.label} ${detailSuffixes[Math.floor(Math.random() * detailSuffixes.length)]}`,
        category: subNode.category,
        layer: "l1",
        type: "knowledge",
        tags: subNode.tags,
        size: 0.6 + Math.random() * 1.0,
        color: subNode.color,
      });
      links.push({ source: subNode.id, target: detailId, strength: 0.4 + Math.random() * 0.4 });
      // Some detail nodes link to other nearby detail nodes
      if (Math.random() < 0.3) {
        const nearbyDetails = nodes.filter(n => n.id.startsWith("l1-detail-") && n.category === subNode.category && n.id !== detailId);
        if (nearbyDetails.length > 0) {
          const target = nearbyDetails[Math.floor(Math.random() * nearbyDetails.length)];
          links.push({ source: detailId, target: target.id, strength: 0.15 + Math.random() * 0.2 });
        }
      }
    }
  }

  // Cross-category links (semantic relationships)
  // Cross-category links — every pair gets some connections
  const allCats = Object.keys(subcategories);
  for (let i = 0; i < allCats.length; i++) {
    for (let j = i + 1; j < allCats.length; j++) {
      const catA = allCats[i];
      const catB = allCats[j];
      const nodesA = nodes.filter(n => n.category === catA && n.id.startsWith("l1-") && !n.id.includes("hub"));
      const nodesB = nodes.filter(n => n.category === catB && n.id.startsWith("l1-") && !n.id.includes("hub"));
      // 6-14 cross-links per category pair for dense web effect
      const numLinks = 6 + Math.floor(Math.random() * 9);
      for (let k = 0; k < numLinks && nodesA.length > 0 && nodesB.length > 0; k++) {
        const a = nodesA[Math.floor(Math.random() * nodesA.length)];
        const b = nodesB[Math.floor(Math.random() * nodesB.length)];
        links.push({ source: a.id, target: b.id, strength: 0.08 + Math.random() * 0.15 });
      }
    }
  }

  // Generate L2 nodes (user's personal memories)
  const l2Conversations = [
    "Acme Corp deal strategy", "Q1 revenue planning", "Cold outreach campaign results",
    "Product roadmap discussion", "Hiring plan for Q2", "Investor update call",
    "Marketing budget review", "Customer churn analysis", "Pricing model iteration",
    "Team standup notes", "Partnership exploration", "Content calendar planning",
    "Sales pipeline review", "Competitive intelligence", "Feature prioritization",
    "Board deck preparation", "User feedback synthesis", "Growth experiments",
    "Customer onboarding optimization", "Retention strategy brainstorm", "Quarterly OKR review",
    "Competitor teardown session", "Brand voice workshop", "Pricing A/B test results",
    "Engineering sprint planning", "Design review feedback", "GTM strategy discussion",
    "Channel partner evaluation", "International expansion plan", "Compliance audit prep",
    "Tech stack migration plan", "API integration roadmap", "Support ticket analysis",
    "NPS survey deep dive", "Churn prediction modeling", "Revenue forecast update",
    "Investor Q&A preparation", "Advisory board meeting", "Product demo feedback",
  ];

  const l2Notes = [
    "My sales playbook", "Competitor pricing notes", "Meeting with Alex Estner",
    "Industry trends 2026", "Customer interviews summary", "Campaign ideas",
    "Revenue targets", "Tech stack decisions", "Hiring criteria",
    "Onboarding checklist", "KPI dashboard requirements", "Culture manifesto draft",
    "Partnership framework", "Pricing tiers breakdown", "Customer segmentation model",
    "Email sequence templates", "Landing page wireframes", "Investor deck notes",
    "Market sizing research", "Product-market fit metrics", "Growth model assumptions",
  ];

  for (let i = 0; i < l2Conversations.length; i++) {
    const nodeId = `l2-conv-${i}`;
    nodes.push({
      id: nodeId,
      label: l2Conversations[i],
      category: "conversation",
      layer: "l2",
      type: "conversation",
      tags: ["conversation"],
      size: 1.5 + Math.random() * 2,
      color: CATEGORY_COLORS.conversation,
    });

    // Link to 1-3 random L1 nodes (semantic connections)
    const l1Nodes = nodes.filter(n => n.layer === "l1" && !n.id.includes("hub"));
    for (let j = 0; j < 1 + Math.floor(Math.random() * 3); j++) {
      const target = l1Nodes[Math.floor(Math.random() * l1Nodes.length)];
      if (target) {
        links.push({ source: nodeId, target: target.id, strength: 0.15 + Math.random() * 0.2 });
      }
    }
  }

  for (let i = 0; i < l2Notes.length; i++) {
    const nodeId = `l2-note-${i}`;
    nodes.push({
      id: nodeId,
      label: l2Notes[i],
      category: "note",
      layer: "l2",
      type: "note",
      tags: ["note"],
      size: 1.5 + Math.random() * 1.5,
      color: CATEGORY_COLORS.note,
    });

    // Link to 1-2 random L1 nodes
    const l1Nodes = nodes.filter(n => n.layer === "l1" && !n.id.includes("hub"));
    for (let j = 0; j < 1 + Math.floor(Math.random() * 2); j++) {
      const target = l1Nodes[Math.floor(Math.random() * l1Nodes.length)];
      if (target) {
        links.push({ source: nodeId, target: target.id, strength: 0.1 + Math.random() * 0.15 });
      }
    }
  }

  return { nodes, links };
}

// ── Component ──────────────────────────────────────────────────────────────

export default function BrainGraph() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [hoveredNode, setHoveredNode] = useState<BrainNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<BrainNode | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedCategories, setExpandedCategories] = useState<Set<string>>(new Set());
  const [showL1, setShowL1] = useState(true);
  const [showL2, setShowL2] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef = useRef<any>(null);

  // Generate mock data on mount
  useEffect(() => {
    setGraphData(generateMockBrainData());
  }, []);

  // Keep simulation alive — gentle continuous movement like Obsidian
  useEffect(() => {
    const interval = setInterval(() => {
      if (graphRef.current) {
        const engine = graphRef.current;
        // Gently reheat the simulation so nodes keep floating
        if (engine.d3ReheatSimulation) {
          engine.d3ReheatSimulation();
        }
      }
    }, 3000); // reheat every 3s for smooth perpetual drift
    return () => clearInterval(interval);
  }, []);

  // Tune d3-force after mount for better clustering
  useEffect(() => {
    const t = setTimeout(() => {
      if (graphRef.current) {
        const fg = graphRef.current;
        // Stronger charge keeps nodes apart while clusters stay tight
        fg.d3Force?.("charge")?.strength?.(-18)?.distanceMax?.(200);
        // Tighter link distance for clustering
        fg.d3Force?.("link")?.distance?.((link: BrainLink) => {
          if (typeof link.source === "string" || typeof link.target === "string") return 30;
          const src = link.source as unknown as BrainNode;
          const tgt = link.target as unknown as BrainNode;
          // Same category = close, cross-category = far
          if (src.category === tgt.category) return 15 + (1 - link.strength) * 20;
          return 60 + (1 - link.strength) * 80;
        });
        // Weaker center force so clusters spread out more
        fg.d3Force?.("center")?.strength?.(0.03);
        fg.d3ReheatSimulation?.();
      }
    }, 500);
    return () => clearTimeout(t);
  }, []);

  // Resize observer
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new ResizeObserver((entries) => {
      for (const entry of entries) {
        setDimensions({
          width: entry.contentRect.width,
          height: entry.contentRect.height,
        });
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [isFullscreen]);

  // Determine which nodes are visible (but keep all nodes in graph to prevent remount/reset)
  const visibleNodeIds = useMemo(() => {
    const ids = new Set<string>();
    for (const node of graphData.nodes) {
      if (!showL1 && node.layer === "l1") continue;
      if (!showL2 && node.layer === "l2") continue;
      if (searchQuery) {
        const q = searchQuery.toLowerCase();
        if (
          !node.label.toLowerCase().includes(q) &&
          !node.category.toLowerCase().includes(q) &&
          !node.tags.some(t => t.toLowerCase().includes(q))
        ) continue;
      }
      ids.add(node.id);
    }
    return ids;
  }, [graphData, showL1, showL2, searchQuery]);

  // We pass the FULL graph data always — visibility is handled in paint callbacks
  // This prevents ForceGraph from remounting when toggles change
  const stableGraphData = useMemo(() => ({
    nodes: graphData.nodes,
    links: graphData.links,
  }), [graphData]);

  // For the stats display, count visible nodes/links
  const visibleCounts = useMemo(() => {
    const nodeCount = visibleNodeIds.size;
    const linkCount = graphData.links.filter(l => {
      const srcId = typeof l.source === "string" ? l.source : (l.source as unknown as BrainNode)?.id;
      const tgtId = typeof l.target === "string" ? l.target : (l.target as unknown as BrainNode)?.id;
      return visibleNodeIds.has(srcId) && visibleNodeIds.has(tgtId);
    }).length;
    return { nodeCount, linkCount };
  }, [graphData.links, visibleNodeIds]);

  // Node counts by category
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const node of graphData.nodes) {
      if (node.layer === "l1") {
        counts[node.category] = (counts[node.category] || 0) + 1;
      }
    }
    return counts;
  }, [graphData]);

  const l2Counts = useMemo(() => {
    let conversations = 0;
    let notes = 0;
    let files = 0;
    for (const node of graphData.nodes) {
      if (node.layer === "l2") {
        if (node.type === "conversation") conversations++;
        else if (node.type === "note") notes++;
        else if (node.type === "file") files++;
      }
    }
    return { conversations, notes, files };
  }, [graphData]);

  const toggleCategory = useCallback((cat: string) => {
    setExpandedCategories(prev => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  }, []);

  // Custom node rendering for Obsidian-style look
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paintNode = useCallback((node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
    // Hide nodes that are filtered out (but keep in simulation for stability)
    if (!visibleNodeIds.has(node.id)) return;

    const isHovered = hoveredNode?.id === node.id;
    const isSelected = selectedNode?.id === node.id;
    const isNeighbor = hoveredNode && graphData.links.some(
      l => (l.source === hoveredNode.id && l.target === node.id) ||
           (l.target === hoveredNode.id && l.source === node.id) ||
           ((l.source as unknown as BrainNode)?.id === hoveredNode.id && (l.target as unknown as BrainNode)?.id === node.id) ||
           ((l.target as unknown as BrainNode)?.id === hoveredNode.id && (l.source as unknown as BrainNode)?.id === node.id)
    );

    const x = node.x || 0;
    const y = node.y || 0;
    const r = node.size * (isHovered || isSelected ? 1.5 : 1);
    const alpha = hoveredNode ? (isHovered || isNeighbor ? 1 : 0.15) : (node.layer === "l1" ? 0.7 : 0.9);

    // Glow effect for hovered/selected
    if (isHovered || isSelected) {
      ctx.beginPath();
      ctx.arc(x, y, r * 2.5, 0, 2 * Math.PI);
      ctx.fillStyle = node.color + "20";
      ctx.fill();
    }

    // Main circle
    ctx.beginPath();
    ctx.arc(x, y, r, 0, 2 * Math.PI);
    ctx.fillStyle = node.color + Math.round(alpha * 255).toString(16).padStart(2, "0");
    ctx.fill();

    // Border for L2 nodes
    if (node.layer === "l2") {
      ctx.strokeStyle = node.color + "60";
      ctx.lineWidth = 0.3;
      ctx.stroke();
    }

    // Labels only at zoom levels > 2.5 or for hovered/hub nodes
    if (globalScale > 2.5 || isHovered || isSelected || node.size > 4) {
      const labelAlpha = isHovered || isSelected ? 1 : Math.min(1, (globalScale - 2) / 3);
      if (labelAlpha > 0.1) {
        const fontSize = Math.max(2, 10 / globalScale);
        ctx.font = `${fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = `rgba(255,255,255,${labelAlpha * 0.85})`;
        ctx.fillText(node.label, x, y + r + 1.5);
      }
    }
  }, [hoveredNode, selectedNode, graphData.links, visibleNodeIds]);

  // Custom link rendering
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paintLink = useCallback((link: any, ctx: CanvasRenderingContext2D) => {
    const srcId = (link.source as unknown as BrainNode)?.id || link.source;
    const tgtId = (link.target as unknown as BrainNode)?.id || link.target;
    // Hide links to/from hidden nodes
    if (!visibleNodeIds.has(srcId) || !visibleNodeIds.has(tgtId)) return;

    const isHighlighted = hoveredNode && (srcId === hoveredNode.id || tgtId === hoveredNode.id);

    const sx = (link.source as unknown as BrainNode)?.x || 0;
    const sy = (link.source as unknown as BrainNode)?.y || 0;
    const tx = (link.target as unknown as BrainNode)?.x || 0;
    const ty = (link.target as unknown as BrainNode)?.y || 0;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = isHighlighted
      ? "rgba(255,255,255,0.35)"
      : hoveredNode
        ? "rgba(255,255,255,0.03)"
        : "rgba(255,255,255,0.12)";
    ctx.lineWidth = isHighlighted ? 0.8 : 0.3;
    ctx.stroke();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredNode, visibleNodeIds]);

  const graphContent = (
    <div
      ref={containerRef}
      className={`relative bg-[#0d0d0d] ${isFullscreen ? "fixed inset-0 z-[100]" : "flex-1"}`}
      style={{ minHeight: isFullscreen ? "100vh" : 0 }}
    >
      {/* Fullscreen toggle */}
      <button
        onClick={() => setIsFullscreen(!isFullscreen)}
        className="absolute top-3 right-3 z-10 p-1.5 rounded-lg bg-[rgba(255,255,255,0.05)] hover:bg-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)] hover:text-white transition-all"
        title={isFullscreen ? "Exit fullscreen" : "Fullscreen"}
      >
        {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
      </button>

      {/* Node count badge */}
      <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 text-[10px] text-[rgba(255,255,255,0.35)]">
        <span>{visibleCounts.nodeCount} nodes</span>
        <span>·</span>
        <span>{visibleCounts.linkCount} edges</span>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 right-3 z-10 flex items-center gap-3 text-[9px] text-[rgba(255,255,255,0.4)]">
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[rgba(255,255,255,0.5)]" />Ultron
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#60A5FA]" />Conversations
        </span>
        <span className="flex items-center gap-1">
          <span className="w-2 h-2 rounded-full bg-[#34D399]" />Notes
        </span>
      </div>

      {dimensions.width > 0 && dimensions.height > 0 && (
        <ForceGraph2D
          ref={graphRef}
          graphData={stableGraphData}
          width={dimensions.width}
          height={dimensions.height}
          backgroundColor="#0d0d0d"
          nodeCanvasObject={paintNode}
          linkCanvasObject={paintLink}
          nodeRelSize={1}
          enableNodeDrag={true}
          enableZoomInteraction={true}
          enablePanInteraction={true}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onNodeHover={(node: any) => {
            if (node && !visibleNodeIds.has(node.id)) return;
            setHoveredNode(node as BrainNode | null);
          }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onNodeClick={(node: any) => {
            if (node && !visibleNodeIds.has(node.id)) return;
            setSelectedNode(node as BrainNode);
          }}
          onBackgroundClick={() => setSelectedNode(null)}
          d3AlphaDecay={0.005}
          d3VelocityDecay={0.3}
          warmupTicks={200}
          cooldownTicks={0}
          cooldownTime={Infinity}
        />
      )}

      {/* Selected node detail panel */}
      {selectedNode && (
        <div className="absolute top-3 left-3 z-10 w-72 bg-[#1a1a1a] border border-[rgba(255,255,255,0.08)] rounded-xl p-4 shadow-2xl">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="w-3 h-3 rounded-full" style={{ backgroundColor: selectedNode.color }} />
              <span className="text-[10px] uppercase tracking-wider text-[rgba(255,255,255,0.5)] font-heading">
                {selectedNode.layer === "l1" ? "Ultron Knowledge" : selectedNode.type}
              </span>
            </div>
            <button
              onClick={() => setSelectedNode(null)}
              className="text-[rgba(255,255,255,0.4)] hover:text-white"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
          <h3 className="text-sm text-white font-medium mb-2 capitalize">{selectedNode.label}</h3>
          <div className="flex flex-wrap gap-1 mb-3">
            {selectedNode.tags.map(tag => (
              <span key={tag} className="px-1.5 py-0.5 text-[9px] bg-[rgba(255,255,255,0.06)] text-[rgba(255,255,255,0.5)] rounded">
                {tag}
              </span>
            ))}
          </div>
          <p className="text-[11px] text-[rgba(255,255,255,0.4)] leading-relaxed">
            {selectedNode.layer === "l1"
              ? "Part of Ultron\u2019s core knowledge. Shared across all users."
              : "Your personal memory. Generated from your interactions with Ultron."}
          </p>
          <div className="mt-3 pt-3 border-t border-[rgba(255,255,255,0.06)] text-[10px] text-[rgba(255,255,255,0.3)]">
            {graphData.links.filter(l =>
              l.source === selectedNode.id || l.target === selectedNode.id ||
              (l.source as unknown as BrainNode)?.id === selectedNode.id ||
              (l.target as unknown as BrainNode)?.id === selectedNode.id
            ).length} connections
          </div>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-row h-full bg-[#1a1a1a]">
      {/* ── Left sidebar controls ── */}
      <div className="w-[220px] shrink-0 flex flex-col border-r border-[rgba(255,255,255,0.06)] h-full">
      <div className="p-3 border-b border-[rgba(255,255,255,0.06)] space-y-3">
        {/* Search */}
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search brain..."
            className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg pl-8 pr-3 py-2 text-[11px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          />
        </div>

        {/* Layer toggles */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowL1(!showL1)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] transition-all ${
              showL1
                ? "bg-[rgba(255,255,255,0.08)] text-white"
                : "text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)]"
            }`}
          >
            <Brain className="w-3 h-3" />
            Ultron
          </button>
          <button
            onClick={() => setShowL2(!showL2)}
            className={`flex items-center gap-1.5 px-2 py-1 rounded-md text-[10px] transition-all ${
              showL2
                ? "bg-[rgba(255,255,255,0.08)] text-white"
                : "text-[rgba(255,255,255,0.35)] hover:text-[rgba(255,255,255,0.6)]"
            }`}
          >
            <Sparkles className="w-3 h-3" />
            My Memory
          </button>
        </div>
      </div>

      {/* ── Category tree ── */}
      <div className="flex-1 overflow-y-auto">
        <div className="p-3 space-y-0.5">
          {/* L1 Categories */}
          <p className="text-[9px] uppercase tracking-widest text-[rgba(255,255,255,0.25)] font-heading mb-2 px-1">
            Knowledge Base
          </p>
          {CATEGORIES.map(cat => (
            <div key={cat.id}>
              <button
                onClick={() => toggleCategory(cat.id)}
                className="w-full flex items-center gap-2 px-2 py-1.5 rounded-lg text-[11px] text-[rgba(255,255,255,0.65)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-all"
              >
                {expandedCategories.has(cat.id)
                  ? <ChevronDown className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />
                  : <ChevronRight className="w-3 h-3 text-[rgba(255,255,255,0.3)]" />}
                <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[cat.id] }} />
                <span className="flex-1 text-left">{cat.label}</span>
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">
                  {categoryCounts[cat.id] || 0}
                </span>
              </button>
              {expandedCategories.has(cat.id) && (
                <div className="ml-7 space-y-0.5 mb-1">
                  {graphData.nodes
                    .filter(n => n.category === cat.id && n.layer === "l1" && !n.id.includes("hub"))
                    .slice(0, 8)
                    .map(node => (
                      <button
                        key={node.id}
                        onClick={() => {
                          setSelectedNode(node);
                          if (graphRef.current && node.x && node.y) {
                            graphRef.current.centerAt(node.x, node.y, 500);
                            graphRef.current.zoom(4, 500);
                          }
                        }}
                        className="w-full text-left px-2 py-1 rounded text-[10px] text-[rgba(255,255,255,0.45)] hover:text-white hover:bg-[rgba(255,255,255,0.04)] transition-all truncate"
                      >
                        {node.label}
                      </button>
                    ))}
                  {(categoryCounts[cat.id] || 0) > 8 && (
                    <p className="px-2 text-[9px] text-[rgba(255,255,255,0.25)]">
                      +{(categoryCounts[cat.id] || 0) - 8} more
                    </p>
                  )}
                </div>
              )}
            </div>
          ))}

          {/* L2 User Memories */}
          <div className="mt-4 pt-3 border-t border-[rgba(255,255,255,0.06)]">
            <p className="text-[9px] uppercase tracking-widest text-[rgba(255,255,255,0.25)] font-heading mb-2 px-1">
              Your Memories
            </p>
            <div className="space-y-0.5">
              <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-[rgba(255,255,255,0.55)]">
                <MessageSquare className="w-3 h-3" />
                <span className="flex-1">Conversations</span>
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{l2Counts.conversations}</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-[rgba(255,255,255,0.55)]">
                <FileText className="w-3 h-3" />
                <span className="flex-1">Notes</span>
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{l2Counts.notes}</span>
              </div>
              <div className="flex items-center gap-2 px-2 py-1.5 text-[11px] text-[rgba(255,255,255,0.55)]">
                <Upload className="w-3 h-3" />
                <span className="flex-1">Files</span>
                <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{l2Counts.files}</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ── Action buttons ── */}
      <div className="p-3 border-t border-[rgba(255,255,255,0.06)] space-y-2">
        <button className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-[rgba(255,255,255,0.06)] hover:bg-[rgba(255,255,255,0.1)] border border-[rgba(255,255,255,0.08)] rounded-lg text-[11px] text-[rgba(255,255,255,0.7)] hover:text-white transition-all">
          <Plus className="w-3.5 h-3.5" />
          Add Note
        </button>
        <button className="w-full flex items-center justify-center gap-2 px-3 py-2 hover:bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.06)] rounded-lg text-[11px] text-[rgba(255,255,255,0.45)] hover:text-white transition-all">
          <Upload className="w-3.5 h-3.5" />
          Upload File
        </button>
      </div>
      </div>

      {/* ── Graph canvas (fills remaining space) ── */}
      {graphContent}
    </div>
  );
}
