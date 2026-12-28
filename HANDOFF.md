# HANDOFF — Origami Flames + Phoenix Rising (TASK-369)

_Updated 2026-12-28 (shipped, including the flames-behind-tab fix). Nothing in progress; safe to start fresh._

## Resume here (fresh session)
- **State:** everything for TASK-369 is merged and live. Latest `main` = `f4ae803a` (PR #199), prod deployment `dpl_FuErJWt27Ar4VRC22kDPMyXecCx5` READY, serving tusharpathak.com.
- **Last verified on prod (2026-12-28):** `/` returns 200 with the `.nav-flames` markup; live CSS has `.header-nav-link{z-index:2}` and `.nav-flames` z-index 1; the old `.header-nav-link[data-flames]` rule is gone.
- **Not verified:** the close animation was never captured mid-transition (tool latency). The user can confirm by hovering Portfolio on prod and moving away.
- **Dev `/` 500** ("Cannot access Image.isFastener on the server", `components/paper/fastener.ts:25`): filed as Campfire **TASK-370** (bug, P2). Not started.
- **Cleanup done:** merged branches `task-369/origami-flames-phoenix` and `task-369/flames-behind-tab` deleted (local + remote). This worktree now sits detached on `main`.
- The session's own cwd is the **Portfolio-origami** worktree (branch `task-360/origami-bloom`, unrelated work with uncommitted changes). Don't touch it for TASK-369.

## Status
| Part | State |
|---|---|
| Task A — Builder's Ledger gold hover border (TASK-367) | **Done.** Merged to main (`0d701f96` / `991a7499`), verified on prod. |
| Flames — 7-flame origami crown on Portfolio hover/focus | **Done.** Shipped with the phoenix in PR #198. |
| Phoenix — click animation, then navigate | **Done, shipped.** PR #198 (`b2d1fb88` squash-merged → `75ce071f` on `main`), deployed to prod (`dpl_GUbbC7g4QsjzbRiE4zycoJ3rS2tQ`, READY), verified live on `tusharpathak.com` (phoenix + flames markup present). |
| Fix — flames closed in front of the tab | **Done.** `.header-nav-link { z-index: 2 }` made unconditional (was gated on `[data-flames]`, which JS drops before the ~340 ms close transition ends). Guarded by `tests/unit/nav-flames-stacking.test.ts`. Branch `task-369/flames-behind-tab` → PR #199, squash-merged as `f4ae803a`, prod `dpl_FuErJWt27Ar4VRC22kDPMyXecCx5` READY, live CSS verified. |

## Where things live
- Worktree: `/Volumes/E Drive/Dev/Code/Claude/Portfolio-flames`
- Branch: `task-369/origami-flames-phoenix` (merged to `main` via PR #198, squash).
- Campfire ticket: `TASK-369` — mark Done.
- Kie.ai key: `KIE_AI_API_KEY` in this worktree's gitignored `.env.local`.
  - Load it only with `set -a && source .env.local && set +a`.
  - Never print it or cat the file.
- Scratch folder: `/Volumes/E Drive/Dev/.scratch/origami-flames/`. Phoenix frames go in `.../phoenix/`.
- The shell cwd resets to Portfolio-origami after each Bash call. Prefix every command with `cd "/Volumes/E Drive/Dev/Code/Claude/Portfolio-flames" && …`.

## Process
User chose **lightweight**: no 11-stage chain, build directly, check in with screenshots. Assets come from **Kie.ai** (`nano-banana-3`, transparent background, 4 credits/image).
- Create a job: `POST https://api.kie.ai/api/v1/jobs/createTask`.
- Poll it: `GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId=…`.

## Flames: user decisions (frozen)
- **Layout:** 7 symmetrical flames.
  - Centre: combo.
  - Inner pair: golden.
  - Middle pair: minimal.
  - Outer pair: flat.
  - Right side mirrored; same in light and dark.
- **Look:** matches the user's reference, a crown above the tab with the bases hidden behind Portfolio.
  - The outer flames angle over the neighbouring tabs but stay clear of their labels.
- **Header room:** the crown stays full size; the header grows.
  - At ≥1280 `--header-h` is **176px** (was 124), with `.site-header-row` padding `66px 34px`.
  - Below 1280 the flames are hidden: the header wraps to two rows there and has no room.

## Flames: implementation
- `components/navigation/PrimaryNav.tsx`
  - Constants: `FLAME_HREF`, `FLAMES`.
  - `openFlames` / `closeFlames` set `--fx`, `--fy`, `--fw`, plus `data-open` on the layer and `data-flames` on the tab.
  - Pointer handlers apply to mouse and pen only; focus handlers apply to focus-visible only.
  - The aria-hidden `.nav-flames` layer is rendered after `</nav>`.
- `app/globals.css`
  - The flame block starts at about line 7453.
  - The 176px header rule is at about line 4563.
  - Per-flame values are set through `--s`, `--x` and `--r`. There is an override for 1280–1439, a ±2° idle sway, and a 150ms fade-only path for reduced motion.
- Assets: `public/nav/flames/{combo,golden,minimal,flat}.webp`.
- Tests updated for the 176px header: `tests/e2e/header-tabs.spec.ts` and `tests/e2e/tracer.spec.ts`.

## Verified
- Typecheck, lint and `pnpm build` pass.
- e2e:
  - header-tabs passes at w1440 and w1024.
  - layout passes at w1440.
  - tracer w1440 passes, including the 176px height test, except the min-targets test (an existing failure, listed below).
- On a prod build, keyboard Tab/blur and mouse hover/leave open and close the flames.
- Visual checks at 1440 and 1280, light and dark. Screenshots:
  - `v6full-light.png`
  - `v6full-dark.png`
  - `w1280-dark.png`

## Phoenix: user decisions (frozen, from the storyboard)
- Phases: idle → ignition (0–200ms, the flames flare and sink) → emergence (200–500ms, the phoenix grows from behind the tab with a glow) → wing unfold (500–850ms) → full pose (850–1200ms, paper bits burst, glow under the underline).
- Wingspan about 3 tabs (it covers Experience and About). No fly-out: the pose holds, the route changes at 1200ms, and the pose clears when the new route mounts (or after 2.5s).
- Art: Kie.ai `nano-banana-3`, cut into `public/nav/phoenix-body.webp` and `public/nav/phoenix-wing.webp` (left wing; the right is mirrored in CSS). Wings rotate from the shoulder.
- Only ≥ 1280px with motion allowed. Reduced motion, cmd/ctrl-click and narrower screens navigate straight away.
- Frames: `/Volumes/E Drive/Dev/.scratch/origami-flames/phoenix2/sheet.png` (100/350/700/1100ms, light + dark). Capture script: `.../phoenix2/scripts/capture.cjs`.

## Existing failures (not caused by this branch, not fixed)
- **Unit tests:** five files also fail on main (20 tests): tushky-speech-route, tushky-faq-versions, the seo `/projects` og test, band-footer, tushky-voice-infra.
- **Tracer "min-targets":** 32 home-page content links are 27px tall. It also fails at w768, where nothing changed.
- **Dev `/` returns 500:** "Cannot access Image.isFastener on the server" (`components/paper/fastener.ts:25`). This also happens on main. Tracked as TASK-370.

## Next steps
Shipped. Nothing outstanding.
1. Campfire ticket `TASK-369` is Done (`d9aff9c4`); the #199 fix was a follow-up on the same ticket, no new ticket.
2. Merged branches deleted (2026-12-28). Next real work: TASK-370.
- Full `vitest run` is slow (>10 min) and under load reported 63 failures in unrelated files; the four re-run alone (eval-020, forbidden-strings, seo, experience-skills) passed 39/39. Run specific files instead of the whole suite.
3. Before committing after any tracer run, restore its screenshots: `git checkout -- docs/screenshots/tracer`. Never commit `next-env.d.ts`.

## Machine rules
- Everything goes on the E Drive.
- Playwright env: `PLAYWRIGHT_BROWSERS_PATH="/Volumes/E Drive/Dev/.cache/ms-playwright"` and `TMPDIR="/Volumes/E Drive/Dev/.scratch/tmp"`.
- Split e2e runs per spec and project, each on its own `PW_BASE_URL` port, and run them in parallel.
- Give each parallel run its own `--output` folder. Runs that share `test-results/` wipe each other's artefacts and fail with ENOENT (2026-12-28).
