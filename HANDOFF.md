# HANDOFF — Origami Flames + Phoenix Rising (TASK-369)

## Status at handoff
**Task A (Builder's Ledger gold hover border) — DONE, shipped.**
PR #197 on `portfolio-clay`, branch `task-368/ledger-hover-border`, merged-ready. Nothing more to do there.

**Task B (this worktree) — IN PROGRESS, asset-exploration stage.**

## Where things live
- Worktree: `/Volumes/E Drive/Dev/Code/Claude/Portfolio-flames`
- Branch: `task-369/origami-flames-phoenix` (tracking `origin/main`)
- Campfire ticket: `TASK-369` in `Portfolio-clay/backlog/tasks/`, status **In Progress**
- Kie.ai key: already written to this worktree's gitignored `.env.local` as `KIE_AI_API_KEY` (verified `.gitignore:27 .env*` covers it). Don't re-request it from the user — it's already there.

## Process note
User explicitly chose **"Lightweight: just build it"** for Task B — skip the formal 11-stage build-workflow chain, build directly, check in with screenshots. Asset source is explicitly **Kie.ai** (user's own instruction, reconfirmed twice), not Higgsfield/ElevenLabs/hand-built SVG.

## Kie.ai integration (validated, working)
- Endpoint: `POST https://api.kie.ai/api/v1/jobs/createTask`, model `nano-banana-3`, body:
  ```json
  { "model": "nano-banana-3", "input": { "prompt": "...", "aspect_ratio": "9:16", "resolution": "1K", "background": "transparent" } }
  ```
- Poll: `GET https://api.kie.ai/api/v1/jobs/recordInfo?taskId=<id>` with the same `Authorization: Bearer $KIE_AI_API_KEY` header, until `data.state` is `success` or `fail`. Result PNG URL is at `data.resultJson.resultUrls[0]` (resultJson is a JSON-encoded string, parse twice).
- Generation takes **~2–6 minutes per image** — always poll in a backgrounded Bash command, never block the foreground on it.
- Confirmed real alpha-channel transparency (not just RGBA-opaque) via PIL histogram check.
- Cost: 4 credits per generation.

## Where we are in the asset exploration
First test render (original "more photoreal/3D-shaded" style) already downloaded and shown to the user:
`/Volumes/E Drive/Dev/.scratch/origami-flames/test-flame-01.png`

User asked to see **2–3 more style variants** before committing to a direction. Three parallel generations were kicked off with different prompt directions:
| name | task ID | direction |
|---|---|---|
| flat | `aa630b11a6cf4ab165edd8800c5cac58` | fully flat 2D vector-style, hard facets, no shading |
| golden | `0f34bef58ea441f18bc69e28f3c6a311` | low-poly, golden-ochre/rust, subtle paper-grain + soft shading |
| minimal | `809c9fc63c680233779066c947aa8b51` | very few large folds, terracotta/ivory, architectural/minimal |

A background poll loop (bash) was writing results to `/tmp/kie_result_<name>.json` as each finished. **At handoff, only `flat` had completed** (`state: success`); `golden` and `minimal` were likely still generating — by the time you resume they're probably done (these are 2–6 min jobs). `/tmp` is on the internal disk and may have been cleared — if the result files are gone, just re-poll by task ID above, or regenerate if the task IDs have expired (Kie.ai tasks don't live forever).

### Next immediate step
1. Poll/fetch the `golden` and `minimal` results (or re-poll if `/tmp` got swept), download each PNG into `/Volumes/E Drive/Dev/.scratch/origami-flames/`, and show the user all 3 variants side by side.
2. User picks a direction (or asks for more iteration).
3. Already decided: **Phoenix artwork = one static PNG, animated via CSS** (not multiple per-phase frames) — so once flame style is locked, generate one detailed origami-phoenix PNG in the same chosen style, then build the hover-flames (7–11 elements, 450–700ms unfold / idle sway / 300–450ms fold-back) and the click Phoenix Rising (900–1200ms, 4-phase CSS animation) in code.

## Reminders carried from the original brief (unchanged)
- Preserve existing Portfolio nav button geometry/typography/underline/folded-corner/position exactly.
- Use only existing design tokens for anything non-photographic (e.g. any CSS-drawn glow/shadow colors).
- Both light and dark theme variants.
- Strict z-index layering so flames/phoenix never cover unrelated UI.
- Full accessibility (reduced-motion fallback, doesn't trap focus, doesn't interfere with keyboard nav to the Portfolio link).
- Deliverable: screenshots/recordings of the 6 states (nav idle, hover-unfold, hover-idle-sway, hover-fold-back, click-phoenix in progress, post-navigation) in both themes, before PR.

## Resume command (paste after `/clear`)
```
Resume TASK-369 (Origami Flames + Phoenix Rising) from /Volumes/E Drive/Dev/Code/Claude/Portfolio-flames/HANDOFF.md. Fetch the pending "golden" and "minimal" Kie.ai style-variant results (task IDs in the handoff), show all 3 variants to me, and continue from there.
```
