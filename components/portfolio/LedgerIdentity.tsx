import { ArrowUpRight } from "lucide-react";
import { GithubMark } from "@/components/portfolio/GithubMark";
import { GITHUB_LOGIN, GITHUB_PROFILE_URL, type LedgerData } from "@/lib/github/ledger";

/**
 * TASK-367 — the Builder's Ledger identity: a GitHub badge, the real @handle and the
 * "View on GitHub" call to action. Every link leaves in a new tab with `noopener noreferrer`.
 * The badge shows the server-inlined avatar when the fetch returned one (CSP: img-src data:),
 * otherwise the GitHub mark — never invented initials.
 */

type IdentityData = Pick<LedgerData, "login" | "avatar" | "profileUrl"> | null;

export function ProfileLink({ className }: { className: string }) {
  return (
    <a className={`${className} focus-ring`} href={GITHUB_PROFILE_URL} target="_blank" rel="noopener noreferrer">
      <GithubMark />
      <span>View on GitHub</span>
      <ArrowUpRight aria-hidden="true" size={16} strokeWidth={2} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

export function LedgerIdentity({ data }: { data: IdentityData }) {
  const login = data?.login ?? GITHUB_LOGIN;
  return (
    <div className="bl-identity">
      <div className="bl-handle">
        {data?.avatar ? (
          // eslint-disable-next-line @next/next/no-img-element -- server-inlined data URI (CSP: img-src 'self' data:)
          <img className="bl-badge" src={data.avatar} alt="" width={48} height={48} decoding="async" />
        ) : (
          <span className="bl-badge bl-badge-mark" aria-hidden="true">
            <GithubMark />
          </span>
        )}
        <a className="bl-handle-link focus-ring" href={data?.profileUrl ?? GITHUB_PROFILE_URL} target="_blank" rel="noopener noreferrer">
          <span className="bl-handle-name">@{login}</span>
          <span className="bl-handle-on">
            on GitHub <ArrowUpRight aria-hidden="true" size={13} strokeWidth={2} />
          </span>
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </div>
      <ProfileLink className="bl-cta" />
    </div>
  );
}
