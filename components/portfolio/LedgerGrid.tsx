"use client";

import { useEffect, useId, useRef, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { LEVEL_LABELS, monthMarkers, type LedgerDay } from "@/lib/github/ledger";
import { LedgerTooltip } from "./LedgerTooltip";
import { useLedgerMotion } from "./useLedgerMotion";

/**
 * TASK-367 — The Builder's Ledger: the paper contribution grid and its motion engine.
 *
 * Rendering: 7 weekday rows × N week columns of paper tiles. The data arrives already normalised from
 * the server; this component only lays it out, labels it and moves it.
 *
 * Motion lives in `useLedgerMotion` (one rAF loop, refs only); the tooltip in `LedgerTooltip`.
 */

const WEEKDAY_LABELS: Record<number, string> = {
  0: "Sun",
  1: "Mon",
  2: "Tue",
  3: "Wed",
  4: "Thu",
  5: "Fri",
  6: "Sat",
};

const dateFormat = new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" });

export function formatDay(date: string): string {
  return dateFormat.format(new Date(`${date}T00:00:00Z`));
}

export function countText(count: number): string {
  if (count === 0) return "No contributions";
  return `${count} contribution${count === 1 ? "" : "s"}`;
}

/** The accessible name of one tile, e.g. "October 14, 2026: 12 contributions, high activity". */
export function dayLabel(day: LedgerDay): string {
  return `${formatDay(day.date)}: ${countText(day.count)}, ${LEVEL_LABELS[day.level].toLowerCase()}`;
}

/** [weekday][column] → day, or null where the first/last week is partial. */
function toMatrix(weeks: LedgerDay[][]): (LedgerDay | null)[][] {
  const rows: (LedgerDay | null)[][] = Array.from({ length: 7 }, () => Array<LedgerDay | null>(weeks.length).fill(null));
  weeks.forEach((week, col) => {
    for (const day of week) rows[day.weekday]![col] = day;
  });
  return rows;
}

export function LedgerGrid({ weeks }: { weeks: LedgerDay[][] }) {
  const rows = toMatrix(weeks);
  const cols = weeks.length;
  const markers = monthMarkers(weeks);
  const lastWeek = weeks.at(-1) ?? [];
  const latest = lastWeek.at(-1);
  const first = weeks[0]?.[0];
  const total = weeks.reduce((sum, w) => sum + w.reduce((s, d) => s + d.count, 0), 0);

  const summaryId = useId();
  const tipId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  // Mobile: the strip opens on the latest week.
  useEffect(() => {
    const strip = scrollRef.current;
    if (strip) strip.scrollLeft = strip.scrollWidth;
  }, []);

  useLedgerMotion(gridRef, cols);

  /* ---------- tooltip (shared, positioned through refs) ---------- */
  const showTip = (el: HTMLElement) => {
    const tip = tipRef.current;
    const wrap = wrapRef.current;
    if (!tip || !wrap || el.dataset.c === undefined) return;
    const day = rows[Number(el.dataset.r)]?.[Number(el.dataset.c)];
    if (!day) return;
    tip.querySelector("[data-tip-date]")!.textContent = formatDay(day.date);
    tip.querySelector("[data-tip-count]")!.textContent = day.count === 0 ? "No contributions this day" : countText(day.count);
    tip.querySelector("[data-tip-level]")!.textContent = LEVEL_LABELS[day.level];
    tip.dataset.level = String(day.level);
    const w = wrap.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    tip.style.setProperty("--tip-x", `${Math.round(r.left - w.left + r.width / 2)}px`);
    tip.style.setProperty("--tip-y", `${Math.round(r.top - w.top)}px`);
    tip.dataset.open = "";
  };
  const hideTip = () => {
    if (tipRef.current) delete tipRef.current.dataset.open;
  };

  /* ---------- keyboard: roving tabindex ---------- */
  const cellAt = (c: number, r: number) =>
    gridRef.current?.querySelector<HTMLElement>(`[data-c="${c}"][data-r="${r}"]`) ?? null;

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const from = (e.target as HTMLElement).closest<HTMLElement>("[data-c]");
    if (!from) return;
    const c = Number(from.dataset.c);
    const r = Number(from.dataset.r);
    const scan = (sc: number, sr: number, dc: number, dr: number) => {
      for (let cc = sc, rr = sr; cc >= 0 && cc < cols && rr >= 0 && rr < 7; cc += dc, rr += dr) {
        if (rows[rr]?.[cc]) return cellAt(cc, rr);
      }
      return null;
    };
    let next: HTMLElement | null = null;
    switch (e.key) {
      case "ArrowRight":
        next = scan(c + 1, r, 1, 0);
        break;
      case "ArrowLeft":
        next = scan(c - 1, r, -1, 0);
        break;
      case "ArrowDown":
        next = scan(c, r + 1, 0, 1);
        break;
      case "ArrowUp":
        next = scan(c, r - 1, 0, -1);
        break;
      case "Home":
        next = e.ctrlKey && first ? cellAt(0, first.weekday) : scan(0, r, 1, 0);
        break;
      case "End":
        next = e.ctrlKey && latest ? cellAt(cols - 1, latest.weekday) : scan(cols - 1, r, -1, 0);
        break;
      default:
        return;
    }
    e.preventDefault();
    if (!next || next === from) return;
    from.tabIndex = -1;
    next.tabIndex = 0;
    next.focus();
  };

  const onPointerOver = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = (e.target as Element).closest<HTMLElement>("[data-c]");
    if (el) showTip(el);
  };

  return (
    <div className="bl-grid-wrap" ref={wrapRef}>
      <p id={summaryId} className="sr-only">
        {first && latest
          ? `${countText(total)} between ${formatDay(first.date)} and ${formatDay(latest.date)}. Use the arrow keys to move between days, Home and End to jump within a weekday.`
          : "No days to show."}
      </p>
      <div className="bl-grid-scroll" ref={scrollRef}>
        <div className="bl-grid-frame" style={{ "--cols": cols } as CSSProperties}>
          <div className="bl-months" aria-hidden="true">
            {markers.map((m) => (
              <span key={`${m.column}-${m.label}`} style={{ gridColumnStart: m.column + 1 }}>
                {m.label}
              </span>
            ))}
          </div>
          <div className="bl-weekdays" aria-hidden="true">
            {Array.from({ length: 7 }, (_, r) => (
              <span key={r}>{WEEKDAY_LABELS[r] ?? ""}</span>
            ))}
          </div>
          <div
            ref={gridRef}
            role="grid"
            aria-label="Contribution calendar"
            aria-describedby={summaryId}
            className="bl-grid"
            onKeyDown={onKeyDown}
            onFocus={(e) => showTip(e.target as HTMLElement)}
            onBlur={hideTip}
            onPointerOver={onPointerOver}
            onPointerLeave={hideTip}
          >
            {rows.map((cells, r) => (
              <div role="row" className="bl-row" key={r}>
                {cells.map((day, c) =>
                  day ? (
                    <div
                      key={day.date}
                      role="gridcell"
                      className="bl-tile focus-ring"
                      data-c={c}
                      data-r={r}
                      data-level={day.level}
                      tabIndex={day === latest ? 0 : -1}
                      aria-label={dayLabel(day)}
                      aria-describedby={tipId}
                    />
                  ) : (
                    <div key={`void-${c}`} role="presentation" className="bl-void" />
                  ),
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
      <LedgerTooltip ref={tipRef} id={tipId} />
    </div>
  );
}
