/**
 * tracer.spec.ts (technical-plan.md §B S07.03) — the M-001 tracer end-to-end gate.
 *
 * Runs in all four viewport projects (w390 / w768 / w1024 / w1440) against the production build.
 * Covers the automated tracer eval cases and folds in every Playwright check deferred by
 * TSK-02/04/05/06:
 *   @EVAL-008 — responsive screenshot pack (8 files) + noOverflow + minTargets (both routes)
 *   @EVAL-006 — axe (wcag2.1 AA) at 390 & 1440 on both routes + on the 390 header tab strip
 *   @EVAL-010 — reduced-motion: card hover does not translate, header transition collapses
 *   @EVAL-015 — View-Transition fallback (EXE-5 plain navigation, identical end state) + no-JS
 *               static HTML content
 * plus hero frame ladder (S05.02), tile offsets (S05.03), the one-height header + ink underline
 * (TKT-71 / D12 — replacing the S04.03 compaction and S04.04 active-pill checks), no menu button
 * (S04.05, TASK-112), SkipLink (S04.02), AskAIButton tab-order (S04.06), the resume Drive link +
 * /resume.pdf 404 (E-13, TASK-175).
 */
import { test, expect } from "./fixtures";
import { HOME_GLASS_HERO_ENABLED } from "@/components/hero/home-glass-flag";
import { openCaseStudy } from "./case-study-system";
// The manifest directly, not `lib/illustrations.ts` — that module statically imports the scene
// JPEGs for `next/image`, which Playwright's TypeScript transform cannot load.
import { ILLUSTRATIONS } from "@/content/media/illustrations/manifest";
import { site } from "@/lib/site";

const BASE_URL = process.env.PW_BASE_URL ?? "http://127.0.0.1:3000";
// TKT-93: the SSR hero image is the full-bleed banner (`hero-banner`; a paper-cut still since S24).
const HERO_BANNER_ALT = ILLUSTRATIONS.find((entry) => entry.id === "hero-banner")!.alt;

const ROUTES = [
  { path: "/", label: "home" },
  { path: "/work/teachspark", label: "case" },
] as const;

const width = (page: import("@playwright/test").Page) => page.viewportSize()?.width ?? 0;

// ---------------------------------------------------------------------------
// EVAL-008 — responsive screenshot pack + no-overflow + min-targets (all widths, both routes)
// ---------------------------------------------------------------------------
for (const route of ROUTES) {
  test(`${route.label} · responsive pack + no-overflow + min-targets`, { tag: "@EVAL-008" }, async ({
    page,
    noOverflow,
    minTargets,
  }) => {
    await page.goto(route.path, { waitUntil: "load" });
    await page.screenshot({
      path: `docs/screenshots/tracer/${route.label}-${width(page)}.png`,
      fullPage: true,
      animations: "disabled",
    });
    await noOverflow(page);
    await minTargets(page);
  });
}

// ---------------------------------------------------------------------------
// EVAL-006 — axe at 390 & 1440 on both routes
// ---------------------------------------------------------------------------
for (const route of ROUTES) {
  test(`${route.label} · axe wcag2.1 AA`, { tag: "@EVAL-006" }, async ({ page, axe }) => {
    test.skip(width(page) !== 390 && width(page) !== 1440, "axe runs at 390 and 1440 (EVAL-006)");
    await page.goto(route.path, { waitUntil: "load" });
    await axe(page);
  });
}

// ---------------------------------------------------------------------------
// S14/D10 (TSK-37/TSK-38; banner since TKT-93) — the paper hero's banner image is visible,
// alt-sourced from the manifest, and responsive (positive width at every project width).
// Design-fidelity check (not an EVAL-008 overflow/target criterion), so intentionally untagged.
// Replaces the old M-008 avatar-scene cap-ladder assertion (deleted with the hero motion system at
// TSK-38).
// ---------------------------------------------------------------------------
test("hero banner illustration is visible, alt-sourced from the manifest, and responsive", async ({
  page,
}) => {
  await page.goto("/", { waitUntil: "load" });
  const w = width(page);
  const img = page.getByRole("img", { name: HERO_BANNER_ALT });
  await expect(img).toBeVisible();
  await page.waitForLoadState("load");
  await page.evaluate(() => document.fonts.ready);
  await img.scrollIntoViewIfNeeded();
  await expect(async () => {
    const box = await img.boundingBox();
    expect(box, "hero banner must be laid out").toBeTruthy();
    expect(box!.width, `hero banner width at ${w} must be positive`).toBeGreaterThan(0);
  }).toPass({ timeout: 6000 });
});

