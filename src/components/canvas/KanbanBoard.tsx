"use client";

interface KanbanCard {
  id: string;
  title: string;
  subtitle?: string;
  score?: number;
  note?: string;
  tags?: string[];
}

interface KanbanColumn {
  id: string;
  name: string;
  cards: KanbanCard[];
}

interface KanbanBoardProps {
  columns: KanbanColumn[];
}

function scoreRing(score?: number) {
  if (score === undefined) return null;
  const color = score >= 70 ? "#34C759" : score >= 40 ? "#FFD60A" : "#FF453A";
  return (
    <div
      className="w-7 h-7 rounded-full flex items-center justify-center text-[9px] font-bold flex-shrink-0"
      style={{
        background: `conic-gradient(${color} ${score * 3.6}deg, rgba(255,255,255,0.06) 0deg)`,
      }}
    >
      <div className="w-5 h-5 rounded-full bg-[#0a0a0f] flex items-center justify-center" style={{ color }}>
        {score}
      </div>
    </div>
  );
}

const columnColors: Record<string, string> = {
  new: "#0098F3",
  contacted: "#AF52DE",
  qualified: "#FFD60A",
  won: "#34C759",
  lost: "#FF453A",
};

function getColumnColor(name: string): string {
  const key = name.toLowerCase();
  return columnColors[key] || "#DA4E24";
}

export default function KanbanBoard({ columns }: KanbanBoardProps) {
  return (
    <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(200px, 1fr))` }}>
      {columns.map((col) => {
        const color = getColumnColor(col.name);
        return (
          <div key={col.id} className="space-y-2">
            <div className="flex items-center justify-between px-3 py-2 rounded-lg" style={{ background: `${color}08`, borderLeft: `2px solid ${color}` }}>
              <span className="text-xs font-semibold text-white">{col.name}</span>
              <span
                className="text-[10px] font-mono px-1.5 py-0.5 rounded"
                style={{ background: `${color}15`, color }}
              >
                {col.cards.length}
              </span>
            </div>
            <div className="space-y-2">
              {col.cards.map((card) => (
                <div
                  key={card.id}
                  className="border border-white/[0.06] rounded-lg p-3 space-y-2 hover:border-white/[0.12] transition-all hover:bg-white/[0.01] cursor-default"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-medium text-white truncate">{card.title}</p>
                      {card.subtitle && (
                        <p className="text-[10px] text-white/40 truncate mt-0.5">{card.subtitle}</p>
                      )}
                    </div>
                    {scoreRing(card.score)}
                  </div>
                  {card.note && (
                    <p className="text-[10px] text-white/35 line-clamp-2">{card.note}</p>
                  )}
                  {card.tags && card.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {card.tags.map((tag) => (
                        <span
                          key={tag}
                          className="text-[9px] px-1.5 py-0.5 rounded bg-white/[0.04] text-white/40 border border-white/[0.06]"
                        >
                          {tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}
