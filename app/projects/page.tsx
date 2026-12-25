import type { Metadata } from "next";
import { Suspense } from "react";
import "../styles/home__projects.css";
import "../styles/projects.css";
import "../styles/home__projects__work-slug.css";
import "../styles/builders-ledger.css";
import { Container } from "@/components/layout/Container";
import { SceneOpener } from "@/components/paper/SceneOpener";
import { BuildersLedger, LedgerSkeleton } from "@/components/portfolio/BuildersLedger";
import { EnterpriseClientWork } from "@/components/portfolio/EnterpriseClientWork";
import { IndependentProductsShowcase } from "@/components/portfolio/IndependentProductsShowcase";
import { PortfolioIntro } from "@/components/portfolio/PortfolioIntro";
import { enterpriseCases } from "@/data/enterprise";
import { portfolioEntries } from "@/data/portfolio";
import { projects } from "@/data/projects";
import { fetchLedger } from "@/lib/github/fetch-ledger";
import { illustration, type IllustrationId } from "@/lib/illustrations";
import { buildPortfolioProducts } from "@/lib/portfolio";
import { OG_PROJECTS_ALT } from "@/lib/og-projects";
import { buildMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

/**
 * TASK-367: ISR for the Builder's Ledger — the page is regenerated in the background at most every
 * 12 hours (a literal: Next reads this statically; it equals LEDGER_REVALIDATE_SECONDS).
 */
export const revalidate = 43200;

export const metadata: Metadata = buildMetadata({
  title: `Portfolio · ${site.name}`,
  description:
    "Products Tushar built, tested and shipped on his own, plus the enterprise cloud, data, healthcare and ML programs he delivered inside larger systems.",
  path: "/projects",
  // TASK-338 (DES-029): its own legible card, rendered by ./opengraph-image.tsx.
  image: { path: "/projects/opengraph-image", alt: OG_PROJECTS_ALT },
});

/**
 * `/projects` — the Portfolio page (TASK-116, Tushar's spec 2026-09-28; route kept stable, spec §1).
 *
 *   SceneOpener (`scene-work`, TKT-95 / EXE-18 — every page opens with its own scene)
 *   section#products   PortfolioIntro + IndependentProductsShowcase (media stage · product panel ·
 *                      90s carousel) — expressive, interactive (spec §5–§24)
 *   section#enterprise EnterpriseClientWork — torn seam onto dossier paper, six case files (§25–§42)
 *   section#builders-ledger BuildersLedger — live GitHub contribution calendar (TASK-367,
 *                      docs/specs/builders-ledger-design.md)
 *
 * Static by construction (TP1): the showcase reads `?product=` on the client after mount, so the
 * prerendered HTML carries the default product and every carousel cover. The ledger keeps it static:
 * its GitHub data is fetched on the server at build time and re-fetched by ISR (`revalidate` above),
 * never from the browser, so the token stays server-side and no API route exists.
 *
 * TASK-127 (fidelity spec §2): the intro is handed to the showcase so the top reads as ONE spread —
 * the intro in the upper-left, the product sheet rising beside it, the stage below, the kraft band
 * tucked under both.
 *
 * EVAL-018 (Design.md §3.3): products = underline sketch = 1 decoration ("choose your build" removed, TASK-220);
 * enterprise = torn edge = 1 ("inside larger systems" removed, TASK-221).
 */
const products = buildPortfolioProducts(projects, portfolioEntries, (id) => {
  const entry = illustration(id as IllustrationId);
  if (!entry.publicSrc) throw new Error(`portfolio: cover art "${id}" has no publicSrc`);
  return { src: entry.publicSrc, width: entry.width, height: entry.height, alt: entry.alt };
});

export default function ProjectsPage() {
  return (
    <>
      <SceneOpener id="scene-work" priority />
      <section id="products" className="pf-products" aria-labelledby="portfolio-h">
        <Container className="pf-products-wrap">
          <IndependentProductsShowcase
            products={products}
            intro={<PortfolioIntro />}
          />
        </Container>
      </section>
      <EnterpriseClientWork cases={enterpriseCases} />
      <Suspense fallback={<LedgerSkeleton />}>
        <LedgerSection />
      </Suspense>
    </>
  );
}

/**
 * The ledger's data boundary. A failed fetch during a production *revalidation* throws, so Next keeps
 * serving the last good page — the honest cached fallback, which still shows its own real "Updated"
 * time. At build time and in dev there is no earlier page to keep, so the error state renders instead.
 */
async function LedgerSection() {
  const result = await fetchLedger();
  if (
    result.status === "unavailable" &&
    process.env.NODE_ENV === "production" &&
    process.env.NEXT_PHASE !== "phase-production-build"
  ) {
    throw new Error(`builders-ledger: GitHub unavailable (${result.reason}); keeping the cached page`);
  }
  return <BuildersLedger result={result} />;
}