// ---------------------------------------------------------------------------
// S14/D10 (TSK-37) — the paper hero's two CTAs are present with the correct targets. Replaces the
// old M-008 proof-tile offset-ladder assertion (the tile stack was deleted at TSK-38).
// ---------------------------------------------------------------------------
// TKT-108 (Tushar 2026-09-26): the primary targets `/projects` (TKT-101's route) and the secondary is
// "Ask Tushky", still `#ask`, described by its "My AI portfolio assistant" caption.
test("hero CTAs are present and target /projects and #ask", async ({ page }) => {
  test.skip(HOME_GLASS_HERO_ENABLED && (page.viewportSize()?.width ?? 0) >= 1024, "previous-hero assertions: from 1024 up the TASK-289 glass hero replaces this copy (home-glass-hero.spec.ts); below 1024, or with HOME_GLASS_HERO_ENABLED false, they run");
  await page.goto("/", { waitUntil: "load" });
  const primary = page.getByRole("link", { name: "View my work →" });
  await expect(primary).toBeVisible();
  await expect(primary).toHaveAttribute("href", "/projects");

  const secondary = page.getByRole("link", { name: "Ask Tushky" });
  await expect(secondary).toBeVisible();
  await expect(secondary).toHaveAttribute("href", "#ask");
  await expect(secondary).toHaveAccessibleDescription("My AI portfolio assistant");
});

// ---------------------------------------------------------------------------
// EVAL-010 — reduced motion: card hover does not translate; header transition collapses
// ---------------------------------------------------------------------------
test("reduced motion collapses card hover lift and header transition", { tag: "@EVAL-010" }, async ({
  page,
  withReducedMotion,
}) => {
  test.skip(width(page) !== 1440, "reduced-motion hover check runs at w1440 (fine pointer)");
  await withReducedMotion(page);
  await page.goto("/", { waitUntil: "load" });

  // TASK-133: the home Featured Work card's one link is its Explore button (→ /projects?product=<id>).
  const card = page.locator('a[href^="/projects?product="]').first();
  await card.scrollIntoViewIfNeeded();
  const before = await card.boundingBox();
  await card.hover();
  await page.waitForTimeout(300);
  const after = await card.boundingBox();
  expect(before && after, "card must be laid out").toBeTruthy();
  expect(
    Math.abs(after!.y - before!.y),
    "card must not lift (transform-animate) under reduced motion",
  ).toBeLessThan(1);

  const transitionProperty = await page
    .locator("header")
    .first()
    .evaluate((el) => getComputedStyle(el).transitionProperty);
  expect(transitionProperty, "header transition must collapse to none under reduced motion").toBe(
    "none",
  );
});

// ---------------------------------------------------------------------------
// EVAL-015 — View-Transition fallback: plain navigation, identical end state
// ---------------------------------------------------------------------------
test("VT fallback navigates card -> case study with identical end state", { tag: "@EVAL-015" }, async ({
  page,
  noViewTransitions,
  withReducedMotion,
}) => {
  await noViewTransitions(page);
  await withReducedMotion(page);
  // TASK-133: home no longer links straight to a case study; the card → case-study hop is the
  // Portfolio sheet's case-study link (TeachSpark is the default product on /projects).
  await page.goto("/projects", { waitUntil: "load" });

  const hasVT = await page.evaluate(() => typeof document.startViewTransition === "function");
  expect(hasVT, "startViewTransition must be absent so the EXE-5 fallback path runs").toBeFalsy();

  // TASK-130: the case study opens in a new tab and lands on the same end state.
  const study = await openCaseStudy(page, page.locator('a[href="/work/teachspark"]').first());
  await expect(study.getByRole("heading", { level: 1 })).toContainText("TeachSpark");
  await expect(study.locator('[style*="project-teachspark"]')).toBeVisible();
});

// ---------------------------------------------------------------------------
// EVAL-015 — F6 regression: client-side nav must not trip a header-compaction update loop.
//
// At w768 the case-study page's scroll range (41px) straddled the old single 24px compaction
// threshold: compacting shrank the sticky header 28px, which clamped scrollY back under the
// threshold, which un-compacted it — an infinite render loop (React #185 "Maximum update depth
// exceeded"), rendered as Next's default error page instead of the case study. Only reproduced in
// the production build, at w768, under reduced motion. The fix was hysteresis on the scroll
// hook (deleted with the compaction at TKT-71 / D12 — the header no longer changes height) — see docs/reports/F6-debug.md. This asserts the navigation raises NO page error
// and lands on the real case study, at every width, so the loop cannot silently return.
// ---------------------------------------------------------------------------
test("F6: card -> case study nav does not trip a render loop (React #185)", { tag: "@EVAL-015" }, async ({
  page,
  noViewTransitions,
  withReducedMotion,
}) => {
  const pageErrors: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));

  await noViewTransitions(page);
  await withReducedMotion(page);
  // TASK-133: the card → case-study hop starts on /projects (home links to the Portfolio deep link).
  await page.goto("/projects", { waitUntil: "load" });

  const study = await openCaseStudy(page, page.locator('a[href="/work/teachspark"]').first());
  study.on("pageerror", (err) => pageErrors.push(err.message));
  await study.reload({ waitUntil: "load" });

  // The real case study renders (not Next's "This page couldn't load" error boundary)...
  await expect(study.getByRole("heading", { level: 1 })).toContainText("TeachSpark");
  // ...and no update-depth / render loop was thrown during the navigation.
  const loopErrors = pageErrors.filter(
    (m) => m.includes("Maximum update depth") || m.includes("#185"),
  );
  expect(loopErrors, `render-loop errors during nav:\n${JSON.stringify(pageErrors, null, 2)}`).toEqual(
    [],
  );
});

