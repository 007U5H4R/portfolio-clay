import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { BuildersLedger, LedgerSkeleton } from "@/components/portfolio/BuildersLedger";
import { LedgerGrid, countText, dayLabel } from "@/components/portfolio/LedgerGrid";
import { STALE_AFTER_MS, UpdatedLabel, relativeTime } from "@/components/portfolio/UpdatedLabel";
import { weekdayOf, type LedgerData, type LedgerDay, type Level } from "@/lib/github/ledger";

/**
 * TASK-367 — The Builder's Ledger UI: labels, relative time, the four screen states and the grid's
 * roving-tabindex keyboard model. The fixture below is synthetic test data, never rendered to users.
 */

/* ---------- fixture ---------- */

/** Oct 28 2026 (Wed) → Nov 10 2026 (Tue): a partial first week, one full week, a partial last week. */
function buildWeeks(): LedgerDay[][] {
  const weeks: LedgerDay[][] = [];
  const start = Date.UTC(2026, 9, 28);
  for (let i = 0; i < 14; i++) {
    const date = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
    const weekday = weekdayOf(date);
    const level = (i % 5) as Level;
    const day: LedgerDay = { date, count: level * 3, level, weekday };
    if (weekday === 0 || weeks.length === 0) weeks.push([]);
    weeks.at(-1)!.push(day);
  }
  return weeks;
}

function ledgerData(overrides: Partial<LedgerData> = {}): LedgerData {
  return {
    login: "007U5H4R",
    avatarUrl: "https://avatars.githubusercontent.com/u/1",
    avatar: null,
    profileUrl: "https://github.com/007U5H4R",
    totalContributions: 1234,
    repositories: 7,
    currentStreak: 1,
    longestStreak: 12,
    weeks: buildWeeks(),
    fetchedAt: new Date().toISOString(),
    ...overrides,
  };
}

/* ---------- browser APIs jsdom lacks ---------- */

beforeEach(() => {
  vi.stubGlobal(
    "IntersectionObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      takeRecords = () => [];
    },
  );
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    },
  );
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/* ---------- labels ---------- */

describe("countText / dayLabel", () => {
  it("words zero, one and many contributions", () => {
    expect(countText(0)).toBe("No contributions");
    expect(countText(1)).toBe("1 contribution");
    expect(countText(12)).toBe("12 contributions");
  });

  it("names the date, the count and the activity level in lower case", () => {
    expect(dayLabel({ date: "2026-10-14", count: 12, level: 3, weekday: 3 })).toBe(
      "October 14, 2026: 12 contributions, high activity",
    );
    expect(dayLabel({ date: "2026-01-01", count: 0, level: 0, weekday: 4 })).toBe(
      "January 1, 2026: No contributions, no activity",
    );
    expect(dayLabel({ date: "2026-12-31", count: 1, level: 1, weekday: 4 })).toBe(
      "December 31, 2026: 1 contribution, low activity",
    );
    expect(dayLabel({ date: "2026-06-01", count: 40, level: 4, weekday: 1 })).toContain("very high activity");
  });
});

/* ---------- relative time ---------- */

describe("relativeTime", () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  const ago = (ms: number) => relativeTime(now - ms, now);

  it("says just now under a minute, and for a clock that runs behind", () => {
    expect(ago(0)).toBe("just now");
    expect(ago(59_000)).toBe("just now");
    expect(relativeTime(now + 60_000, now)).toBe("just now");
  });

  it("counts minutes, hours and days with singular and plural units", () => {
    expect(ago(60_000)).toBe("1 minute ago");
    expect(ago(5 * 60_000)).toBe("5 minutes ago");
    expect(ago(60 * 60_000)).toBe("1 hour ago");
    expect(ago(3 * 60 * 60_000)).toBe("3 hours ago");
    expect(ago(24 * 60 * 60_000)).toBe("1 day ago");
    expect(ago(9 * 24 * 60 * 60_000)).toBe("9 days ago");
  });
});

describe("UpdatedLabel", () => {
  const now = Date.UTC(2026, 11, 25, 12, 0, 0);
  beforeEach(() => {
    vi.useFakeTimers({ now, toFake: ["Date"] });
  });

  it("shows a relative time for a fresh snapshot", () => {
    const fetchedAt = new Date(now - 2 * 60 * 60_000).toISOString();
    const { container } = render(<UpdatedLabel fetchedAt={fetchedAt} />);
    expect(screen.getByText("Updated 2 hours ago")).toBeInTheDocument();
    expect(container.querySelector(".bl-updated")).not.toHaveAttribute("data-stale");
    expect(container.querySelector("time")).toHaveAttribute("dateTime", fetchedAt);
  });

  it("says it is the last saved snapshot once older than STALE_AFTER_MS", () => {
    const fetchedAt = new Date(now - STALE_AFTER_MS - 60 * 60_000).toISOString();
    const { container } = render(<UpdatedLabel fetchedAt={fetchedAt} />);
    expect(screen.getByText("Showing the last saved snapshot · Updated 1 day ago")).toBeInTheDocument();
    expect(container.querySelector(".bl-updated")).toHaveAttribute("data-stale", "true");
  });
});

/* ---------- section states ---------- */

