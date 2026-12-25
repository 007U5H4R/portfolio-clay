# The Builder's Ledger — Design.md (TASK-367)

The master build prompt is the approved PRD. This file maps the reference mockup onto the real tokens and freezes the decisions the build follows. The mockup is a composition reference only: no colour in it is copied.

## Placement and data
- On `/projects`, directly after `<EnterpriseClientWork>`. Nothing above it changes.
- `/projects` becomes ISR (`revalidate = 43200`, 12 h). GitHub is fetched server-side with `GITHUB_TOKEN`. No API route, so `assert-static` is unchanged.
- If a revalidation fails, the code throws and Next keeps serving the last good page. That page carries its real `fetchedAt`, so this is the "cached fallback". If the build itself can't fetch, the page renders the error state instead of failing.
- The token never reaches the client. Only the normalised public calendar is serialised.

## Layout (desktop ≥1024)
- **Header** reuses the enterprise cover classes (`pf-ent-intro ee-cover`):
  - kraft tab `ee-tab` reading "07 — The Builder's Ledger" (the next number after the enterprise section);
  - `pf-ent-h` "Always building.";
  - italic `ee-lede` "One commit at a time.";
  - `pf-ent-sub` description.
  - Right column: identity card (avatar, @007U5H4R, "View on GitHub ↗"), then the illustration.
  - The avatar is fetched server-side and inlined as a `data:` URI, because the CSP is `img-src 'self' data: blob:` (the CSP is not changed). If that fetch fails, the card shows initials.
  - The illustration is `public/media/builders-ledger/builder-desk-{light,dark}-v3.webp` (1200×797, real alpha, Kie.ai v3); the dark one is an image-to-image recolour of the light one, so the geometry matches and no CSS filter is used.
- **Metrics**: 4 paper cards in a row (2×2 below 768px), each `--shadow-paper` on `--color-ivory`, with Fraunces numbers.
- **Ledger sheet**: one `--color-ivory` sheet (`--radius-paper-sheet`, `--shadow-paper`, grain) holding the month row, Mon/Wed/Fri labels, the 53×7 grid, and a footer with the legend, "Updated …", and the tagline "Built in public. Driven by curiosity."
- The mockup's year selector is cut: the brief asks for one rolling year, and a selector would need data we don't fetch.

### V4 arrangement (supersedes the column notes above; same in light and dark)
- **≥1280px**: a three-track grid, `"intro metrics art" / "intro sheet sheet"`.
  - The intro column takes about 24% and holds the tab, heading, lede, description, identity and CTA.
  - The 4 metric cards and the desk illustration share the top row. The wide sheet sits directly below them.
  - `.bl-wrap` widens to `min(1600px, 100%)`.
  - The breakpoint is 1280 rather than 1200 because at 1200 the cards clip.
- **640–1279px**: the existing tablet arrangement (art beside the intro, a 4-card row, a full-width sheet). **<640px**: stacked; the grid scrolls inside its own container.
- The sheet shows all seven weekday labels in data order, Sun…Sat. Their font size follows the row pitch, so no label is taller than its row.
- The frame is `contribution-frame-{light,dark}.webp` (Kie.ai, nine-slice). Height follows the content.
- The ridge/mountain scenery behind the section was removed at the user's request; the dark-theme stars remain.

## Tile ramp (one definition, both themes; components never branch)
| Level | Value | Light reads | Dark reads |
|---|---|---|---|
| 0 | `color-mix(in oklab, var(--color-navy) 7%, var(--color-ivory))` | faint ink on cream | faint lift on card |
| 1 | `color-mix(in oklab, var(--color-steel) 32%, var(--color-ivory))` | pale steel | dim steel |
| 2 | `color-mix(in oklab, var(--color-steel) 65%, var(--color-ivory))` | steel | steel |
| 3 | `var(--color-steel)` | steel blue | bright steel |
| 4 | `color-mix(in oklab, var(--color-steel) 40%, var(--color-navy))` | deep navy | pale ivory-blue |

The ramp runs dark-on-light in light mode and bright-on-dark in dark mode, and there is no GitHub green. `tokens:check` and the contrast tests decide whether level 0 stays distinguishable from the sheet. If it doesn't, level 0 gets a `--line` hairline.

**Paper tile.** Each tile is a 3px-radius square built from two pseudo-elements, so the layers keep their order when a transform creates a stacking context (a negative `z-index` layer would paint over the face):
- `::before` is the extrusion plus drop shadow: the same colour mixed 30% toward `--shadow-ink`, offset by `--bl-depth` (2px), with a soft shadow drawn from `--shadow-ink`;
- `::after` is the face, with a top-left light edge: inset `color-mix(var(--color-ivory) 45%, transparent)`.

There is no gloss, blur or glow. On hover the extrusion grows and the shadow deepens.

## Motion
- One rAF loop per section. Through refs, it writes each tile's `style.transform` directly, as a string built by `transformCss` in `lib/github/ledger-motion.ts`; it does not write CSS variables. React state is never touched per frame.
- **Wave**:
  - `normDist` is the distance from the grid centre, aspect-corrected so the wave reads as a circle.
  - Each frame: `phase = normDist*2.4π − t*(2π/8 s)`; `wave = sin(phase) * envelope(t)`. `envelope` is a slow 8 s breath.
  - Each tile gets a deterministic offset of ±0.15 rad.
  - Ranges: lift 2–4px, rotation ±1.5°, scale 1.01.
- **Cursor field**: radius 110px, falloff `(1−d/r)²`, up to 6px lift, 3° tilt away from the cursor, scale 1.04. While the cursor is in, the wave drops to 45%. The field relaxes with a 600 ms exponential decay.
- **Hover**: the tile lifts. Its eight neighbours get a 1px ripple that decays over 400 ms.
- **Pausing**: the loop stops off-screen (IntersectionObserver), on `visibilitychange`, and under `prefers-reduced-motion`; the grid is then static. On `(pointer: coarse)` the wave runs and the cursor field is off.
- A theme change doesn't touch data or the loop. Colours come from CSS variables, and the illustration swaps through `.ee-l/.ee-d`.

## Accessibility
- The grid is `role="grid"`: one row per weekday, roving `tabIndex`, arrow keys plus Home/End.
- Every tile has an `aria-label` such as "Oct 14, 2026: 12 contributions, high activity". The visual tooltip shows the same text on hover and on focus.
- A visually hidden summary lists all four metrics.
- The focus ring is the house 2px rust.

## States
- **Loading**: a paper skeleton shown during client hydration fallback only. ISR delivers HTML with data, so in practice it appears only in the error-retry path.
- **Error**: "GitHub activity is temporarily unavailable." plus the profile link. No grid is drawn.
- **Stale**: if `fetchedAt` is more than 24 h old, the footer reads "Showing the last saved snapshot · Updated 3 days ago".
- `UpdatedLabel` reads the clock through `useSyncExternalStore`, ticking once a minute. The server snapshot is `null`, so the server renders absolute UTC time and the client then shows relative time with no hydration mismatch.
- **Empty**: when the year has 0 contributions, the real zeros and an empty grid show with "No public activity in the last year yet." No numbers are invented.

## Responsive
- Below 768px the grid sits in its own `overflow-x: auto` strip, scrolled to the latest week on mount. The page itself has no horizontal overflow.
- The illustration is hidden below 900px, the same breakpoint the enterprise cover art uses.