// ---------------------------------------------------------------------------
// EVAL-015 — static HTML content survives with JavaScript disabled
// ---------------------------------------------------------------------------
test("static HTML carries content and navigation with JS disabled", { tag: "@EVAL-015" }, async ({
  page,
  browser,
}) => {
  test.skip(width(page) !== 1440, "no-JS static check runs once at w1440");
  const context = await browser.newContext({
    javaScriptEnabled: false,
    baseURL: BASE_URL,
    viewport: { width: 1440, height: 900 },
  });
  try {
    const p = await context.newPage();
    await p.goto("/", { waitUntil: "domcontentloaded" });
    // TKT-101: the nav's "Work" tab is now "Experience" (/work) + "Projects" (/projects); TASK-116 renamed it "Portfolio".
    await expect(
      p.locator('nav[aria-label="Primary"] a[href="/work"]', { hasText: "Experience" }).first(),
    ).toHaveCount(1);
    await expect(
      p.locator('nav[aria-label="Primary"] a[href="/projects"]', { hasText: "Portfolio" }).first(),
    ).toHaveCount(1);
    await expect(p.getByRole("heading", { level: 1 })).toContainText(HOME_GLASS_HERO_ENABLED && (p.viewportSize()?.width ?? 0) >= 1024 ? "products that matter" : "AI-native products");

    await p.goto("/work/teachspark", { waitUntil: "domcontentloaded" });
    await expect(p.getByRole("heading", { level: 1 })).toContainText("TeachSpark");
  } finally {
    await context.close();
  }
});

// ---------------------------------------------------------------------------
// TKT-71 / D12 — the header keeps one ~72 px height; scrolling never changes it (the S04.03 96→68 compaction
// is deleted). T4 (Dev-173) swapped the translucent blur header for an opaque ivory paper sheet, so the old
// constant-blur assertion now asserts the sheet stays opaque with no backdrop blur. Full matrix: layout.spec.ts.
// ---------------------------------------------------------------------------
test("header keeps one height as an opaque paper sheet; scrolling only deepens its shadow", async ({ page }) => {
  test.skip(width(page) !== 1440, "header geometry measured at w1440 (all widths in layout.spec.ts)");
  await page.goto("/", { waitUntil: "load" });
  const header = page.locator("header").first();

  const restBox = await header.boundingBox();
  // TASK-192: the origami sheet is one fixed height at 1440 (it was ~72 px before the terrain band and the 56 px tabs);
  // TASK-369 raised it from ~124 to ~176 px for the Portfolio flame crown's room above the tabs.
  expect(restBox!.height, `rest height ${restBox!.height} should be ~176`).toBeGreaterThanOrEqual(174);
  expect(restBox!.height).toBeLessThanOrEqual(178);
  const headerFilter = () =>
    header.evaluate((el) => {
      const s = getComputedStyle(el);
      return s.getPropertyValue("backdrop-filter") || s.getPropertyValue("-webkit-backdrop-filter") || "none";
    });
  expect(await headerFilter(), "Dev-173: no backdrop blur").toBe("none");
  const sheetColor = await header.locator(".header-paper-sheet").evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(sheetColor, "Dev-173: the paper sheet is opaque ivory (no alpha channel, not transparent)").not.toMatch(/\/|rgba\(0, 0, 0, 0\)/);
  await expect(header).not.toHaveAttribute("data-scrolled");

  await page.evaluate(() => window.scrollTo(0, 240));
  await expect(header).toHaveAttribute("data-scrolled", "");
  const scrolledBox = await header.boundingBox();
  expect(Math.abs(scrolledBox!.height - restBox!.height), "height must not change on scroll").toBeLessThanOrEqual(1);
  expect(await headerFilter(), "still no blur after scroll").toBe("none");
});

