"use client";

import {
  ResponsiveContainer, LineChart, Line, BarChart, Bar,
  PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend,
} from "recharts";

interface ChartProps {
  type: "line" | "bar" | "pie";
  title?: string;
  data: Record<string, unknown>[];
  xKey?: string;
  yKey?: string;
  colors?: string[];
}

const DEFAULT_COLORS = ["#DA4E24", "#0098F3", "#34C759", "#AF52DE", "#FFD60A", "#FF453A"];

const tooltipStyle = {
  contentStyle: {
    background: "#1a1a1f",
    border: "1px solid rgba(255,255,255,0.1)",
    borderRadius: "8px",
    fontSize: "11px",
    color: "rgba(255,255,255,0.8)",
  },
  itemStyle: { color: "rgba(255,255,255,0.7)" },
};

export default function Chart({ type, title, data, xKey = "name", yKey = "value", colors = DEFAULT_COLORS }: ChartProps) {
  return (
    <div className="space-y-3">
      {title && <h3 className="text-sm font-semibold text-white">{title}</h3>}

      <div className="h-[280px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          {type === "line" ? (
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.35)" }} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.35)" }} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} tickLine={false} />
              <Tooltip {...tooltipStyle} />
              <Line type="monotone" dataKey={yKey} stroke={colors[0]} strokeWidth={2} dot={{ r: 3, fill: colors[0] }} activeDot={{ r: 5 }} />
            </LineChart>
          ) : type === "bar" ? (
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.04)" />
              <XAxis dataKey={xKey} tick={{ fontSize: 10, fill: "rgba(255,255,255,0.35)" }} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "rgba(255,255,255,0.35)" }} axisLine={{ stroke: "rgba(255,255,255,0.06)" }} tickLine={false} />
              <Tooltip {...tooltipStyle} />
              <Bar dataKey={yKey} radius={[4, 4, 0, 0]}>
                {data.map((_, i) => (
                  <Cell key={i} fill={colors[i % colors.length]} />
                ))}
              </Bar>
            </BarChart>
          ) : (
            <PieChart>
              <Pie
                data={data}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                dataKey={yKey}
                nameKey={xKey}
                paddingAngle={2}
                strokeWidth={0}
              >
                {data.map((_, i) => (
                  <Cell key={i} fill={colors[i % colors.length]} />
                ))}
              </Pie>
              <Tooltip {...tooltipStyle} />
              <Legend
                iconType="circle"
                iconSize={6}
                formatter={(value) => <span style={{ color: "rgba(255,255,255,0.6)", fontSize: "11px" }}>{value}</span>}
              />
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}