describe("BuildersLedger states", () => {
  it("working: four real metrics and one labelled gridcell per day", () => {
    const data = ledgerData();
    render(<BuildersLedger result={{ status: "ok", data }} />);

    expect(screen.getByRole("heading", { level: 2, name: "Always building." })).toBeInTheDocument();
    const metrics = within(screen.getByRole("list", { name: "GitHub activity at a glance" })).getAllByRole("listitem");
    expect(metrics).toHaveLength(4);
    const metric = (label: string) => screen.getByText(label).closest("li")!;
    expect(metric("Contributions in the last year")).toHaveTextContent("1,234");
    expect(metric("Current streak")).toHaveTextContent("1 day");
    expect(metric("Current streak")).not.toHaveTextContent("1 days");
    expect(metric("Longest streak")).toHaveTextContent("12 days");
    expect(metric("Repositories contributed to")).toHaveTextContent("7");

    const days = data.weeks.flat();
    const cells = screen.getAllByRole("gridcell");
    expect(cells).toHaveLength(days.length);
    for (const day of days) expect(screen.getByRole("gridcell", { name: dayLabel(day) })).toBeInTheDocument();

    expect(screen.queryByText("No public activity in the last year yet.")).not.toBeInTheDocument();
    expect(screen.getByText(/^Updated /)).toBeInTheDocument();
    expect(screen.getByText("@007U5H4R")).toBeInTheDocument();
  });

  it("empty: a zero year says so and still shows the real zeros", () => {
    const weeks = buildWeeks().map((w) => w.map((d) => ({ ...d, count: 0, level: 0 as Level })));
    const data = ledgerData({ totalContributions: 0, currentStreak: 0, longestStreak: 0, repositories: 0, weeks });
    render(<BuildersLedger result={{ status: "ok", data }} />);

    expect(screen.getByText("No public activity in the last year yet.")).toBeInTheDocument();
    expect(screen.getByText("Contributions in the last year").closest("li")).toHaveTextContent("0");
    expect(screen.getByText("Current streak").closest("li")).toHaveTextContent("0 days");
  });

  it("unavailable: a status message and the profile link, no grid and no numbers", () => {
    render(<BuildersLedger result={{ status: "unavailable", reason: "network" }} />);

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("GitHub activity is temporarily unavailable.");
    expect(within(status).getByRole("link", { name: /View on GitHub/ })).toHaveAttribute(
      "href",
      "https://github.com/007U5H4R",
    );
    expect(screen.queryByRole("grid")).not.toBeInTheDocument();
    expect(screen.queryByRole("list", { name: "GitHub activity at a glance" })).not.toBeInTheDocument();
  });

  it("loading: the skeleton is busy and announces itself", () => {
    const { container } = render(<LedgerSkeleton />);
    expect(container.querySelector("section#builders-ledger")).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Loading GitHub activity…");
    expect(screen.queryByRole("gridcell")).not.toBeInTheDocument();
  });
});

/* ---------- keyboard ---------- */

describe("LedgerGrid keyboard", () => {
  const tabbable = () => screen.getAllByRole("gridcell").filter((c) => c.tabIndex === 0);
  const cell = (date: string) => {
    const day = buildWeeks().flat().find((d) => d.date === date)!;
    return screen.getByRole("gridcell", { name: dayLabel(day) });
  };

  it("only the latest day is in the tab order", () => {
    render(<LedgerGrid weeks={buildWeeks()} />);
    expect(tabbable()).toEqual([cell("2026-11-10")]);
  });

  it("arrows move focus and the roving tabindex; Home and End stay within the weekday", () => {
    render(<LedgerGrid weeks={buildWeeks()} />);
    const press = (key: string) => fireEvent.keyDown(document.activeElement!, { key });
    cell("2026-11-10").focus();

    press("ArrowLeft"); // Tue Nov 10 → Tue Nov 3
    expect(document.activeElement).toBe(cell("2026-11-03"));
    expect(tabbable()).toEqual([cell("2026-11-03")]);

    press("ArrowLeft"); // no Tuesday in the partial first week: stays put
    expect(document.activeElement).toBe(cell("2026-11-03"));
    expect(tabbable()).toEqual([cell("2026-11-03")]);

    press("ArrowDown"); // → Wed Nov 4
    expect(document.activeElement).toBe(cell("2026-11-04"));

    press("Home"); // first Wednesday: Oct 28
    expect(document.activeElement).toBe(cell("2026-10-28"));
    expect(tabbable()).toEqual([cell("2026-10-28")]);

    press("End"); // last Wednesday (the final week ends on Tuesday): Nov 4
    expect(document.activeElement).toBe(cell("2026-11-04"));
    expect(tabbable()).toEqual([cell("2026-11-04")]);
  });

  it("the tooltip gives the full date, the count and the level, and says so plainly on a zero day", () => {
    const { container } = render(<LedgerGrid weeks={buildWeeks()} />);
    const tip = container.querySelector<HTMLElement>(".bl-tip")!;

    fireEvent.focus(cell("2026-11-10"));
    expect(tip.dataset.open).toBe("");
    expect(tip.textContent).toBe("November 10, 2026" + "9 contributions" + "High activity");

    fireEvent.focus(cell("2026-10-28"));
    expect(tip.textContent).toBe("October 28, 2026" + "No contributions this day" + "No activity");

    fireEvent.blur(cell("2026-10-28"));
    expect(tip.dataset.open).toBeUndefined();
  });
});
