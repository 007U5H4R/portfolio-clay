/**
 * TASK-367 — The Builder's Ledger: the pure data model for the GitHub contribution heatmap.
 *
 * Everything here is deterministic and side-effect free (no fetch, no clock), so the streak maths
 * and normalisation are unit-tested in isolation. The network call lives in `fetch-ledger.ts`.
 *
 * Honesty rules (from the brief): nothing here invents a day, a count or a level. Missing days stay
 * missing, future days are dropped, and a malformed payload fails validation instead of rendering.
 */
import { z } from "zod";

export const GITHUB_LOGIN = "007U5H4R";
export const GITHUB_PROFILE_URL = `https://github.com/${GITHUB_LOGIN}`;

/** The GraphQL response shape we rely on, validated before anything is rendered. */
export const contributionResponseSchema = z.object({
  data: z.object({
    user: z
      .object({
        login: z.string(),
        avatarUrl: z.url(),
        contributionsCollection: z.object({
          totalRepositoriesWithContributedCommits: z.number().int().nonnegative(),
          contributionCalendar: z.object({
            totalContributions: z.number().int().nonnegative(),
            weeks: z.array(
              z.object({
                contributionDays: z.array(
                  z.object({
                    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
                    contributionCount: z.number().int().nonnegative(),
                  }),
                ),
              }),
            ),
          }),
        }),
      })
      .nullable(),
  }),
});
export type ContributionResponse = z.infer<typeof contributionResponseSchema>;

/** 0 = no activity … 4 = highest activity. */
export type Level = 0 | 1 | 2 | 3 | 4;

export type LedgerDay = {
  /** ISO calendar date, `YYYY-MM-DD` (GitHub's calendar day, no time component). */
  date: string;
  count: number;
  level: Level;
  /** 0 = Sunday … 6 = Saturday — the row in the grid. */
  weekday: number;
};

export type LedgerData = {
  login: string;
  avatarUrl: string;
  /**
   * The avatar inlined as a `data:` URI at fetch time (the site CSP allows only same-origin and
   * `data:` images), or `null` when it couldn't be fetched — the UI then shows initials.
   */
  avatar: string | null;
  profileUrl: string;
  totalContributions: number;
  repositories: number;
  currentStreak: number;
  longestStreak: number;
  /** Week columns, oldest first; each holds up to 7 days (the first and last can be partial). */
  weeks: LedgerDay[][];
  /** ISO timestamp of the successful fetch this data came from. */
  fetchedAt: string;
};

export const LEVEL_LABELS: Record<Level, string> = {
  0: "No activity",
  1: "Low activity",
  2: "Moderate activity",
  3: "High activity",
  4: "Very high activity",
};

/** UTC day-of-week for an ISO date (dates carry no timezone, so UTC is the stable reading). */
export function weekdayOf(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay();
}

function addDays(date: string, delta: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}

/**
 * Quartile levels relative to this year's own busiest day, the way GitHub buckets its calendar:
 * any activity is at least level 1, and level 4 is reserved for the top quarter of the range.
 */
export function levelFor(count: number, max: number): Level {
  if (count <= 0 || max <= 0) return 0;
  const ratio = count / max;
  if (ratio > 0.75) return 4;
  if (ratio > 0.5) return 3;
  if (ratio > 0.25) return 2;
  return 1;
}

/**
 * Streaks over a chronological, gap-aware day list.
 * - Longest: the longest run of consecutive calendar dates with count > 0.
 * - Current: the run ending on `today`; if `today` has no activity yet, the run ending yesterday
 *   still counts (the day isn't over). A missing date breaks a run — it is never assumed active.
 */
export function computeStreaks(days: { date: string; count: number }[], today: string): { current: number; longest: number } {
  const active = new Set(days.filter((d) => d.count > 0).map((d) => d.date));

  let longest = 0;
  let run = 0;
  let prev: string | null = null;
  for (const d of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    if (d.count > 0) {
      run = prev !== null && addDays(prev, 1) === d.date && run > 0 ? run + 1 : 1;
      longest = Math.max(longest, run);
    } else {
      run = 0;
    }
    prev = d.date;
  }

  let cursor = active.has(today) ? today : addDays(today, -1);
  let current = 0;
  while (active.has(cursor)) {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  return { current, longest };
}

/**
 * Turns a validated GraphQL response into the ledger the UI renders.
 * `today` is the calendar date the fetch ran on (GitHub's calendar ends on it); any later date is
 * dropped rather than shown as an empty future tile. Returns `null` when the user doesn't exist.
 */
export function normaliseLedger(response: ContributionResponse, today: string, fetchedAt: string): LedgerData | null {
  const user = response.data.user;
  if (!user) return null;
  const collection = user.contributionsCollection;

  const raw = collection.contributionCalendar.weeks
    .flatMap((w) => w.contributionDays)
    .filter((d) => d.date <= today)
    .sort((a, b) => a.date.localeCompare(b.date));

  // De-duplicate defensively (the last entry for a date wins) — a repeated date must not double-count.
  const byDate = new Map(raw.map((d) => [d.date, d.contributionCount]));
  const days = [...byDate].map(([date, count]) => ({ date, count }));
  const max = days.reduce((m, d) => Math.max(m, d.count), 0);

  const weeks: LedgerDay[][] = [];
  for (const d of days) {
    const weekday = weekdayOf(d.date);
    const day: LedgerDay = { date: d.date, count: d.count, level: levelFor(d.count, max), weekday };
    const last = weeks.at(-1);
    const lastDay = last?.at(-1);
    // A new column starts on Sunday, or whenever the dates jump (a gap never merges two weeks).
    if (!last || !lastDay || weekday === 0 || weekday <= lastDay.weekday || addDays(lastDay.date, 7) <= d.date) {
      weeks.push([day]);
    } else {
      last.push(day);
    }
  }

  const { current, longest } = computeStreaks(days, today);
  return {
    login: user.login,
    avatarUrl: user.avatarUrl,
    avatar: null,
    profileUrl: `https://github.com/${user.login}`,
    totalContributions: collection.contributionCalendar.totalContributions,
    repositories: collection.totalRepositoriesWithContributedCommits,
    currentStreak: current,
    longestStreak: longest,
    weeks,
    fetchedAt,
  };
}

/** Month labels for the grid header: the column index where each month first appears. */
export function monthMarkers(weeks: LedgerDay[][]): { column: number; label: string }[] {
  const out: { column: number; label: string }[] = [];
  let lastMonth = -1;
  weeks.forEach((week, column) => {
    const first = week.find((d) => d.date.endsWith("-01")) ?? (column === 0 ? week[0] : undefined);
    if (!first) return;
    const month = Number(first.date.slice(5, 7)) - 1;
    if (month === lastMonth) return;
    lastMonth = month;
    out.push({ column, label: new Date(Date.UTC(2000, month, 1)).toLocaleString("en-US", { month: "short", timeZone: "UTC" }) });
  });
  // Drop a leading partial-month label that would collide with the next one.
  if (out.length > 1 && out[1]!.column - out[0]!.column < 3) out.shift();
  return out;
}
