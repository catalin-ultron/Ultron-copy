"use client";

import React, { useState, useEffect, useRef, useCallback, useMemo } from "react";
import dynamic from "next/dynamic";
import { formatRelativeTime } from "@/lib/utils";
import MarkdownContent, { cleanTextForPreview } from "@/components/MarkdownContent";
import NotionEditor from "@/components/NotionEditor";
import BrainFileUpload from "@/components/BrainFileUpload";
import BrainDocumentViewer from "@/components/BrainDocumentViewer";
import {
  Search, Plus, ChevronDown,
  Brain, HardDrive, X, Maximize2, Minimize2,
  Database, Bookmark, Loader2, Eye, PencilLine,
  FileText, Upload, FolderOpen,
} from "lucide-react";
import { Dialog, DialogContent } from "@/components/ui/dialog";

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

// ── Helpers ───────────────────────────────────────────────────────────────

/** Convert "cold-outreach" → "Cold Outreach" */
function titleCase(slug: string): string {
  return slug
    .replace(/-/g, " ")
    .replace(/\b\w/g, c => c.toUpperCase())
    .replace(/\bVs\b/g, "vs")
    .replace(/\bAb\b/g, "A/B")
    .replace(/\bOkr\b/g, "OKR")
    .replace(/\bKpi\b/g, "KPI")
    .replace(/\bSeo\b/g, "SEO")
    .replace(/\bRoi\b/g, "ROI")
    .replace(/\bApi\b/g, "API")
    .replace(/\bSop\b/g, "SOP")
    .replace(/\bCrm\b/g, "CRM")
    .replace(/\bSdr\b/g, "SDR")
    .replace(/\bAe\b/g, "AE")
    .replace(/\bIpo\b/g, "IPO")
    .replace(/\bMrr\b/g, "MRR")
    .replace(/\bArr\b/g, "ARR")
    .replace(/\bEtl\b/g, "ETL")
    .replace(/\bCi\b/g, "CI")
    .replace(/\bCd\b/g, "CD")
    .replace(/\bLlm\b/g, "LLM")
    .replace(/\bRag\b/g, "RAG")
    .replace(/\bUx\b/g, "UX")
    .replace(/\bUgc\b/g, "UGC")
    .replace(/\bNps\b/g, "NPS")
    .replace(/\bTam\b/g, "TAM")
    .replace(/\bSam\b/g, "SAM")
    .replace(/\bSom\b/g, "SOM")
    .replace(/\bSpv\b/g, "SPV")
    .replace(/\bGtm\b/g, "GTM")
    .replace(/\bOcr\b/g, "OCR")
    .replace(/\bSafe\b/g, "SAFE")
    .replace(/\b409a\b/g, "409A")
    .replace(/\bAida\b/g, "AIDA")
    .replace(/\bPas\b/g, "PAS")
    .replace(/\bBant\b/g, "BANT")
    .replace(/\bMeddic\b/g, "MEDDIC")
    .replace(/\bSpin\b/g, "SPIN")
    .replace(/\bN8n\b/g, "n8n")
    .replace(/\bAi\b/g, "AI");
}

// ── Mock Data Generator ────────────────────────────────────────────────────

