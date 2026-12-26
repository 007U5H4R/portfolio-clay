import type { ReactNode } from "react";
import { Container } from "@/components/layout/Container";
import { TornEdge } from "@/components/paper";
import { LedgerIdentity } from "@/components/portfolio/LedgerIdentity";
import { LedgerMetrics, LedgerMetricsSkeleton } from "@/components/portfolio/LedgerMetrics";
import { LedgerSheet, LedgerSheetSkeleton, LedgerSheetUnavailable } from "@/components/portfolio/LedgerSheet";
import type { LedgerResult } from "@/lib/github/fetch-ledger";

/**
 * TASK-367 — section#builders-ledger: "The Builder's Ledger", a live GitHub contribution calendar
 * folded out of paper (spec: docs/specs/builders-ledger-design.md).
 *
 * Server component and layout only. The data is fetched on the server (`lib/github/fetch-ledger.ts`)
 * and arrives here already normalised; nothing here invents a number. The parts:
 *   LedgerIdentity — GitHub badge, @handle, "View on GitHub"
 *   LedgerMetrics  — the four folded metric cards
 *   LedgerSheet    — the calendar sheet (LedgerGrid + useLedgerMotion + LedgerTooltip), legend, "Updated …"
 * Four states: working, empty (real zeros + a plain line), error (no grid, the profile link), and
 * loading (`LedgerSkeleton`, the same footprint). A snapshot older than 24h says so (`UpdatedLabel`).
 *
 * Layout (builders-ledger.css): ≥ 1200 a split header — copy + identity left, metrics + the builder's
 * desk right, the sheet under the metrics; 640–1099 copy beside the desk, metrics and sheet full width;
 * < 640 one column, the desk omitted.
 */

const ART = "/media/builders-ledger";

function Shell({ children, identity, busy }: { children: ReactNode; identity: ReactNode; busy?: boolean }) {
  return (
    <section id="builders-ledger" className="bl-ledger" aria-labelledby="bl-ledger-h" aria-busy={busy || undefined}>
      <TornEdge fill="paper" />
      <div className="bl-scenery" aria-hidden="true" />
      <Container className="bl-wrap">
        <div className="bl-layout">
          <header className="bl-intro">
            <p className="pf-eyebrow bl-tab">07 — The Builder&rsquo;s Ledger</p>
            <h2 id="bl-ledger-h" className="bl-h">
              Always building.
            </h2>
            <p className="bl-lede">One commit at a time.</p>
            <p className="bl-sub">A year of experiments, ideas and things shipped.</p>
            {identity}
          </header>
          <div className="bl-art" aria-hidden="true">
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-optimised WebP cutouts, no remote loader */}
            <img className="ee-img ee-l" src={`${ART}/builder-desk-light-v3.webp`} alt="" width={1200} height={797} loading="lazy" decoding="async" draggable={false} />
            {/* eslint-disable-next-line @next/next/no-img-element -- pre-optimised WebP cutouts, no remote loader */}
            <img className="ee-img ee-d" src={`${ART}/builder-desk-dark-v3.webp`} alt="" width={1200} height={797} loading="lazy" decoding="async" draggable={false} />
          </div>
          {children}
        </div>
      </Container>
    </section>
  );
}

export function BuildersLedger({ result }: { result: LedgerResult }) {
  if (result.status !== "ok") {
    return (
      <Shell identity={<LedgerIdentity data={null} />}>
        <LedgerSheetUnavailable />
      </Shell>
    );
  }
  return (
    <Shell identity={<LedgerIdentity data={result.data} />}>
      <LedgerMetrics data={result.data} />
      <LedgerSheet data={result.data} />
    </Shell>
  );
}

/** Loading: a paper skeleton with the working state's footprint, so nothing jumps when data lands. */
export function LedgerSkeleton() {
  return (
    <Shell
      busy
      identity={
        <div className="bl-identity bl-skeleton" aria-hidden="true">
          <div className="bl-handle">
            <span className="bl-badge bl-bone" />
            <span className="bl-bone bl-bone-line" />
          </div>
        </div>
      }
    >
      <LedgerMetricsSkeleton />
      <LedgerSheetSkeleton />
      <p className="sr-only" role="status">
        Loading GitHub activity…
      </p>
    </Shell>
  );
}
