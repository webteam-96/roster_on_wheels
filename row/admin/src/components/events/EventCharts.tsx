"use client";

// Charts for the Events analytics, reports and finance pages, on AG colours. Drawn once, no animation (owner, 1 Dec:
// nothing moves on hover); the tooltip only reads values out.

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AG } from "@/components/ag/AgUi";
import type { AgShareItem } from "@/components/ag/AgCharts";

const axis = { fontSize: 12, fill: AG.muted };
const tip = { contentStyle: { borderRadius: 10, border: `1px solid ${AG.line}`, boxShadow: "none", fontSize: 13 } };

export interface Series { key: string; label: string; color: string }

/** A time line of counts per day: filled area for the main series, line-only area for the rest. */
export function DailyArea({ rows, x, series, label, format }: {
  rows: Record<string, string | number>[]; x: string; series: Series[]; label: string; format?: (v: string) => string;
}) {
  return (
    <div role="img" aria-label={label} className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={rows} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
          <CartesianGrid stroke={AG.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: AG.line }} tickFormatter={format} minTickGap={24} />
          <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} />
          <Tooltip {...tip} labelFormatter={(v) => (format ? format(String(v)) : String(v))} />
          <Legend iconType="circle" wrapperStyle={{ fontSize: 13, color: AG.muted }} />
          {series.map((s, i) => (
            <Area key={s.key} isAnimationActive={false} type="monotone" dataKey={s.key} name={s.label} stroke={s.color} strokeWidth={2}
              fill={s.color} fillOpacity={i === 0 ? 0.14 : 0} />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Columns per category (hour, month): one or more series side by side. */
export function Columns({ rows, x, series, label, height = 240, format, xFormat }: {
  rows: Record<string, string | number>[]; x: string; series: Series[]; label: string; height?: number; format?: (v: number) => string; xFormat?: (v: string) => string;
}) {
  return (
    <div role="img" aria-label={label} className="w-full" style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: format ? 8 : -12, bottom: 0 }} barGap={2}>
          <CartesianGrid stroke={AG.line} strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey={x} tick={axis} tickLine={false} axisLine={{ stroke: AG.line }} tickFormatter={xFormat} minTickGap={16} />
          <YAxis tick={axis} tickLine={false} axisLine={false} allowDecimals={false} tickFormatter={format} width={format ? 72 : 40} />
          <Tooltip {...tip} cursor={{ fill: AG.softer }} formatter={format ? (v) => format(Number(v)) : undefined} labelFormatter={(v) => (xFormat ? xFormat(String(v)) : String(v))} />
          {series.length > 1 && <Legend iconType="circle" wrapperStyle={{ fontSize: 13, color: AG.muted }} />}
          {series.map((s) => <Bar key={s.key} isAnimationActive={false} dataKey={s.key} name={s.label} fill={s.color} radius={[4, 4, 0, 0]} maxBarSize={36} />)}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** A count map ({ status: n }) as share items, largest first. */
export function shareOf(map: Record<string, number>, label: (k: string) => string, fmt: (n: number) => string): AgShareItem[] {
  return Object.entries(map).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1])
    .map(([k, v]) => ({ id: k, name: label(k), value: v, display: fmt(v) }));
}
