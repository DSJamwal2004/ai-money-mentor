"use client";
import { useId, type ReactNode } from "react";
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Line, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { formatCompact, formatWhole } from "@/lib/money";

/** Values are paise unless a chart says otherwise. */
interface Series { key: string; name: string; color: string }
type Row = Record<string, number | string | null>;

function Tip({ active, label, payload, series, title }: { active?: boolean; label?: string | number; payload?: { dataKey?: unknown; value?: unknown }[]; series: Series[]; title: (l: string | number) => string }) {
  const rows = series.flatMap((s) => { const v = payload?.find((p) => p.dataKey === s.key)?.value; return typeof v === "number" ? [{ ...s, v }] : []; });
  if (!active || !rows.length) return null;
  return (
    <div className="rounded-[10px] border bg-surface px-3 py-2 text-sm text-ink shadow-lg">
      <p className="mb-1 text-muted">{title(label ?? "")}</p>
      {rows.map((r) => <p key={r.key} className="flex items-center gap-2"><span className="h-0.5 w-3 rounded" style={{ background: r.color }} /><strong className="num font-semibold">{formatWhole(r.v)}</strong><span className="text-muted">{r.name}</span></p>)}
    </div>
  );
}

export function Legend({ series }: { series: Series[] }) {
  return <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">{series.map((s) => <li key={s.key} className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-[3px]" style={{ background: s.color }} />{s.name}</li>)}</ul>;
}

