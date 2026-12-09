import type { z } from "zod";
import type { CaseStudy } from "../schema";

/**
 * Saha — a restaurant QR-ordering prototype, co-built with Shivali in Dec 2026 (CONTENT_INVENTORY
 * §8.16). Built from a generic restaurant-ordering assignment brief (TableTap Claude Code Starter
 * Pack) that names no restaurant, segment or real user and calls its own problem statements
 * unvalidated hypotheses — so this page frames the problem as the brief's, not as validated
 * discovery, and shows only what the live prototype actually does. No interviews, metrics, or
 * usage evidence exist; the page says so rather than implying otherwise.
 */
export const sahaCase: z.input<typeof CaseStudy> = {
  slug: "saha",
  theme: {
    key: "saha",
    metaphor: "A paper order ticket and a glowing QR tent card on a small cafe table",
    accents: ["rust", "kraft"],
  },
  story: "A QR-ordering prototype, built and shipped in a month",
  hero: {
    tagline: "Scan, order, done.",
    proposition:
      "A restaurant QR-ordering prototype — guests browse and order from the table, staff see the queue. Built from a generic ordering-app assignment brief and shipped as a live, working prototype in a month.",
    proofs: [],
    media: {
      src: "/media/case-studies/saha/hero.webp",
      alt: "Saha's guest-facing menu screen open in a browser, showing dish cards with photos, names and prices for ordering from the table.",
      width: 1400,
      height: 933,
      frame: "browser",
      provenance: "Screenshot of the live deployment, saha-wheat.vercel.app (Tushar, 2026-12-08)",
    },
    layout: "split",
  },
  sections: [
    {
      kind: "problem",
      id: "problem",
      nav: "Problem",
      eyebrow: "The brief",
      headline: "A generic ordering-app brief, not a validated problem.",
      anchors: ["01-context", "02-problem"],
      context:
        "The brief frames diners navigating QR entry, menu browsing and group ordering, staff needing an order queue, and admins needing menu controls — but names no restaurant, segment or real user, and calls its own problem statements unvalidated hypotheses. No field research or interviews were run for Saha itself.",
    },
    {
      kind: "product",
      id: "product",
      nav: "Product",
      eyebrow: "What was built",
      headline: "A working guest-order and staff-table view, live.",
      anchors: ["05-what-i-built"],
      summary:
        "Saha is live at saha-wheat.vercel.app: a guest scans a QR code, browses the menu and places an order from their phone, while staff see tables and incoming orders on a floor view. Built and shipped this month, co-built with Shivali — PM, design and build split between them. This is the prototype as it runs today.",
      shots: [
        {
          src: "/media/case-studies/saha/guest-welcome.webp",
          alt: "Saha's guest welcome screen on a phone after scanning the table QR code, inviting the guest to start browsing the menu.",
          width: 600,
          height: 1250,
          frame: "phone",
          caption: "Guest entry after scanning the table's QR code.",
          provenance: "Screenshot of the live deployment, saha-wheat.vercel.app (Tushar, 2026-12-08)",
        },
        {
          src: "/media/case-studies/saha/staff-tables.webp",
          alt: "Saha's staff-facing table view in a browser, showing a floor plan of tables with status indicators.",
          width: 1400,
          height: 973,
          frame: "browser",
          caption: "The staff table view, used to track which tables are active.",
          provenance: "Screenshot of the live deployment, saha-wheat.vercel.app (Tushar, 2026-12-08)",
        },
      ],
      source: "SAHA-LIVE",
    },
    {
      kind: "outcome",
      id: "outcome",
      nav: "Outcome",
      eyebrow: "Honestly, so far",
      headline: "A live prototype — nothing more is claimed.",
      anchors: ["06-evaluation", "07-outcome"],
      intro: "Saha is a prototype, not a launched product: it has a live deployment and a private repo, both created this month, and nothing beyond that is recorded.",
      proofs: [],
      gaps: [
        "No usage, performance or adoption metrics exist — the app has not been put in front of a real restaurant.",
        "No interviews, discovery or field research were run for Saha; the brief's research section was never completed for this build.",
        "No demo video or exact task split between Tushar and Shivali is recorded beyond \"PM, design and build split with Shivali.\"",
      ],
      stamp: ["Prototype", "No usage data"],
    },
  ],
  evidence: [
    { title: "Saha live deployment", type: "Live data", date: "2026-12-08", supports: "What the prototype actually does, screenshots, status", source: "SAHA-LIVE" },
    { title: "Saha repository", type: "Code", date: "2026-12-08", supports: "Private repo, prototype status, build dates", source: "SAHA-REPO" },
  ],
};
