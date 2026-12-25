import type { ReactNode } from "react";
import { Flame, Layers, Trophy } from "lucide-react";
import { GithubMark } from "@/components/portfolio/GithubMark";
import type { LedgerData } from "@/lib/github/ledger";

/** TASK-367 — the four folded metric cards. Every value comes from the normalised ledger data. */

const nf = new Intl.NumberFormat("en-US");

type Metric = { icon: ReactNode; value: string; label: string; unit?: string };

function metricsFor(d: LedgerData): Metric[] {
  const days = (n: number) => (n === 1 ? "day" : "days");
  return [
    { icon: <GithubMark />, value: nf.format(d.totalContributions), label: "Contributions in the last year" },
    { icon: <Flame aria-hidden="true" />, value: nf.format(d.currentStreak), unit: days(d.currentStreak), label: "Current streak" },
    { icon: <Trophy aria-hidden="true" />, value: nf.format(d.longestStreak), unit: days(d.longestStreak), label: "Longest streak" },
    { icon: <Layers aria-hidden="true" />, value: nf.format(d.repositories), label: "Repositories contributed to" },
  ];
}

export function LedgerMetrics({ data }: { data: LedgerData }) {
  return (
    <ul className="bl-metrics" aria-label="GitHub activity at a glance">
      {metricsFor(data).map((m) => (
        <li key={m.label} className="bl-metric">
          <span className="bl-metric-icon">{m.icon}</span>
          <span className="bl-metric-value">
            {m.value}
            {m.unit ? <span className="bl-metric-unit"> {m.unit}</span> : null}
          </span>
          <span className="bl-metric-label">{m.label}</span>
        </li>
      ))}
    </ul>
  );
}

/** The loading footprint of the same row. */
export function LedgerMetricsSkeleton() {
  return (
    <ul className="bl-metrics" aria-hidden="true">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="bl-metric bl-bone" />
      ))}
    </ul>
  );
}
