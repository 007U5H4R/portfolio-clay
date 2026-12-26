/**
 * TASK-367 — server-side GitHub fetch for The Builder's Ledger.
 *
 * Runs only while /projects is (re)generated: at `next build` and on ISR revalidation (every 12 h).
 * The token is read from `GITHUB_TOKEN` here and never reaches the client bundle or the HTML — only
 * the normalised, public calendar does. A classic token with no scopes (or a fine-grained token with
 * no permissions) is enough: the contribution calendar is public data.
 */
import { contributionResponseSchema, GITHUB_LOGIN, normaliseLedger, type LedgerData } from "./ledger";

export const LEDGER_REVALIDATE_SECONDS = 43_200;

const QUERY = `query Ledger($login: String!) {
  user(login: $login) {
    login
    avatarUrl(size: 96)
    contributionsCollection {
      totalRepositoriesWithContributedCommits
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
  }
}`;

export type LedgerResult =
  | { status: "ok"; data: LedgerData }
  | { status: "unavailable"; reason: "missing-token" | "http" | "invalid" | "not-found" | "network" };

type FetchLike = (input: string, init?: RequestInit & { next?: { revalidate?: number } }) => Promise<Response>;

/** The day GitHub's calendar ends on: its last date, never later than tomorrow in UTC (timezone slack). */
function calendarToday(dates: string[], now: Date): string {
  const tomorrow = new Date(now.getTime() + 86_400_000).toISOString().slice(0, 10);
  const last = dates.filter((d) => d <= tomorrow).sort().at(-1);
  return last ?? now.toISOString().slice(0, 10);
}

const AVATAR_TYPES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const AVATAR_MAX_BYTES = 64 * 1024;

/**
 * Fetches the avatar server-side and returns it as a `data:` URI, so the page needs no remote
 * `img-src` in its CSP. Sent without the GitHub token (the avatar host is public). Any failure,
 * unexpected type or oversize body returns `null` — the UI falls back to initials.
 */
export async function inlineAvatar(url: string, fetchImpl: FetchLike): Promise<string | null> {
  try {
    if (new URL(url).protocol !== "https:") return null;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(5_000), next: { revalidate: LEDGER_REVALIDATE_SECONDS } });
    if (!res.ok) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!AVATAR_TYPES.has(type)) return null;
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.byteLength === 0 || bytes.byteLength > AVATAR_MAX_BYTES) return null;
    return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
  } catch {
    return null;
  }
}

export async function fetchLedger(opts: { token?: string; fetchImpl?: FetchLike; now?: Date } = {}): Promise<LedgerResult> {
  const token = opts.token ?? process.env.GITHUB_TOKEN;
  if (!token?.trim()) return { status: "unavailable", reason: "missing-token" };
  const fetchImpl: FetchLike = opts.fetchImpl ?? fetch;
  const now = opts.now ?? new Date();

  let res: Response;
  try {
    res = await fetchImpl("https://api.github.com/graphql", {
      method: "POST",
      headers: { Authorization: `bearer ${token.trim()}`, "Content-Type": "application/json", "User-Agent": "portfolio-builders-ledger" },
      body: JSON.stringify({ query: QUERY, variables: { login: GITHUB_LOGIN } }),
      signal: AbortSignal.timeout(10_000),
      next: { revalidate: LEDGER_REVALIDATE_SECONDS },
    });
  } catch {
    return { status: "unavailable", reason: "network" };
  }
  if (!res.ok) return { status: "unavailable", reason: "http" };

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return { status: "unavailable", reason: "invalid" };
  }
  const parsed = contributionResponseSchema.safeParse(json);
  if (!parsed.success) return { status: "unavailable", reason: "invalid" };

  const dates = parsed.data.data.user?.contributionsCollection.contributionCalendar.weeks.flatMap((w) => w.contributionDays.map((d) => d.date)) ?? [];
  const data = normaliseLedger(parsed.data, calendarToday(dates, now), now.toISOString());
  if (!data) return { status: "unavailable", reason: "not-found" };
  return { status: "ok", data: { ...data, avatar: await inlineAvatar(data.avatarUrl, fetchImpl) } };
}