/** Every chart has the same numbers as a table, for screen readers and for anyone who prefers one. */
function Table({ caption, first, rows, x, series, format }: { caption: string; first: string; rows: Row[]; x: string; series: Series[]; format: (v: string | number) => string }) {
  return (
    <details className="mt-3 text-sm">
      <summary className="w-fit py-1 font-medium text-brand">View as table</summary>
      <div className="mt-2 max-h-72 overflow-auto rounded-[10px] border">
        <table className="num w-full text-left">
          <caption className="sr-only">{caption}</caption>
          <thead className="sticky top-0 bg-sunken"><tr><th className="px-3 py-2 font-medium">{first}</th>{series.map((s) => <th key={s.key} className="px-3 py-2 text-right font-medium">{s.name}</th>)}</tr></thead>
          <tbody>{rows.map((r) => <tr key={String(r[x])} className="border-t"><th scope="row" className="px-3 py-1.5 font-normal">{format(r[x]!)}</th>{series.map((s) => <td key={s.key} className="px-3 py-1.5 text-right">{typeof r[s.key] === "number" ? formatWhole(r[s.key] as number) : "–"}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}
const tick = { fill: "var(--muted)", fontSize: 13 };

export function FlowChart({ data }: { data: { label: string; income: number; spending: number }[] }) {
  const series: Series[] = [{ key: "income", name: "Income", color: "var(--income)" }, { key: "spending", name: "Spending", color: "var(--spend)" }];
  return (
    <figure>
      <figcaption className="mb-3"><Legend series={series} /></figcaption>
      <div className="h-60">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} barGap={2} margin={{ top: 4, right: 0, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: "var(--line)" }} tick={tick} />
            <YAxis tickFormatter={formatCompact} width={62} tickLine={false} axisLine={false} tick={tick} />
            <Tooltip cursor={{ fill: "var(--tint)", opacity: 0.6 }} content={<Tip series={series} title={String} />} />
            {series.map((s) => <Bar key={s.key} dataKey={s.key} fill={s.color} maxBarSize={22} radius={[4, 4, 0, 0]} animationDuration={500} />)}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <Table caption="Income and spending by month" first="Month" rows={data} x="label" series={series} format={String} />
    </figure>
  );
}

/** The month as one line: spent so far, then bills already scheduled, against what is available. Drawn on the dark hero panel. */
export function MonthLine({ data, today, days, available }: { data: { day: number; spent: number | null; due: number | null }[]; today: number; days: number; available: number | null }) {
  const series: Series[] = [{ key: "spent", name: "Spent", color: "#ffffff" }, { key: "due", name: "With scheduled bills", color: "var(--hero-soft)" }];
  const now = data[today - 1]?.spent ?? 0;
  const top = Math.max(available ?? 0, ...data.map((d) => Math.max(d.spent ?? 0, d.due ?? 0)), 100);
  return (
    <figure className="on-hero">
      <div className="h-52 sm:h-60 lg:h-72">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 26, right: 10, left: 10, bottom: 0 }} accessibilityLayer>
            <XAxis dataKey="day" type="number" domain={[1, days]} ticks={[1, 5, 10, 15, 20, 25, days]} tickLine={false} axisLine={{ stroke: "rgb(255 255 255 / 0.25)" }} tick={{ fill: "var(--hero-soft)", fontSize: 13 }} />
            <YAxis hide domain={[0, top * 1.05]} />
            <Tooltip cursor={{ stroke: "rgb(255 255 255 / 0.4)" }} content={<Tip series={series} title={(d) => `Day ${d}`} />} />
            {available !== null && available > 0 && <ReferenceLine y={available} stroke="var(--hero-soft)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: `Available ${formatCompact(available)}`, position: "insideTopLeft", dy: -22, fill: "#ffffff", fontSize: 14 }} />}
            <Area dataKey="spent" type="linear" stroke="#ffffff" strokeWidth={2.5} fill="#ffffff" fillOpacity={0.09} animationDuration={700} activeDot={{ r: 4 }} />
            <Line dataKey="due" type="stepAfter" stroke="var(--hero-soft)" strokeWidth={2} strokeDasharray="2 4" strokeLinecap="round" dot={false} isAnimationActive={false} />
            <ReferenceDot x={today} y={now} r={6} fill="var(--marigold)" stroke="var(--hero)" strokeWidth={2} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm text-hero-soft">
        <span className="flex items-center gap-1.5"><span aria-hidden className="h-0.5 w-4 rounded bg-white" />Spent so far</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="size-2.5 rounded-full bg-marigold" />Today</span>
        <span className="flex items-center gap-1.5"><span aria-hidden className="w-4 border-t-2 border-dotted border-hero-soft" />Scheduled bills</span>
      </figcaption>
    </figure>
  );
}

/** Lines over time. Values in rupees are converted by the caller. The first series gets a light fill. */
export function TrendChart({ data, x, series, format, caption, first, reference, children }: { data: Row[]; x: string; series: Series[]; format: (v: string | number) => string; caption: string; first: string; reference?: { value: number; label: string }; children?: ReactNode }) {
  const id = useId();
  return (
    <figure aria-labelledby={id}>
      <figcaption id={id} className="mb-3 flex flex-wrap items-center justify-between gap-2"><span className="sr-only">{caption}</span>{series.length > 1 && <Legend series={series} />}{children}</figcaption>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          <ComposedChart data={data} margin={{ top: 22, right: 8, left: 0, bottom: 0 }} accessibilityLayer>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey={x} tickFormatter={format} tickLine={false} axisLine={{ stroke: "var(--line)" }} tick={tick} minTickGap={28} />
            <YAxis tickFormatter={formatCompact} width={68} tickLine={false} axisLine={false} tick={tick} />
            <Tooltip cursor={{ stroke: "var(--muted)" }} content={<Tip series={series} title={format} />} />
            {series.map((s, i) => <Area key={s.key} dataKey={s.key} stroke={s.color} strokeWidth={2} fill={s.color} fillOpacity={i === 0 ? 0.1 : 0} dot={false} activeDot={{ r: 4, stroke: "var(--surface)", strokeWidth: 2 }} animationDuration={400} />)}
            {reference && <ReferenceLine y={reference.value} ifOverflow="extendDomain" stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" label={{ value: reference.label, position: "insideTopLeft", dy: -20, fill: "var(--ink)", fontSize: 13 }} />}
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <Table caption={caption} first={first} rows={data} x={x} series={series} format={format} />
    </figure>
  );
}
