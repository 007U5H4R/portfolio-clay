---
id: TASK-367
title: Add The Builder's Ledger live GitHub contribution section to /projects
status: Done
assignee: []
created_date: '2026-12-24 17:15'
updated_date: '2026-12-26 03:22'
labels:
  - P2
dependencies: []
priority: medium
type: feature
ordinal: 466000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Show consistent building activity with a live, origami-styled GitHub heatmap below Enterprise & Client Work
<!-- SECTION:DESCRIPTION:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
2026-12-25: V4 layout (light + dark mockups) implemented. >=1280 three-track grid (intro | metrics+desk / wide sheet), 7 weekday labels, mountains stay removed. Verified: ovf 0 / clip 0 at 375, 768, 1200, 1280, 1440, 1536 in both themes and all 4 states; typecheck, 53/53 vitest, lint (0 errors), tokens:check, build 'all routes static (19)'. Uncommitted; real data needs GITHUB_TOKEN in Vercel.
<!-- SECTION:NOTES:END -->
