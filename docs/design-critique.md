# Design critique of the finished screens

Written 23 December 2026 for checklist item `design-critique`. Judged against `specs/visual-style.md` (one calm island look, palette of five, system fonts, slow fades only, reserved picture shapes) and the vision's principles: one consistent world, calm technology, no therapy claims.

## Coverage

| Screen | Path | 375 px light | 375 px dark | 1280 px light | 1280 px dark |
|---|---|---|---|---|---|
| Home (today's session) | `/` | yes | yes | yes | yes |
| Session | `/sessions/<slug>/` (the placeholder session) | yes | yes | yes | yes |
| Island map | `/map/` | yes | yes | yes | yes |
| Support page | `/support/` | yes | yes | yes | yes |
| Player | `/player-check/` (the player's own test page; the player is also on every session page) | yes | yes | yes | yes |

Each was loaded in Chromium from the production build, after the 900 ms fade-in, and full-page screenshots were taken (for the map, after scrolling so lazy pictures had loaded). Measured on every screen and mode: no horizontal scroll, no link or button under 44 px once finding 9 is fixed, and the palette contrast ratios below.

Limits: the only released session is the placeholder, so the session page was judged without its picture, a long title or a real transcript; the support page was judged with its pending text, not Jordan's own text (#45).

## What works

- One world holds across screens: paper, water, leaf, warm and ink only (after the fix for finding 10); system fonts; generous 1.7 line height; rounded pill buttons throughout.
- Text contrast: ink on paper is 6.0:1 in light, paper on ink 6.0:1 in dark (AA needs 4.5:1). Focus ring: ink on paper 6.0:1, warm on ink 3.35:1 (AA for non-text needs 3:1).
- Touch targets are all at least 44 px, at both widths (after the fix for finding 9). Nothing overflows at 375 px.
- The map's 15 place pictures sit in a reserved frame, so the page does not jump.
- Wording makes no therapy claim ("Relaxation practice, not therapy").

## Findings

Ranked: **High** spoils the world or the journey, **Medium** is noticeable, **Low** is polish.

| # | Rank | Where | Finding | Status |
|---|---|---|---|---|
| 1 | Medium | Session page, h1 (and every h1, h2, h3) | Headings inherited the body's 1.7 line height, so a two-line title ("Placeholder: the shoreline hut") looked loose. | Fixed in this pull request: `h1, h2, h3 { line-height: 1.3 }` in `src/layouts/Base.astro`, with a test in `tests/theme.test.ts`. |
| 2 | Medium | Map, the drawing at the top | The island drawing is a plain blob with 16 unlabelled dots. It does not say which dot is which place, and the dots are not tappable, so the map looks like a map but behaves like a list. A visited dot is only marked by colour. | Open issue: #142 (needs Jordan's choice). |
| 3 | Low | Home and Support, footer | On short pages the "If you need more support" link floats a third of the way down instead of sitting at the foot of the screen, leaving a large empty area beneath it on both phone and desktop. | Fixed in this pull request (#143): the page is a full-height column and the footer sits at its foot (`src/layouts/Base.astro`), tested in `tests/theme.test.ts`. |
| 6 | Medium | Map, The Plateau | Its picture frame is an empty blue box. | Already tracked: #99 makes the last place picture. |
| 7 | Medium | Home, session page | "Placeholder: the shoreline hut" and "about 2 minutes" show on the home card and session page, with no picture. | Already tracked: #52 releases the six real sessions. |
| 9 | Medium | Map and session page, links at the top | "← Today's session" and "Island map" were 21 px tall, under the 44 px target. | Fixed in this pull request: a 44 px `.nav a` rule in `src/pages/map.astro` and `src/components/SessionPage.astro`, tested in `tests/theme.test.ts`. |
| 10 | Low | Player, "Ask to share my calm numbers" checkbox | Drew in the browser's blue (`#0075ff`), outside the palette. It shows only when `PUBLIC_SHARE_URL` is set. | Fixed in this pull request: `accent-color: var(--accent)` in `src/components/Player.svelte`, tested in `tests/theme.test.ts`. |

## Looked at and kept

Not faults, so not findings:

- Map card and picture borders use leaf, 2.1:1 on paper and 2.8:1 on ink. They are decoration, not controls, so the 3:1 rule for component boundaries does not apply, and the soft edge is part of the look. Revisit only if Jordan's first look (#124) says the cards are hard to see.
- In dark mode the card surfaces equal the page colour, so the home card and player are told apart by their thin border. Calm and legible at 6.0:1; same decision as above.
- The player test page (`/player-check/`) is not part of the programme: it is `noindex` and linked from nowhere.

## Outside this critique

The support page text (#45), the quiet sound bed (#108, #128), the first-look list (#124) and the portfolio case study.
