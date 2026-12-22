"use client";
// Graphiques Recharts. Ils n'affichent que des valeurs déjà calculées par lib/metrics.ts.
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { BridgeStep, MonthlyPoint, PilotPoint, StageBucket } from "@/lib/metrics";

const nf1 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nf2 = new Intl.NumberFormat("fr-FR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const meur = (keur: number) => `${nf1.format(keur / 1000)} M€`;

const axisProps = {
  stroke: "var(--axis)",
  tick: { fill: "var(--subtle)", fontSize: 11 },
  tickLine: false,
} as const;

const tooltipStyle = {
  contentStyle: {
    background: "var(--surface)",
    border: "1px solid var(--border)",
    borderRadius: 8,
    fontSize: 12,
    color: "var(--foreground)",
  },
  labelStyle: { color: "var(--muted-foreground)", marginBottom: 4 },
  itemStyle: { color: "var(--foreground)", padding: 0 },
  cursor: { fill: "var(--surface-2)", stroke: "var(--axis)" },
};

// ----------------------------------------------------------- Pont de valeur

const STEP_LABEL: Record<BridgeStep["key"], string> = {
  entry: "Entrée",
  organic: "Organique",
  addOns: "Add-ons",
  multiple: "Multiple",
  debt: "Dette",
  now: "Actuelle",
};

export function BridgeChart({ steps, nowLabel }: { steps: BridgeStep[]; nowLabel?: string }) {
  const data = steps.map((s) => ({
    ...s,
    label: s.key === "now" && nowLabel ? nowLabel : STEP_LABEL[s.key],
    range: [s.start / 1000, s.end / 1000] as [number, number],
  }));
  return (
    <ResponsiveContainer width="100%" height={280}>
      <BarChart data={data} margin={{ top: 20, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="label" {...axisProps} interval={0} />
        <YAxis {...axisProps} axisLine={false} width={44} tickFormatter={(v: number) => nf1.format(v)} />
        <Tooltip
          {...tooltipStyle}
          formatter={(_v, _n, item) => {
            const s = item.payload as BridgeStep;
            return [s.total ? meur(s.value) : `${s.value > 0 ? "+" : ""}${meur(s.value)}`, s.total ? "Equity à 100 %" : "Contribution"];
          }}
        />
        <Bar dataKey="range" radius={4} maxBarSize={56} isAnimationActive={false}>
          {data.map((d) => (
            <Cell
              key={d.key}
              fill={d.total ? "var(--neutral-bar)" : d.value >= 0 ? "var(--diverging-pos)" : "var(--diverging-neg)"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

// ----------------------------------------------------------------- MOIC

export function MoicChart({ rows }: { rows: { name: string; moic: number }[] }) {
  return (
    <ResponsiveContainer width="100%" height={Math.max(220, rows.length * 32)}>
      <BarChart data={rows} layout="vertical" margin={{ top: 4, right: 32, left: 8, bottom: 0 }}>
        <CartesianGrid horizontal={false} stroke="var(--grid)" />
        <XAxis type="number" {...axisProps} allowDecimals={false} domain={[0, "auto"]} tickFormatter={(v: number) => `${v}x`} />
        <YAxis type="category" dataKey="name" {...axisProps} axisLine={false} width={130} />
        <Tooltip {...tooltipStyle} formatter={(v) => [`${nf2.format(Number(v))}x`, "MOIC brut"]} />
        <ReferenceLine x={1} stroke="var(--muted-foreground)" strokeDasharray="4 3" label={{ value: "1,0x", fill: "var(--subtle)", fontSize: 11, position: "top" }} />
        <Bar dataKey="moic" fill="var(--series-1)" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}

// ------------------------------------------------------ Réel / budget / BP

export function FinancialChart({ series, metricLabel }: { series: MonthlyPoint[]; metricLabel: string }) {
  const data = series.map((p) => ({
    period: p.period,
    actual: p.actual === null ? null : p.actual / 1000,
    budget: p.budget === null ? null : p.budget / 1000,
    bp: p.bp === null ? null : p.bp / 1000,
  }));
  const fmt = (v: unknown) => (v === null || v === undefined ? "–" : `${nf1.format(Number(v))} M€`);
  return (
    <ResponsiveContainer width="100%" height={260}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="period" {...axisProps} minTickGap={32} />
        <YAxis {...axisProps} axisLine={false} width={48} tickFormatter={(v: number) => nf1.format(v)} />
        <Tooltip {...tooltipStyle} formatter={(v, n) => [fmt(v), n]} labelFormatter={(l) => `${metricLabel} mensuel · ${l}`} />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--muted-foreground)" }} />
        <Line type="monotone" dataKey="actual" name="Réel" stroke="var(--series-1)" strokeWidth={2} dot={false} connectNulls isAnimationActive={false} />
        <Line type="monotone" dataKey="budget" name="Budget" stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="bp" name="Business plan" stroke="var(--series-3)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ------------------------------------------------------ Pilote vs témoin

export function PilotChart({ series, kpiName, percent }: { series: PilotPoint[]; kpiName: string; percent?: boolean }) {
  const fmt = (v: unknown) =>
    percent
      ? `${new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 }).format(Number(v) * 100)} %`
      : new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 3 }).format(Number(v));
  return (
    <ResponsiveContainer width="100%" height={200}>
      <LineChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="period" {...axisProps} minTickGap={28} />
        <YAxis {...axisProps} axisLine={false} width={52} domain={["auto", "auto"]} tickFormatter={fmt} />
        <Tooltip {...tooltipStyle} formatter={(v, n) => [fmt(v), n]} labelFormatter={(l) => `${kpiName} · ${l}`} />
        <Legend iconType="plainline" wrapperStyle={{ fontSize: 12, color: "var(--muted-foreground)" }} />
        <Line type="monotone" dataKey="pilot" name="Pilote" stroke="var(--series-1)" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="control" name="Témoin" stroke="var(--series-2)" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

// ------------------------------------------------------- Entonnoir L0 → L5

export function FunnelChart({ buckets }: { buckets: StageBucket[] }) {
  const data = buckets.map((b) => ({ stage: b.stage, target: b.target / 1000, forecast: b.forecast / 1000, proven: b.proven / 1000 }));
  return (
    <ResponsiveContainer width="100%" height={240}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barGap={2}>
        <CartesianGrid vertical={false} stroke="var(--grid)" />
        <XAxis dataKey="stage" {...axisProps} />
        <YAxis {...axisProps} axisLine={false} width={40} tickFormatter={(v: number) => nf1.format(v)} />
        <Tooltip {...tooltipStyle} formatter={(v, n) => [`${nf1.format(Number(v))} M€`, n]} />
        <Legend wrapperStyle={{ fontSize: 12, color: "var(--muted-foreground)" }} />
        <Bar dataKey="target" name="EBITDA cible" fill="var(--series-1)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar dataKey="forecast" name="EBITDA en prévision" fill="var(--series-2)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
        <Bar dataKey="proven" name="EBITDA prouvé (validé DAF)" fill="var(--series-3)" radius={[4, 4, 0, 0]} maxBarSize={22} isAnimationActive={false} />
      </BarChart>
    </ResponsiveContainer>
  );
}