// ---------------------------------------------------------------------------
// TKT-71 → T4 (Dev-170/171, TASK-145.1) — the active nav link is marked aria-current and carries the
// terracotta active paper layer (.hn-strip); the ink-stroke underline svg is gone.
// ---------------------------------------------------------------------------
test("active nav link is marked current and carries the terracotta active layer", async ({ page }) => {
  test.skip(width(page) < 640, "phones: the tab strip is replaced by the bottom dock (TASK-224, dock.spec.ts)");
  await page.goto("/", { waitUntil: "load" });
  const nav = page.locator('header nav[aria-label="Primary"]').first();
  const active = nav.locator('a[aria-current="page"]');
  await expect(active).toHaveCount(1);
  await expect(active).toHaveText("Home");
  await expect(nav.locator("svg.ink-underline"), "ink underline retired by T4").toHaveCount(0);
  const scale = (loc: import("@playwright/test").Locator) =>
    loc.locator(".hn-strip").evaluate((el) => {
      const m = new DOMMatrixReadOnly(getComputedStyle(el).transform);
      return Math.hypot(m.a, m.b);
    });
  await expect.poll(() => scale(active)).toBeGreaterThan(0.95);
  await expect.poll(() => scale(nav.locator('a[href="/work"]'))).toBeLessThan(0.05);
});

// ---------------------------------------------------------------------------
// S04.05 → TASK-112 — no MobileMenu any more: the header carries the tabs at 390, axe clean
// ---------------------------------------------------------------------------
test("no hamburger at 390; the compact header and the bottom dock are axe clean", {
  tag: "@EVAL-006",
}, async ({ page, axe }) => {
  test.skip(width(page) !== 390, "the phone-width header");
  await page.goto("/", { waitUntil: "load" });
  await expect(page.locator("header").getByRole("button", { name: /menu/i })).toHaveCount(0);
  await expect(page.locator("dialog")).toHaveCount(0);
  // TASK-224: the tab strip is gone on phones; the dock is the primary nav.
  await expect(page.locator('header nav[aria-label="Primary"]')).toBeHidden();
  await expect(page.locator('nav[aria-label="Primary mobile"]')).toBeVisible();
  await axe(page, { include: "header" });
  await axe(page, { include: "nav[aria-label='Primary mobile']" });
});

// ---------------------------------------------------------------------------
// S04.02 — SkipLink is the first tab stop and jumps to #main
// ---------------------------------------------------------------------------
test("skip link is the first tab stop and targets #main", async ({ page }) => {
  test.skip(width(page) !== 1440, "keyboard skip-link check runs at w1440");
  await page.goto("/", { waitUntil: "load" });
  await page.keyboard.press("Tab");
  const skip = page.locator('a[href="#main"]');
  await expect(skip).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/#main$/);
});

// ---------------------------------------------------------------------------
// S11.01 — AskAIButton is a live control that opens the AskPanel (TKT-11 wired the real Ask;
// the M-001 tracer's aria-disabled "coming in this build" state was removed here).
// ---------------------------------------------------------------------------
test("Ask AI control is live, focusable, and opens the AskPanel", async ({ page }) => {
  test.skip(width(page) !== 1440, "checked once at w1440 (the 390 trigger is covered in eval-007)");
  await page.goto("/", { waitUntil: "load" });
  // The 44 px icon-only ghost named by aria-label (TKT-71, S21).
  const ask = page.locator("header").getByRole("button", { name: "Ask AI" });
  await expect(ask).toBeVisible();
  await expect(ask).not.toHaveAttribute("aria-disabled", "true");
  await ask.focus();
  await expect(ask).toBeFocused();
  await ask.click();
  await expect(page.locator("dialog.ask-panel")).toBeVisible();
});

// ---------------------------------------------------------------------------
// E-13 / TASK-175 — the resume is the external Google Drive link; no local /resume.pdf exists
// ---------------------------------------------------------------------------
test("resume is the Drive link in a new tab and /resume.pdf is 404", async ({ page }) => {
  test.skip(width(page) !== 1440, "runs once at w1440");
  await page.goto("/", { waitUntil: "load" });
  // Since TKT-72 the home page's in-page résumé control is the band footer's résumé circle (the
  // TKT-73 hero carries no résumé CTA and the old closing-CTA section is gone; since TASK-112 the
  // band is the only résumé control on every page) — scope to the band. Its name comes from resumeAction().
  const resume = page.locator('footer.band a[aria-label="Resume ↗"]');
  await expect(resume).toBeVisible();
  await expect(resume).toHaveAttribute("href", site.resumeUrl);
  await expect(resume).toHaveAttribute("target", "_blank");
  await expect(resume).toHaveAttribute("rel", "noopener noreferrer");
  const res = await page.request.get("/resume.pdf");
  expect(res.status(), "no local /resume.pdf is served").toBe(404);
});
