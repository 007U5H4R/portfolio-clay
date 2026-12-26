import { Clock } from "lucide-react";
import { LedgerGrid } from "@/components/portfolio/LedgerGrid";
import { ProfileLink } from "@/components/portfolio/LedgerIdentity";
import { UpdatedLabel } from "@/components/portfolio/UpdatedLabel";
import type { LedgerData } from "@/lib/github/ledger";

/**
 * TASK-367 — the ledger sheet: the folded paper page that holds the calendar (working / empty),
 * or the honest "unavailable" message (error). Both keep the same paper so nothing jumps.
 */

function Legend() {
  return (
    <div className="bl-legend" aria-hidden="true">
      <span>Less activity</span>
      {[0, 1, 2, 3, 4].map((l) => (
        <span key={l} className="bl-legend-tile" data-level={l} />
      ))}
      <span>More activity</span>
    </div>
  );
}

export function LedgerSheet({ data }: { data: LedgerData }) {
  const empty = data.totalContributions === 0;
  return (
    <div className="bl-sheet">
      {empty ? <p className="bl-empty">No public activity in the last year yet.</p> : null}
      <LedgerGrid weeks={data.weeks} />
      <div className="bl-sheet-foot">
        <Legend />
        <div className="bl-sheet-meta">
          <Clock aria-hidden="true" size={14} strokeWidth={2} />
          <UpdatedLabel fetchedAt={data.fetchedAt} />
          <span className="bl-meta-rule" aria-hidden="true" />
          <p className="bl-tagline">Built in public. Driven by curiosity.</p>
        </div>
      </div>
    </div>
  );
}

export function LedgerSheetUnavailable() {
  return (
    <div className="bl-sheet bl-sheet-error" role="status">
      <p className="bl-error">GitHub activity is temporarily unavailable.</p>
      <ProfileLink className="bl-error-link" />
    </div>
  );
}

export function LedgerSheetSkeleton() {
  return (
    <div className="bl-sheet" aria-hidden="true">
      <div className="bl-bone bl-bone-grid" />
    </div>
  );
}
