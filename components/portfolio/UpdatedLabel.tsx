"use client";

import { useSyncExternalStore } from "react";

/**
 * TASK-367 — "Updated 2 hours ago" for The Builder's Ledger.
 *
 * The server renders an absolute UTC time (deterministic, so hydration matches); after mount the label
 * switches to a relative time against the visitor's clock. A snapshot older than 24 hours says so
 * plainly: the page is serving its last good copy because GitHub could not be reached since.
 */

export const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

const absolute = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  timeZone: "UTC",
  timeZoneName: "short",
});

export function relativeTime(fromMs: number, nowMs: number): string {
  const s = Math.max(0, Math.round((nowMs - fromMs) / 1000));
  if (s < 60) return "just now";
  const units: [number, string][] = [
    [60 * 60 * 24, "day"],
    [60 * 60, "hour"],
    [60, "minute"],
  ];
  for (const [size, name] of units) {
    if (s >= size) {
      const n = Math.floor(s / size);
      return `${n} ${name}${n === 1 ? "" : "s"} ago`;
    }
  }
  return "just now";
}

/* A minute-resolution clock as an external store: the snapshot only changes once a minute, so it is
   stable between renders; the server snapshot is null, which keeps the first render deterministic. */
const MINUTE = 60_000;
const subscribeClock = (tick: () => void) => {
  const id = window.setInterval(tick, MINUTE);
  return () => window.clearInterval(id);
};
const clockSnapshot = () => Math.floor(Date.now() / MINUTE) * MINUTE;
const serverClock = () => null;

export function UpdatedLabel({ fetchedAt }: { fetchedAt: string }) {
  const at = Date.parse(fetchedAt);
  const now = useSyncExternalStore<number | null>(subscribeClock, clockSnapshot, serverClock);

  const stale = now !== null && now - at > STALE_AFTER_MS;
  const when = now === null ? absolute.format(at) : relativeTime(at, now);

  return (
    <p className="bl-updated" data-stale={stale || undefined}>
      <time dateTime={fetchedAt} title={absolute.format(at)}>
        {stale ? `Showing the last saved snapshot · Updated ${when}` : `Updated ${when}`}
      </time>
    </p>
  );
}