function generateMockBrainData(): GraphData {
  const nodes: BrainNode[] = [];
  const links: BrainLink[] = [];

  // Subcategories — advanced, intentional topics (not surface-level basics)
  const subcategories: Record<string, string[]> = {
    sales: [
      "multi-threaded-enterprise-deal-orchestration", "executive-champion-mapping-strategy",
      "signal-based-outbound-sequencing", "intent-data-driven-prospecting",
      "competitive-displacement-playbook", "reverse-demo-qualification-framework",
      "mutual-action-plan-enforcement", "multi-stakeholder-consensus-building",
      "economic-buyer-alignment-tactics", "value-gap-quantification-engine",
      "pipeline-velocity-optimization", "deal-risk-scoring-algorithms",
      "revenue-expansion-trigger-mapping", "cross-sell-propensity-modeling",
      "account-penetration-depth-analysis", "sales-process-compression-techniques",
      "dynamic-pricing-negotiation-matrix", "procurement-bypass-strategies",
      "champion-loss-recovery-protocols", "late-stage-deal-rescue-framework",
      "territory-density-optimization", "whitespace-revenue-mapping",
      "stakeholder-influence-network-analysis", "buying-committee-power-dynamics",
      "proof-of-value-acceleration", "technical-validation-orchestration",
      "contract-structure-optimization", "net-retention-expansion-engine",
      "renewal-risk-early-warning-system", "customer-health-score-integration",
      "predictive-churn-intervention", "revenue-attribution-modeling",
      "quota-attainment-forecasting", "rep-ramp-acceleration-framework",
      "win-rate-decomposition-analysis", "lost-deal-pattern-recognition",
      "outbound-response-rate-optimization", "cold-email-deliverability-engineering",
      "linkedin-signal-harvesting", "warm-introduction-automation",
    ],
    marketing: [
      "content-compounding-growth-engine", "semantic-seo-cluster-architecture",
      "programmatic-content-distribution", "multi-channel-attribution-modeling",
      "zero-click-search-optimization", "thought-leadership-amplification-system",
      "viral-coefficient-engineering", "network-effect-activation-playbook",
      "community-led-growth-flywheel", "product-led-acquisition-funnel",
      "demand-capture-vs-demand-creation", "dark-funnel-influence-tracking",
      "intent-signal-scoring-framework", "predictive-lead-routing-engine",
      "account-based-experience-orchestration", "hyper-personalization-at-scale",
      "conversion-rate-optimization-systems", "landing-page-multivariate-testing",
      "email-deliverability-reputation-management", "behavioral-segmentation-engine",
      "cohort-retention-curve-analysis", "customer-acquisition-cost-optimization",
      "lifetime-value-prediction-model", "brand-equity-measurement-framework",
      "competitive-positioning-matrix", "category-creation-strategy",
      "narrative-architecture-design", "messaging-hierarchy-framework",
      "influencer-roi-attribution", "creator-partnership-scaling",
      "paid-media-bid-optimization", "retargeting-sequence-architecture",
      "cross-platform-audience-syndication", "first-party-data-enrichment",
      "privacy-compliant-targeting", "ga4-event-architecture-design",
      "marketing-mix-modeling", "incrementality-testing-framework",
      "brand-lift-measurement", "content-velocity-scaling-system",
    ],
    operations: [
      "cross-functional-dependency-mapping", "organizational-bottleneck-analysis",
      "process-mining-and-optimization", "operational-excellence-scoring",
      "incident-response-escalation-matrix", "runbook-automation-framework",
      "sla-compliance-monitoring-engine", "capacity-planning-prediction-model",
      "vendor-performance-scorecarding", "multi-vendor-orchestration-protocol",
      "change-management-impact-analysis", "organizational-readiness-assessment",
      "knowledge-graph-driven-documentation", "institutional-memory-preservation",
      "async-first-communication-protocol", "meeting-cost-analysis-framework",
      "decision-rights-clarity-matrix", "raci-enforcement-automation",
      "okr-cascade-alignment-engine", "lagging-vs-leading-indicator-design",
      "operational-risk-heat-mapping", "business-continuity-simulation",
      "compliance-audit-automation", "regulatory-change-impact-tracker",
      "data-governance-lineage-mapping", "access-control-policy-engine",
      "infrastructure-cost-attribution", "cloud-spend-optimization-analysis",
      "observability-stack-architecture", "distributed-tracing-correlation",
      "deployment-rollback-decision-tree", "feature-flag-lifecycle-management",
      "customer-support-deflection-analysis", "ticket-routing-intelligence",
      "onboarding-time-to-productivity-optimization", "employee-experience-measurement",
      "resource-utilization-forecasting", "headcount-planning-framework",
      "tech-debt-quantification-model", "system-reliability-budget-management",
    ],
    finance: [
      "three-statement-financial-model-architecture", "scenario-based-stress-testing",
      "unit-economics-sensitivity-analysis", "cohort-based-revenue-forecasting",
      "cash-runway-extension-strategy", "working-capital-optimization-framework",
      "revenue-recognition-asc-606-compliance", "deferred-revenue-waterfall-modeling",
      "arr-vs-trr-reconciliation", "net-dollar-retention-decomposition",
      "gross-margin-expansion-playbook", "cost-structure-benchmarking",
      "pricing-elasticity-modeling", "value-metric-pricing-architecture",
      "usage-based-billing-infrastructure", "contract-term-optimization",
      "cap-table-scenario-modeling", "dilution-impact-simulation",
      "409a-valuation-methodology", "stock-option-pool-planning",
      "convertible-note-waterfall-analysis", "safe-conversion-mechanics",
      "transfer-pricing-optimization", "r-and-d-tax-credit-qualification",
      "multi-entity-consolidation", "intercompany-reconciliation-automation",
      "variance-analysis-framework", "budget-vs-actual-deviation-tracking",
      "financial-close-acceleration", "audit-readiness-checklist-automation",
      "investor-reporting-dashboard-design", "board-financial-package-structure",
      "treasury-management-optimization", "fx-hedging-strategy",
      "burn-multiple-optimization", "rule-of-40-tracking",
      "payback-period-calculation-engine", "customer-profitability-analysis",
      "revenue-per-employee-benchmarking", "operating-leverage-modeling",
    ],
    fundraising: [
      "institutional-investor-signal-mapping", "venture-partner-relationship-scoring",
      "data-room-architecture-and-indexing", "due-diligence-anticipation-framework",
      "pitch-narrative-arc-construction", "traction-slide-data-architecture",
      "tam-sam-som-bottoms-up-validation", "competitive-moat-articulation",
      "founder-market-fit-storytelling", "product-vision-roadmap-presentation",
      "term-sheet-negotiation-playbook", "pro-rata-rights-analysis",
      "liquidation-preference-waterfall", "anti-dilution-protection-modeling",
      "bridge-round-structuring", "extension-round-signaling-strategy",
      "strategic-vs-financial-investor-evaluation", "corporate-vc-alignment-analysis",
      "secondary-transaction-structuring", "spv-formation-and-allocation",
      "investor-update-cadence-framework", "board-meeting-preparation-protocol",
      "post-money-vs-pre-money-cap-table-impact", "option-pool-shuffle-analysis",
      "venture-debt-covenant-structuring", "revenue-based-financing-terms",
      "down-round-protection-strategies", "pay-to-play-provision-analysis",
      "exit-scenario-modeling", "ipo-readiness-assessment",
      "acquisition-valuation-multiples", "earnout-structure-negotiation",
      "investor-intro-warm-path-mapping", "fundraising-crm-pipeline-management",
      "closing-timeline-acceleration", "round-momentum-signaling",
      "follow-on-funding-probability-model", "cross-border-fundraising-compliance",
      "convertible-instrument-comparison-matrix", "valuation-cap-negotiation-dynamics",
    ],
    automation: [
      "multi-agent-parallel-execution-engine", "agent-task-decomposition-orchestrator",
      "claude-code-skill-chaining", "anthropic-tool-use-optimization",
      "autonomous-agent-decision-trees", "agent-memory-context-management",
      "real-time-agent-collaboration-protocol", "agent-output-synthesis-pipeline",
      "n8n-webhook-event-routing", "complex-workflow-branching-logic",
      "api-rate-limit-aware-scheduling", "retry-backoff-circuit-breaker-patterns",
      "browser-automation-multi-step-flows", "headless-extraction-pipeline",
      "rag-retrieval-augmented-execution", "vector-embedding-similarity-routing",
      "llm-response-validation-guardrails", "prompt-injection-defense-layers",
      "structured-output-schema-enforcement", "json-mode-parsing-pipeline",
      "cron-triggered-autonomous-workflows", "event-driven-agent-activation",
      "cross-service-data-synchronization", "bi-directional-crm-sync-engine",
      "email-parsing-and-auto-routing", "natural-language-to-api-translation",
      "document-intelligence-extraction", "pdf-to-structured-data-pipeline",
      "multi-model-inference-orchestration", "fallback-model-routing-strategy",
      "streaming-response-aggregation", "parallel-tool-execution-batching",
      "webhook-payload-transformation", "idempotent-execution-guarantees",
      "autonomous-error-recovery-protocols", "self-healing-workflow-patterns",
      "agent-performance-telemetry", "execution-cost-attribution-tracking",
      "human-in-the-loop-escalation-design", "confidence-threshold-routing",
    ],
    "product-design": [
      "jobs-to-be-done-outcome-mapping", "behavioral-analytics-driven-design",
      "progressive-disclosure-architecture", "cognitive-load-optimization",
      "design-system-token-architecture", "component-api-contract-design",
      "micro-interaction-state-machine-design", "animation-easing-curve-library",
      "accessibility-audit-automation", "wcag-2.2-compliance-testing",
      "information-architecture-card-sorting", "tree-testing-validation",
      "heuristic-evaluation-framework", "usability-benchmark-scoring",
      "conversion-funnel-friction-analysis", "onboarding-activation-rate-optimization",
      "feature-adoption-curve-tracking", "power-user-workflow-optimization",
      "empty-state-engagement-design", "error-recovery-ux-patterns",
      "real-time-collaboration-ux-patterns", "multiplayer-cursor-interaction-design",
      "responsive-layout-breakpoint-strategy", "fluid-typography-scaling-system",
      "dark-mode-color-system-architecture", "semantic-color-token-hierarchy",
      "data-visualization-grammar-design", "dashboard-information-density-optimization",
      "table-interaction-pattern-library", "infinite-scroll-vs-pagination-decision",
      "skeleton-loading-choreography", "optimistic-ui-update-patterns",
      "mobile-gesture-interaction-design", "haptic-feedback-integration",
      "design-sprint-facilitation-framework", "rapid-prototype-testing-protocol",
      "user-research-synthesis-framework", "insight-to-feature-traceability",
      "design-qa-handoff-automation", "pixel-perfect-implementation-verification",
    ],
    leadership: [
      "founder-ceo-operating-cadence-design", "executive-decision-velocity-framework",
      "organizational-design-for-scale", "team-topology-optimization",
      "high-performance-hiring-signal-detection", "structured-interview-scorecard-design",
      "90-day-onboarding-milestone-architecture", "role-clarity-accountability-mapping",
      "radical-candor-feedback-implementation", "skip-level-insight-extraction",
      "psychological-safety-measurement", "team-trust-velocity-tracking",
      "strategic-narrative-alignment", "vision-cascade-communication",
      "board-relationship-management-protocol", "investor-update-narrative-craft",
      "crisis-communication-playbook", "stakeholder-alignment-under-pressure",
      "cross-functional-program-governance", "tiger-team-formation-protocol",
      "remote-team-presence-engineering", "async-decision-documentation",
      "meeting-structure-roi-optimization", "all-hands-engagement-architecture",
      "succession-planning-pipeline", "leadership-bench-strength-assessment",
      "founder-mental-resilience-framework", "energy-management-operating-system",
      "executive-coaching-roi-measurement", "peer-advisory-board-design",
      "culture-code-operationalization", "values-driven-decision-framework",
      "compensation-philosophy-architecture", "equity-distribution-fairness-model",
      "performance-calibration-methodology", "growth-trajectory-career-mapping",
      "change-management-adoption-curve", "organizational-transformation-roadmap",
      "public-narrative-and-thought-leadership", "personal-brand-leverage-strategy",
    ],
  };

  // Generate L1 nodes (shared brain)
  let nodeIndex = 0;
  for (const [category, subs] of Object.entries(subcategories)) {
    // Category hub node (larger)
    const hubId = `l1-hub-${category}`;
    nodes.push({
      id: hubId,
      label: titleCase(category),
      category,
      layer: "l1",
      type: "knowledge",
      tags: [category],
      size: 7,
      color: CATEGORY_COLORS[category] || "#888",
    });

    // Sub-topic nodes
    for (const sub of subs) {
      const nodeId = `l1-${category}-${nodeIndex++}`;
      nodes.push({
        id: nodeId,
        label: titleCase(sub),
        category,
        layer: "l1",
        type: "knowledge",
        tags: [category, sub],
        // Every 5th node is bigger for visual hierarchy
        size: nodeIndex % 5 === 0 ? 3 + Math.random() * 2 : 1.5 + Math.random() * 2,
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
  const detailPrefixes = [
    "How to", "Best", "Top", "Key", "Advanced", "Core", "Essential", "Modern",
    "Proven", "Effective", "Strategic", "Critical", "Optimized", "Scalable",
  ];
  const detailSuffixes = [
    "Strategies", "Techniques", "Frameworks", "Insights", "Templates",
    "Metrics", "Benchmarks", "Playbook", "Guide", "Checklist",
    "Best Practices", "Case Studies", "Workflows", "Analysis", "Patterns",
    "Principles", "Methods", "Approaches", "Tactics", "Systems",
  ];
  for (const subNode of allSubNodes) {
    // Each subcategory gets 0-2 detail nodes — enough density without killing performance
    const numDetails = Math.floor(Math.random() * 3);
    for (let d = 0; d < numDetails; d++) {
      const detailId = `l1-detail-${nodeIndex++}`;
      const usePrefix = Math.random() > 0.5;
      const prefix = detailPrefixes[Math.floor(Math.random() * detailPrefixes.length)];
      const suffix = detailSuffixes[Math.floor(Math.random() * detailSuffixes.length)];
      const detailLabel = usePrefix
        ? `${prefix} ${subNode.label} ${suffix}`
        : `${subNode.label} ${suffix}`;
      nodes.push({
        id: detailId,
        label: detailLabel,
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

  return { nodes, links };
}

// ── Memory type (from /api/memory/browse) ─────────────────────────────────

interface Memory {
  id: string;
  agent: string;
  text: string;
  tags: string[];
  metadata: Record<string, unknown>;
  created_at: string;
}

type ViewMode = "graph" | "memories" | "files" | "documents";

interface BrainFile {
  id: string;
  name: string;
  size: number;
  type: string;
  uploadedAt: string;
  url?: string;
}

type DocumentStatus = "draft" | "pending" | "signed" | "completed" | "expired";

interface BrainDocument {
  id: string;
  title: string;
  fileName: string;
  fileSize: number;
  status: DocumentStatus;
  createdAt: string;
  updatedAt: string;
  signers?: { name: string; email: string; signed: boolean }[];
  url?: string;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function BrainGraph() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });
  const [graphData, setGraphData] = useState<GraphData>({ nodes: [], links: [] });
  const [hoveredNode, setHoveredNode] = useState<BrainNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<BrainNode | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("memories");
  const [ultronDropdownOpen, setUltronDropdownOpen] = useState(false);
  const [memories, setMemories] = useState<Memory[]>([]);
  const [memoriesLoading, setMemoriesLoading] = useState(false);
  const [modalMemory, setModalMemory] = useState<Memory | null>(null);
  const [noteEditorOpen, setNoteEditorOpen] = useState(false);
  const [noteEditorHtml, setNoteEditorHtml] = useState("");
  const [noteEditorText, setNoteEditorText] = useState("");
  const [brainFiles, setBrainFiles] = useState<BrainFile[]>([
    { id: "f1", name: "Q1 Revenue Report.pdf", size: 2458000, type: "application/pdf", uploadedAt: "2026-04-12T14:30:00Z" },
    { id: "f2", name: "Brand Guidelines v3.docx", size: 5120000, type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", uploadedAt: "2026-04-11T09:15:00Z" },
    { id: "f3", name: "Pipeline Forecast.xlsx", size: 890000, type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", uploadedAt: "2026-04-10T16:45:00Z" },
    { id: "f4", name: "Product Roadmap.png", size: 3200000, type: "image/png", uploadedAt: "2026-04-09T11:20:00Z" },
    { id: "f5", name: "Customer Interview Recording.mp3", size: 18500000, type: "audio/mpeg", uploadedAt: "2026-04-08T13:00:00Z" },
    { id: "f6", name: "Onboarding Flow Demo.mp4", size: 45000000, type: "video/mp4", uploadedAt: "2026-04-07T10:30:00Z" },
    { id: "f7", name: "API Integration Notes.md", size: 12400, type: "text/markdown", uploadedAt: "2026-04-06T17:00:00Z" },
    { id: "f8", name: "Competitor Analysis.csv", size: 340000, type: "text/csv", uploadedAt: "2026-04-05T08:45:00Z" },
    { id: "f9", name: "Architecture Diagram.json", size: 28000, type: "application/json", uploadedAt: "2026-04-04T14:10:00Z" },
  ]);
  const [brainDocuments, setBrainDocuments] = useState<BrainDocument[]>([
    { id: "d1", title: "Series A Term Sheet", fileName: "series-a-term-sheet.pdf", fileSize: 1240000, status: "completed", createdAt: "2026-03-15T10:00:00Z", updatedAt: "2026-04-10T16:30:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Sarah Kim", email: "sarah@investor.vc", signed: true }] },
    { id: "d2", title: "NDA — Strategic Partner", fileName: "nda-strategic-partner.pdf", fileSize: 450000, status: "pending", createdAt: "2026-04-08T09:00:00Z", updatedAt: "2026-04-12T11:20:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Mark Johnson", email: "mark@partner.co", signed: false }] },
    { id: "d3", title: "Employment Contract — Senior Engineer", fileName: "employment-contract-engineer.pdf", fileSize: 890000, status: "signed", createdAt: "2026-04-05T14:00:00Z", updatedAt: "2026-04-11T09:45:00Z", signers: [{ name: "HR Team", email: "hr@nexity.com", signed: true }, { name: "David Lee", email: "david@gmail.com", signed: true }, { name: "Alex Chen", email: "alex@nexity.com", signed: false }] },
    { id: "d4", title: "Vendor Service Agreement", fileName: "vendor-service-agreement.pdf", fileSize: 2100000, status: "draft", createdAt: "2026-04-12T16:00:00Z", updatedAt: "2026-04-12T16:00:00Z" },
    { id: "d5", title: "Board Resolution — Q1 2026", fileName: "board-resolution-q1.pdf", fileSize: 560000, status: "completed", createdAt: "2026-03-28T11:00:00Z", updatedAt: "2026-04-01T14:30:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Board Member 1", email: "bm1@nexity.com", signed: true }, { name: "Board Member 2", email: "bm2@nexity.com", signed: true }] },
    { id: "d6", title: "Office Lease Amendment", fileName: "office-lease-amendment.pdf", fileSize: 780000, status: "expired", createdAt: "2026-02-10T10:00:00Z", updatedAt: "2026-03-10T10:00:00Z", signers: [{ name: "Alex Chen", email: "alex@nexity.com", signed: true }, { name: "Landlord", email: "landlord@property.com", signed: false }] },
  ]);
  const [fileUploading, setFileUploading] = useState(false);
  const [docUploading, setDocUploading] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const graphRef = useRef<any>(null);

  // Generate mock data on mount
  useEffect(() => {
    setGraphData(generateMockBrainData());
  }, []);

  // Listen for "Go to Memory" from ChatInterface — switch to memories view
  useEffect(() => {
    const handler = () => setViewMode("memories");
    window.addEventListener("ultron:switch-brain-memories", handler);
    return () => window.removeEventListener("ultron:switch-brain-memories", handler);
  }, []);

  // Keep simulation alive with gentle continuous drift like Obsidian
  // Instead of jarring reheat, we directly nudge the d3 simulation alpha
  useEffect(() => {
    const interval = setInterval(() => {
      if (graphRef.current) {
        // Access the underlying d3 simulation and gently bump alpha
        // This creates smooth, organic floating without sudden kicks
        const sim = graphRef.current.d3Force?.("charge");
        if (sim) {
          // Tiny random perturbation on each node for organic drift
          const nodes = graphRef.current.graphData?.()?.nodes;
          if (nodes) {
            for (const node of nodes) {
              if (node.vx !== undefined) {
                node.vx += (Math.random() - 0.5) * 0.15;
                node.vy += (Math.random() - 0.5) * 0.15;
              }
            }
          }
        }
      }
    }, 50); // frequent but tiny nudges = smooth float
    return () => clearInterval(interval);
  }, []);

  // Tune d3-force after mount for Obsidian-like feel
  useEffect(() => {
    const t = setTimeout(() => {
      if (graphRef.current) {
        const fg = graphRef.current;
        // Moderate repulsion — not too spread, not too packed
        fg.d3Force?.("charge")?.strength?.(-25)?.distanceMax?.(180);
        // Link distances: tight clusters, loose cross-links
        fg.d3Force?.("link")?.distance?.((link: BrainLink) => {
          if (typeof link.source === "string" || typeof link.target === "string") return 25;
          const src = link.source as unknown as BrainNode;
          const tgt = link.target as unknown as BrainNode;
          if (src.category === tgt.category) return 12 + (1 - link.strength) * 18;
          return 50 + (1 - link.strength) * 70;
        })?.strength?.((link: BrainLink) => link.strength * 0.8);
        // Gentle center pull
        fg.d3Force?.("center")?.strength?.(0.02);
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

  // Fetch user memories when switching to memories view
  useEffect(() => {
    if (viewMode !== "memories" || memories.length > 0) return;
    setMemoriesLoading(true);
    fetch("/api/memory/browse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "recent", days: 90, limit: 100 }),
    })
      .then(r => r.ok ? r.json() : { memories: [] })
      .then(data => setMemories(data.memories || []))
      .catch(() => {})
      .finally(() => setMemoriesLoading(false));
  }, [viewMode, memories.length]);

  // Search filter for graph nodes
  // All nodes always visible on graph — search only filters memories
  const visibleNodeIds = null as Set<string> | null;

  // Filtered memories for search
  const filteredMemories = useMemo(() => {
    if (!searchQuery) return memories;
    const q = searchQuery.toLowerCase();
    return memories.filter(m =>
      m.text.toLowerCase().includes(q) ||
      m.agent.toLowerCase().includes(q) ||
      m.tags?.some(t => t.toLowerCase().includes(q))
    );
  }, [memories, searchQuery]);

  // Category counts for dropdown
  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const node of graphData.nodes) {
      counts[node.category] = (counts[node.category] || 0) + 1;
    }
    return counts;
  }, [graphData]);

  // Custom node rendering for Obsidian-style look
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paintNode = useCallback((node: any, ctx: CanvasRenderingContext2D, globalScale: number) => {
    // Hide nodes that don't match search (null = show all)
    if (visibleNodeIds && !visibleNodeIds.has(node.id)) return;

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
    const alpha = hoveredNode ? (isHovered || isNeighbor ? 1 : 0.15) : 0.7;

    // Soft radial glow — gives nodes the Obsidian "orb" look
    const glowR = r * (isHovered || isSelected ? 3 : 1.8);
    const grad = ctx.createRadialGradient(x, y, r * 0.2, x, y, glowR);
    const alphaHex = Math.round(alpha * 255).toString(16).padStart(2, "0");
    grad.addColorStop(0, node.color + alphaHex);
    grad.addColorStop(0.4, node.color + Math.round(alpha * 140).toString(16).padStart(2, "0"));
    grad.addColorStop(1, node.color + "00");
    ctx.beginPath();
    ctx.arc(x, y, glowR, 0, 2 * Math.PI);
    ctx.fillStyle = grad;
    ctx.fill();

    // Core dot — solid, crisp center
    ctx.beginPath();
    ctx.arc(x, y, r * 0.7, 0, 2 * Math.PI);
    ctx.fillStyle = node.color + alphaHex;
    ctx.fill();

    // Labels — appear smoothly on zoom, always for hubs
    if (globalScale > 2 || isHovered || isSelected || node.size > 4) {
      const labelAlpha = isHovered || isSelected ? 0.95 : Math.min(0.7, (globalScale - 1.5) / 4);
      if (labelAlpha > 0.05) {
        const fontSize = Math.max(2.5, 11 / globalScale);
        ctx.font = `${fontSize}px Inter, system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = `rgba(255,255,255,${labelAlpha})`;
        ctx.fillText(node.label, x, y + r + 2);
      }
    }
  }, [hoveredNode, selectedNode, graphData.links, visibleNodeIds]);

  // Custom link rendering
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const paintLink = useCallback((link: any, ctx: CanvasRenderingContext2D) => {
    const srcId = (link.source as unknown as BrainNode)?.id || link.source;
    const tgtId = (link.target as unknown as BrainNode)?.id || link.target;
    // Hide links to/from hidden nodes (when searching)
    if (visibleNodeIds && (!visibleNodeIds.has(srcId) || !visibleNodeIds.has(tgtId))) return;

    const isHighlighted = hoveredNode && (srcId === hoveredNode.id || tgtId === hoveredNode.id);

    const sx = (link.source as unknown as BrainNode)?.x || 0;
    const sy = (link.source as unknown as BrainNode)?.y || 0;
    const tx = (link.target as unknown as BrainNode)?.x || 0;
    const ty = (link.target as unknown as BrainNode)?.y || 0;

    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.strokeStyle = isHighlighted
      ? "rgba(255,255,255,0.3)"
      : hoveredNode
        ? "rgba(255,255,255,0.02)"
        : "rgba(255,255,255,0.06)";
    ctx.lineWidth = isHighlighted ? 0.6 : 0.2;
    ctx.stroke();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hoveredNode, visibleNodeIds]);

  const graphContent = (
    <div
      ref={containerRef}
      className={`relative bg-[#0d0d0d] ${isFullscreen ? "fixed inset-0 z-[100]" : "w-full h-full"}`}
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
        <span>{graphData.nodes.length} nodes</span>
        <span>·</span>
        <span>{graphData.links.length} edges</span>
      </div>

      {/* Loading state before graph renders */}
      {(dimensions.width === 0 || dimensions.height === 0 || graphData.nodes.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center z-10">
          <div className="flex flex-col items-center gap-3">
            <div className="relative">
              <Brain className="w-8 h-8 text-[rgba(255,255,255,0.15)]" />
              <Loader2 className="w-4 h-4 text-[rgba(255,255,255,0.4)] animate-spin absolute -bottom-1 -right-1" />
            </div>
            <p className="text-[11px] text-[rgba(255,255,255,0.25)]">Loading brain...</p>
          </div>
        </div>
      )}

      {dimensions.width > 0 && dimensions.height > 0 && (
        <ForceGraph2D
          ref={graphRef}
          graphData={graphData}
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
            if (node && visibleNodeIds && !visibleNodeIds.has(node.id)) return;
            setHoveredNode(node as BrainNode | null);
          }}
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          onNodeClick={(node: any) => {
            if (node && visibleNodeIds && !visibleNodeIds.has(node.id)) return;
            setSelectedNode(node as BrainNode);
          }}
          onBackgroundClick={() => setSelectedNode(null)}
          d3AlphaDecay={0.02}
          d3VelocityDecay={0.55}
          warmupTicks={150}
          cooldownTicks={Infinity}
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
                Ultron Knowledge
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
            Part of Ultron\u2019s core knowledge. Shared across all users.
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
    <div className="flex flex-col h-full bg-[#0d0d0d]">
      {/* ── Horizontal top bar ── */}
      <div className="flex items-center gap-1 px-2 sm:px-3 py-2 border-b border-[rgba(255,255,255,0.06)] bg-[#1a1a1a] shrink-0 overflow-x-auto">
        {/* Search */}
        <div className="relative min-w-[120px] flex-1 max-w-[200px]">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-[rgba(255,255,255,0.3)]" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search memories..."
            className="w-full bg-[rgba(255,255,255,0.04)] border border-[rgba(255,255,255,0.08)] rounded-lg pl-8 pr-3 py-1.5 text-[11px] text-white placeholder:text-[rgba(255,255,255,0.3)] focus:outline-none focus:border-[rgba(255,255,255,0.15)]"
          />
        </div>

        <div className="w-px h-5 bg-[rgba(255,255,255,0.06)] mx-0.5 sm:mx-1 shrink-0" />

        {/* Ultron's Brain — tab button separate from dropdown chevron */}
        <div className="relative flex items-center shrink-0">
          <button
            onClick={() => { setViewMode("graph"); setUltronDropdownOpen(false); }}
            className={`flex items-center gap-1 sm:gap-1.5 pl-2 sm:pl-3 pr-1 sm:pr-1.5 py-1.5 h-[30px] rounded-l-lg text-[11px] transition-all whitespace-nowrap ${
              viewMode === "graph"
                ? "bg-[rgba(255,255,255,0.08)] text-white"
                : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
            }`}
          >
            <Brain className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">Ultron&apos;s Brain</span>
          </button>
          <button
            onClick={(e) => { e.stopPropagation(); setUltronDropdownOpen(!ultronDropdownOpen); }}
            className={`flex items-center px-1.5 py-1.5 h-[30px] rounded-r-lg text-[11px] transition-all ${
              viewMode === "graph"
                ? "bg-[rgba(255,255,255,0.08)] text-white hover:bg-[rgba(255,255,255,0.12)]"
                : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
            }`}
          >
            <ChevronDown className={`w-3 h-3 transition-transform ${ultronDropdownOpen ? "rotate-180" : ""}`} />
          </button>

          {/* Category dropdown */}
          {ultronDropdownOpen && (
            <>
              <div className="fixed inset-0 z-20" onClick={() => setUltronDropdownOpen(false)} />
              <div className="absolute top-full left-0 mt-1 w-56 bg-[#1e1e1e] border border-[rgba(255,255,255,0.08)] rounded-xl shadow-2xl z-[200] py-2">
                <p className="px-3 pb-1.5 text-[9px] uppercase tracking-widest text-[rgba(255,255,255,0.25)] font-heading">
                  Knowledge Base
                </p>
                {CATEGORIES.map(cat => (
                  <button
                    key={cat.id}
                    onClick={() => {
                      // Zoom graph to that category's hub node
                      if (graphRef.current) {
                        const hub = graphData.nodes.find(n => n.id === `l1-hub-${cat.id}`);
                        if (hub && hub.x && hub.y) {
                          graphRef.current.centerAt(hub.x, hub.y, 800);
                          graphRef.current.zoom(3, 800);
                        }
                      }
                      setViewMode("graph");
                      setUltronDropdownOpen(false);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 text-[11px] text-[rgba(255,255,255,0.65)] hover:text-white hover:bg-[rgba(255,255,255,0.05)] transition-all"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: CATEGORY_COLORS[cat.id] }} />
                    <span className="flex-1 text-left">{cat.label}</span>
                    <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">
                      {categoryCounts[cat.id] || 0}
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </div>

        {/* Your Memories button */}
        <button
          onClick={() => { setViewMode("memories"); setUltronDropdownOpen(false); }}
          className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] transition-all shrink-0 whitespace-nowrap ${
            viewMode === "memories"
              ? "bg-[rgba(255,255,255,0.08)] text-white"
              : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
          }`}
        >
          <HardDrive className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Your Memories</span>
          {memories.length > 0 && (
            <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{memories.length}</span>
          )}
        </button>

        {/* Files button */}
        <button
          onClick={() => { setViewMode("files"); setUltronDropdownOpen(false); }}
          className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] transition-all shrink-0 whitespace-nowrap ${
            viewMode === "files"
              ? "bg-[rgba(255,255,255,0.08)] text-white"
              : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
          }`}
        >
          <FolderOpen className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Files</span>
          {brainFiles.length > 0 && (
            <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{brainFiles.length}</span>
          )}
        </button>

        {/* Documents button */}
        <button
          onClick={() => { setViewMode("documents"); setUltronDropdownOpen(false); }}
          className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] transition-all shrink-0 whitespace-nowrap ${
            viewMode === "documents"
              ? "bg-[rgba(255,255,255,0.08)] text-white"
              : "text-[rgba(255,255,255,0.5)] hover:text-white hover:bg-[rgba(255,255,255,0.04)]"
          }`}
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Documents</span>
          {brainDocuments.length > 0 && (
            <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">{brainDocuments.length}</span>
          )}
        </button>

        <div className="flex-1 min-w-[4px]" />

        {/* Add Note */}
        <button
          onClick={() => setNoteEditorOpen(true)}
          className="flex items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg text-[11px] font-medium font-heading border border-[rgba(255,255,255,0.15)] text-white hover:bg-[rgba(255,255,255,0.07)] hover:border-[rgba(255,255,255,0.25)] transition-all shrink-0"
        >
          <Plus className="w-3.5 h-3.5 shrink-0" />
          <span className="hidden sm:inline">Add Note</span>
        </button>
      </div>

      {/* ── Content area with fade transitions ── */}
      <div className="flex-1 relative overflow-hidden">
        {/* Graph view */}
        <div
          className="absolute inset-0 transition-opacity duration-300 ease-in-out"
          style={{ opacity: viewMode === "graph" ? 1 : 0, pointerEvents: viewMode === "graph" ? "auto" : "none" }}
        >
          {graphContent}
        </div>

        {/* Files view */}
        <div
          className="absolute inset-0 transition-opacity duration-300 ease-in-out"
          style={{ opacity: viewMode === "files" ? 1 : 0, pointerEvents: viewMode === "files" ? "auto" : "none" }}
        >
          <BrainFileUpload
            files={brainFiles}
            onUpload={async (files) => {
              setFileUploading(true);
              // TODO: wire to backend — for now, add to local state
              const newFiles: BrainFile[] = files.map((f, i) => ({
                id: `file-${Date.now()}-${i}`,
                name: f.name,
                size: f.size,
                type: f.type,
                uploadedAt: new Date().toISOString(),
              }));
              setBrainFiles((prev) => [...newFiles, ...prev]);
              setFileUploading(false);
            }}
            onDelete={(fileId) => setBrainFiles((prev) => prev.filter((f) => f.id !== fileId))}
            uploading={fileUploading}
          />
        </div>

        {/* Documents view */}
        <div
          className="absolute inset-0 transition-opacity duration-300 ease-in-out"
          style={{ opacity: viewMode === "documents" ? 1 : 0, pointerEvents: viewMode === "documents" ? "auto" : "none" }}
        >
          <BrainDocumentViewer
            documents={brainDocuments}
            onUpload={async (files) => {
              setDocUploading(true);
              // TODO: wire to backend — for now, add to local state
              const newDocs: BrainDocument[] = files.map((f, i) => ({
                id: `doc-${Date.now()}-${i}`,
                title: f.name.replace(/\.pdf$/i, ""),
                fileName: f.name,
                fileSize: f.size,
                status: "draft" as DocumentStatus,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
              }));
              setBrainDocuments((prev) => [...newDocs, ...prev]);
              setDocUploading(false);
            }}
            onDelete={(docId) => setBrainDocuments((prev) => prev.filter((d) => d.id !== docId))}
            onUpdateDocument={(updated) => setBrainDocuments((prev) => prev.map((d) => d.id === updated.id ? updated : d))}
            uploading={docUploading}
          />
        </div>

        {/* Memories view */}
        <div
          className={`absolute inset-0 overflow-y-auto p-4 transition-opacity duration-300 ease-in-out`}
          style={{ opacity: viewMode === "memories" ? 1 : 0, pointerEvents: viewMode === "memories" ? "auto" : "none" }}
        >
          {memoriesLoading ? (
            <div className="flex items-center justify-center h-40">
              <Loader2 className="w-5 h-5 text-[rgba(255,255,255,0.3)] animate-spin" />
            </div>
          ) : filteredMemories.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-40 gap-2 text-[rgba(255,255,255,0.3)]">
              <Database className="w-6 h-6" />
              <p className="text-[12px]">
                {memories.length === 0 ? "No memories yet. Chat with Ultron to build your memory." : "No memories match your search."}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 max-w-[1200px] mx-auto">
              {filteredMemories.map(memory => {
                const isPinned = (memory.tags || []).includes("pinned");
                const isArtifact = (memory.tags || []).includes("artifact");
                const isNote = (memory.tags || []).includes("note");
                const plainText = cleanTextForPreview(memory.text);

                const trimmed = plainText.trim();
                const nlIdx = trimmed.indexOf("\n");
                const rawTitle = nlIdx > 0 ? trimmed.slice(0, nlIdx).trim() : trimmed.slice(0, 72);
                const title = rawTitle.length > 72 ? rawTitle.slice(0, 72) + "…" : rawTitle;
                const body = nlIdx > 0
                  ? trimmed.slice(nlIdx).trim().replace(/\n+/g, " ").slice(0, 180)
                  : trimmed.slice(rawTitle.length, 220).trim();

                const Icon = isPinned ? Bookmark : isArtifact ? HardDrive : isNote ? PencilLine : Database;

                return (
                  <div
                    key={memory.id}
                    onClick={() => setModalMemory(memory)}
                    className="cursor-pointer flex items-start gap-3 p-4 rounded-xl border border-[rgba(255,255,255,0.07)] bg-[#141414] hover:bg-[#1c1c1c] hover:border-[rgba(255,255,255,0.13)] transition-all duration-150"
                  >
                    <div className="w-8 h-8 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                    </div>

                    <div className="flex-1 min-w-0 font-body">
                      <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.4)]">
                          {memory.agent}
                        </span>
                        <span className="text-[10px] text-[rgba(255,255,255,0.3)] tabular-nums">
                          {formatRelativeTime(memory.created_at)}
                        </span>
                      </div>

                      {title && (
                        <p className="text-[13px] text-white font-medium leading-snug line-clamp-1 mb-1">
                          {title}
                        </p>
                      )}

                      {body && (
                        <p className="text-[12px] text-[rgba(255,255,255,0.55)] leading-relaxed line-clamp-2">
                          {body}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Memory detail modal ── */}
      <Dialog open={!!modalMemory} onOpenChange={open => { if (!open) setModalMemory(null); }}>
        <DialogContent className="max-w-xl !bg-[#141414] !border-[rgba(255,255,255,0.1)] flex flex-col max-h-[82vh] overflow-hidden p-0 gap-0 rounded-2xl text-white font-body [&>button]:text-[rgba(255,255,255,0.4)] [&>button]:hover:text-white [&>button]:hover:bg-[rgba(255,255,255,0.07)]">
          {modalMemory && (
            <>
              <div className="flex items-center gap-2.5 px-5 py-4 border-b border-[rgba(255,255,255,0.07)] shrink-0 pr-12">
                <div className="w-7 h-7 rounded-lg bg-[rgba(255,255,255,0.05)] border border-[rgba(255,255,255,0.08)] flex items-center justify-center shrink-0">
                  {(modalMemory.tags || []).includes("artifact") ? (
                    <HardDrive className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  ) : (modalMemory.tags || []).includes("note") ? (
                    <PencilLine className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  ) : (
                    <Database className="w-3.5 h-3.5 text-[rgba(255,255,255,0.4)]" />
                  )}
                </div>
                <div>
                  <p className="text-[10px] font-heading uppercase tracking-wider text-[rgba(255,255,255,0.4)]">
                    {modalMemory.agent}
                  </p>
                  <p className="text-[10px] text-[rgba(255,255,255,0.3)]">
                    {formatRelativeTime(modalMemory.created_at)}
                  </p>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto bg-[#141414] px-5 py-4 [&::-webkit-scrollbar]:w-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:bg-[rgba(255,255,255,0.15)] [&::-webkit-scrollbar-thumb]:rounded-full">
                <div className="text-[13px] text-white leading-relaxed [&_*]:text-white [&_p]:text-white [&_li]:text-white [&_h1]:text-white [&_h2]:text-white [&_h3]:text-white">
                  <MarkdownContent content={modalMemory.text} />
                </div>
              </div>

              {(modalMemory.tags || []).filter(t => t !== "pinned").length > 0 && (
                <div className="px-5 py-3 border-t border-[rgba(255,255,255,0.07)] flex flex-wrap gap-1.5 shrink-0 bg-[#141414]">
                  {modalMemory.tags.filter(t => t !== "pinned").map(tag => (
                    <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full border border-[rgba(255,255,255,0.1)] text-[rgba(255,255,255,0.5)]">
                      {tag}
                    </span>
                  ))}
                </div>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* ── Full-screen Notion Editor overlay ── */}
      {noteEditorOpen && (
        <div className="fixed inset-0 z-[300] flex flex-col bg-[#0d0d0d]">
          {/* Header */}
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-[rgba(255,255,255,0.07)] bg-[#1a1a1a] shrink-0">
            <div className="flex items-center gap-2">
              <PencilLine className="w-4 h-4 text-[rgba(255,255,255,0.5)]" />
              <span className="text-[13px] text-white font-heading font-medium">Add Note</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setNoteEditorOpen(false); setNoteEditorHtml(""); setNoteEditorText(""); }}
                className="px-3 py-1.5 text-[11px] font-heading text-[rgba(255,255,255,0.5)] hover:text-white transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!noteEditorText.trim()}
                onClick={async () => {
                  if (!noteEditorText.trim()) return;
                  try {
                    await fetch("/api/memory/browse", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "add", text: noteEditorText.trim(), agent: "ULTRON", tags: ["note", "user-added"] }),
                    });
                    setNoteEditorOpen(false);
                    setNoteEditorHtml("");
                    setNoteEditorText("");
                    const res = await fetch("/api/memory/browse", {
                      method: "POST",
                      headers: { "Content-Type": "application/json" },
                      body: JSON.stringify({ action: "recent", days: 90, limit: 100 }),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setMemories(data.memories || []);
                    }
                  } catch { /* silent */ }
                }}
                className="px-4 py-1.5 text-[11px] font-heading font-medium rounded-lg border border-[rgba(255,255,255,0.2)] text-white hover:bg-[rgba(255,255,255,0.07)] transition-colors disabled:opacity-30 disabled:cursor-not-allowed"
              >
                Save Note
              </button>
              <button
                type="button"
                onClick={() => { setNoteEditorOpen(false); setNoteEditorHtml(""); setNoteEditorText(""); }}
                className="p-1.5 rounded-lg text-[rgba(255,255,255,0.4)] hover:text-white hover:bg-[rgba(255,255,255,0.07)] transition-all"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Editor */}
          <div className="flex-1 min-h-0">
            <NotionEditor
              onUpdate={(html, text) => { setNoteEditorHtml(html); setNoteEditorText(text); }}
              placeholder="Start writing your note... Use the toolbar above or '/' for commands"
              autoFocus
            />
          </div>
        </div>
      )}
    </div>
  );
}
