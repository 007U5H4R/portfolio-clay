import { describe, expect, it, vi } from "vitest";
import { computeStreaks, levelFor, monthMarkers, normaliseLedger, weekdayOf, type ContributionResponse } from "@/lib/github/ledger";
import { fetchLedger, inlineAvatar } from "@/lib/github/fetch-ledger";

function days(start: string, counts: number[]) {
  const out: { date: string; count: number }[] = [];
  const d = new Date(`${start}T00:00:00Z`);
  for (const count of counts) {
    out.push({ date: d.toISOString().slice(0, 10), count });
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}

function response(list: { date: string; count: number }[], extra: Partial<{ total: number; repos: number }> = {}): ContributionResponse {
  return {
    data: {
      user: {
        login: "007U5H4R",
        avatarUrl: "https://avatars.githubusercontent.com/u/1?v=4",
        contributionsCollection: {
          totalRepositoriesWithContributedCommits: extra.repos ?? 3,
          contributionCalendar: {
            totalContributions: extra.total ?? list.reduce((s, d) => s + d.count, 0),
            weeks: [{ contributionDays: list.map((d) => ({ date: d.date, contributionCount: d.count })) }],
          },
        },
      },
    },
  };
}

describe("levelFor", () => {
  it("maps zero to level 0 and any activity to at least level 1", () => {
    expect(levelFor(0, 10)).toBe(0);
    expect(levelFor(1, 100)).toBe(1);
    expect(levelFor(3, 10)).toBe(2);
    expect(levelFor(6, 10)).toBe(3);
    expect(levelFor(10, 10)).toBe(4);
  });
  it("never divides by zero on an empty year", () => {
    expect(levelFor(0, 0)).toBe(0);
  });
});

describe("computeStreaks", () => {
  it("counts the current streak ending today", () => {
    expect(computeStreaks(days("2026-12-20", [0, 1, 2, 3]), "2026-12-23")).toEqual({ current: 3, longest: 3 });
  });
  it("keeps yesterday's streak alive when today has no activity yet", () => {
    expect(computeStreaks(days("2026-12-20", [1, 1, 1, 0]), "2026-12-23")).toEqual({ current: 3, longest: 3 });
  });
  it("is zero when neither today nor yesterday had activity", () => {
    expect(computeStreaks(days("2026-12-19", [1, 1, 0, 0, 0]), "2026-12-23").current).toBe(0);
  });
  it("finds the longest run anywhere in the year", () => {
    expect(computeStreaks(days("2026-12-01", [1, 1, 1, 1, 0, 1, 1]), "2026-12-07")).toEqual({ current: 2, longest: 4 });
  });
  it("treats a missing date as a break, never as activity", () => {
    const list = [...days("2026-12-01", [1, 1]), ...days("2026-12-04", [1, 1])];
    expect(computeStreaks(list, "2026-12-05")).toEqual({ current: 2, longest: 2 });
  });
  it("handles a year with no activity", () => {
    expect(computeStreaks(days("2026-12-01", [0, 0, 0]), "2026-12-03")).toEqual({ current: 0, longest: 0 });
  });
});

describe("normaliseLedger", () => {
  it("drops future dates and keeps the real totals", () => {
    const list = days("2026-12-20", [1, 2, 3, 4, 9]); // last day (Dec 24) is after "today"
    const data = normaliseLedger(response(list, { total: 10, repos: 5 }), "2026-12-23", "2026-12-23T10:00:00.000Z");
    const flat = data!.weeks.flat();
    expect(flat.map((d) => d.date)).toEqual(["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"]);
    expect(data!.totalContributions).toBe(10);
    expect(data!.repositories).toBe(5);
    expect(data!.fetchedAt).toBe("2026-12-23T10:00:00.000Z");
  });
  it("starts a new column on Sunday and records the weekday row", () => {
    const data = normaliseLedger(response(days("2026-12-17", [1, 1, 1, 1, 1])), "2026-12-21", "x")!; // Thu..Mon
    expect(data.weeks.map((w) => w.map((d) => d.weekday))).toEqual([[4, 5, 6], [0, 1]]);
    expect(weekdayOf("2026-12-20")).toBe(0);
  });
  it("does not double-count a repeated date", () => {
    const list = [...days("2026-12-01", [2]), ...days("2026-12-01", [2])];
    expect(normaliseLedger(response(list), "2026-12-01", "x")!.weeks.flat()).toHaveLength(1);
  });
  it("returns null for a missing user", () => {
    expect(normaliseLedger({ data: { user: null } }, "2026-12-01", "x")).toBeNull();
  });
});

describe("monthMarkers", () => {
  it("labels the column where each month begins", () => {
    const data = normaliseLedger(response(days("2026-11-01", new Array(45).fill(1))), "2026-12-15", "x")!;
    expect(monthMarkers(data.weeks).map((m) => m.label)).toEqual(["Nov", "Dec"]);
  });
});

describe("fetchLedger", () => {
  const now = new Date("2026-12-23T12:00:00Z");
  const ok = (body: unknown) => vi.fn(async () => new Response(JSON.stringify(body), { status: 200 }));

  it("reports a missing token without calling GitHub", async () => {
    const fetchImpl = vi.fn();
    expect(await fetchLedger({ token: "", fetchImpl, now })).toEqual({ status: "unavailable", reason: "missing-token" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
  it("sends the token only in the Authorization header", async () => {
    const fetchImpl = ok(response(days("2026-12-21", [1, 1, 1])));
    const result = await fetchLedger({ token: "t0ken", fetchImpl, now });
    expect(result.status).toBe("ok");
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe("bearer t0ken");
    expect(String(init.body)).not.toContain("t0ken");
  });
  it("rejects a malformed payload instead of rendering it", async () => {
    expect(await fetchLedger({ token: "t", fetchImpl: ok({ data: { user: { login: 1 } } }), now })).toEqual({ status: "unavailable", reason: "invalid" });
  });
  it("maps HTTP and network failures to unavailable", async () => {
    const http = vi.fn(async () => new Response("nope", { status: 502 }));
    expect((await fetchLedger({ token: "t", fetchImpl: http, now })).status).toBe("unavailable");
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await fetchLedger({ token: "t", fetchImpl: down, now })).toEqual({ status: "unavailable", reason: "network" });
  });
  it("never leaks a GitHub error payload's text into the result", async () => {
    const result = await fetchLedger({ token: "t", fetchImpl: ok({ errors: [{ message: "Bad credentials" }] }), now });
    expect(JSON.stringify(result)).not.toContain("Bad credentials");
  });
  it("inlines the avatar as a data URI without sending the token to the avatar host", async () => {
    const png = new Uint8Array([137, 80, 78, 71]);
    const fetchImpl = vi.fn(async (url: string) =>
      url.includes("graphql")
        ? new Response(JSON.stringify(response(days("2026-12-21", [1, 1, 1]))), { status: 200 })
        : new Response(png, { status: 200, headers: { "content-type": "image/png" } }),
    );
    const result = await fetchLedger({ token: "t0ken", fetchImpl, now });
    expect(result.status === "ok" && result.data.avatar).toBe(`data:image/png;base64,${Buffer.from(png).toString("base64")}`);
    const [, avatarInit] = fetchImpl.mock.calls[1] as unknown as [string, RequestInit];
    expect(JSON.stringify(avatarInit)).not.toContain("t0ken");
  });
});

describe("inlineAvatar", () => {
  const img = (body: BodyInit, type: string, status = 200) => vi.fn(async () => new Response(body, { status, headers: { "content-type": type } }));
  it("refuses non-image content, oversize bodies, failures and non-https URLs", async () => {
    expect(await inlineAvatar("https://a.test/x", img("<svg/>", "image/svg+xml"))).toBeNull();
    expect(await inlineAvatar("https://a.test/x", img(new Uint8Array(70 * 1024), "image/png"))).toBeNull();
    expect(await inlineAvatar("https://a.test/x", img("x", "image/png", 404))).toBeNull();
    expect(await inlineAvatar("http://a.test/x", img("x", "image/png"))).toBeNull();
    const down = vi.fn(async () => {
      throw new Error("offline");
    });
    expect(await inlineAvatar("https://a.test/x", down)).toBeNull();
  });
});
