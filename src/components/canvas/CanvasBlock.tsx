"use client";

import dynamic from "next/dynamic";
import { cn } from "@/lib/utils";

const ComparisonTable = dynamic(() => import("./ComparisonTable"), { ssr: false });
const KanbanBoard = dynamic(() => import("./KanbanBoard"), { ssr: false });
const ScoreCard = dynamic(() => import("./ScoreCard"), { ssr: false });
const ContentCalendar = dynamic(() => import("./ContentCalendar"), { ssr: false });
const SequenceBuilder = dynamic(() => import("./SequenceBuilder"), { ssr: false });
const PricingCards = dynamic(() => import("./PricingCards"), { ssr: false });
const ChartComponent = dynamic(() => import("./Chart"), { ssr: false });
const Timeline = dynamic(() => import("./Timeline"), { ssr: false });
const HTMLPreview = dynamic(() => import("./HTMLPreview"), { ssr: false });
const FunnelChart = dynamic(() => import("./FunnelChart"), { ssr: false });

interface CanvasBlockProps {
  type: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: Record<string, any>;
  loading?: boolean;
}

function Skeleton() {
  return (
    <div className="rounded-xl border border-white/[0.06] p-5 space-y-3 animate-pulse">
      <div className="h-4 w-1/3 rounded bg-white/[0.06]" />
      <div className="space-y-2">
        <div className="h-3 w-full rounded bg-white/[0.04]" />
        <div className="h-3 w-5/6 rounded bg-white/[0.04]" />
        <div className="h-3 w-4/6 rounded bg-white/[0.04]" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        <div className="h-20 rounded-lg bg-white/[0.03]" />
        <div className="h-20 rounded-lg bg-white/[0.03]" />
        <div className="h-20 rounded-lg bg-white/[0.03]" />
      </div>
    </div>
  );
}

function FallbackJSON({ type, data }: { type: string; data: Record<string, unknown> }) {
  return (
    <div className="rounded-xl border border-white/[0.06] p-4 space-y-2">
      <div className="flex items-center gap-2">
        <span className="text-[10px] px-2 py-0.5 rounded bg-[rgba(255,214,10,0.1)] text-[#FFD60A] border border-[rgba(255,214,10,0.2)] font-mono">
          {type}
        </span>
        <span className="text-[10px] text-white/30">Unknown block type</span>
      </div>
      <pre className="text-[10px] text-white/40 font-mono overflow-auto max-h-[200px] bg-white/[0.02] rounded-lg p-3 border border-white/[0.04]">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const REGISTRY: Record<string, React.ComponentType<any>> = {
  comparison_table: ComparisonTable,
  kanban: KanbanBoard,
  score_card: ScoreCard,
  content_calendar: ContentCalendar,
  sequence: SequenceBuilder,
  pricing_cards: PricingCards,
  chart: ChartComponent,
  timeline: Timeline,
  html_preview: HTMLPreview,
  funnel: FunnelChart,
};

export default function CanvasBlock({ type, data, loading }: CanvasBlockProps) {
  if (loading) return <Skeleton />;

  const Component = REGISTRY[type];

  if (!Component) return <FallbackJSON type={type} data={data} />;

  return (
    <div className={cn("rounded-xl border border-white/[0.06] p-5 bg-white/[0.01]")}>
      <Component {...data} />
    </div>
  );
}

export { REGISTRY };
