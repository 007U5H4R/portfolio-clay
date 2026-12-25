import type { Ref } from "react";

/**
 * TASK-367 — The Builder's Ledger: the one shared tooltip. `LedgerGrid` fills and positions it
 * through its ref (no React state on hover). Screen readers get the same facts from each tile's
 * accessible name, so the visual tooltip is aria-hidden.
 */
export function LedgerTooltip({ ref, id }: { ref: Ref<HTMLDivElement>; id: string }) {
  return (
    <div ref={ref} id={id} className="bl-tip" role="tooltip" aria-hidden="true">
      <strong data-tip-date="" />
      <span data-tip-count="" />
      <span className="bl-tip-level" data-tip-level="" />
    </div>
  );
}
