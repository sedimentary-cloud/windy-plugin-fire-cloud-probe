# Refactor baseline — 2026-12-05

Baseline for the structure refactor described in
[`docs/REFACTORING-PLAN.md`](../REFACTORING-PLAN.md).

## Source state

- Branch: `refactor/structure` (created from `main`)
- Baseline commit: `a3ae72f` (`Reduce cirrus cloud extinction below -38 C`)
- Baseline tag: `pre-refactor-2026-12-05`
- Working tree at baseline: clean except the untracked refactor plan

## Toolchain

| Tool | Version |
| --- | --- |
| Node | v22.19.0 |
| npm | 10.9.3 |
| Svelte | 4.2.20 |
| Rollup | 4.69.0 |
| TypeScript | 5.9.3 |

## Automated checks (measured before refactoring)

| Check | Result |
| --- | --- |
| `npm test` | 166 checks, 166 passed, 0 failed |
| `npm run build` | success, ≈3.4 s |
| `npm run check:bundle` | success; exports `__pluginConfig, default` |
| `dist/plugin.js` | 426,890 B |
| `dist/plugin.min.js` | 168,842 B |
| `tsc -p tsconfig.json --noEmit` | fails in Windy's own `.d.ts` (`skipLibCheck` false) |
| `tsc -p tsconfig.json --noEmit --skipLibCheck` | passes, but `.svelte` files are not checked |
| `npx svelte-check@4.7.9` trial | 220 errors, dominated by duplicate Svelte 5 type definitions from the npx cache (incompatible with the project's Svelte 4) |
| `npx svelte-check@3.8.6` trial | **0 errors, 0 warnings**; Svelte 4-compatible, but not yet installed as a dev dependency |

## Known coverage gaps at baseline

- No tests for point fetching, timeout, LRU cache, abort, or request sequencing.
- No tests for the calendar range/tier fallback.
- No tests for glow-series orchestration or sun-event selection.
- No automated protection for Canvas rendering.
- No tests for Svelte component wiring or the Windy map integration.

## Manual smoke status

The automated baseline was run in this workspace. The Windy browser smoke test
**has not been run in this environment**; it requires loading
`https://localhost:9993/plugin.js` in Windy developer mode. The checklist is
kept in [`docs/REFACTORING-PLAN.md`](../REFACTORING-PLAN.md) §11 and should be
run after each phase before merging.

## Rollback

```bash
git switch main
git reset --hard pre-refactor-2026-12-05   # only if the refactor branch is disposable
```

For normal rollback, revert individual commits on `refactor/structure` instead.
