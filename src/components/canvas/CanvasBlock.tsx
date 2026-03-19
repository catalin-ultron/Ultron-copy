"use client";

import dynamic from "next/dynamic";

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
    <div className="rounded-2xl border border-white/[0.06] p-6 space-y-4 overflow-hidden relative">
      {/* Shimmer overlay */}
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_2s_infinite] bg-gradient-to-r from-transparent via-white/[0.03] to-transparent" />

      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-lg bg-white/[0.04]" />
        <div className="h-4 w-1/4 rounded-md bg-white/[0.04]" />
      </div>
      <div className="space-y-2.5">
        <div className="h-3 w-full rounded bg-white/[0.03]" />
        <div className="h-3 w-5/6 rounded bg-white/[0.03]" />
        <div className="h-3 w-3/4 rounded bg-white/[0.03]" />
      </div>
      <div className="grid grid-cols-3 gap-3 pt-2">
        <div className="h-24 rounded-xl bg-white/[0.02] border border-white/[0.03]" />
        <div className="h-24 rounded-xl bg-white/[0.02] border border-white/[0.03]" />
        <div className="h-24 rounded-xl bg-white/[0.02] border border-white/[0.03]" />
      </div>

      <style jsx>{`
        @keyframes shimmer {
          100% { transform: translateX(200%); }
        }
      `}</style>
    </div>
  );
}

function FallbackJSON({ type, data }: { type: string; data: Record<string, unknown> }) {
  return (
    <div className="rounded-2xl border border-white/[0.06] p-5 space-y-3 bg-gradient-to-b from-white/[0.02] to-transparent">
      <div className="flex items-center gap-2.5">
        <span className="text-[10px] px-2.5 py-1 rounded-md bg-amber-500/10 text-amber-400 border border-amber-500/15 font-mono font-bold">
          {type}
        </span>
        <span className="text-[10px] text-white/25">Unknown component type</span>
      </div>
      <pre className="text-[10px] text-white/35 font-mono overflow-auto max-h-[200px] bg-white/[0.01] rounded-xl p-4 border border-white/[0.04] leading-relaxed">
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
    <div className="rounded-2xl border border-white/[0.06] p-6 bg-gradient-to-b from-white/[0.015] to-transparent">
      <Component {...data} />
    </div>
  );
}

export { REGISTRY };
