# Journey files

A journey file describes one step of the core journey in `docs/vision.md`, in plain English, so a person or an AI user-tester can follow it in a browser with no other instructions.

Each file has these headings, in order: Who, Goal, Start, Steps, Success looks like, Must never see, Time limit.

Success lines come only from the vision, `docs/features.json` or an approved spec in `specs/`. Where they are silent, the file says "not decided".

No session is released yet. A journey that needs one uses the fixture pages the tests already use, and says so: `/player-check/` (the real player with a fixture audio file), `/picture-check/` (today's card with a fixture picture) and `/picture-check/session/` (the real session page fed a fixture session and picture). They are test pages, hidden from search engines, and the first two say they are "Not part of the programme". Today's session on the home page is still the placeholder session, whose audio is a short silent file.

## The pictures run

`tests/e2e/journey-pictures.spec.ts` follows these files on the built site, served by `astro preview` on 127.0.0.1, and photographs each screen at 375 and 1280 px. It runs only with `SCREENS=1`, which `.github/workflows/screens.yml` sets (portfolio-ops decision 0027); every other run skips it. Locally:

    SCREENS=1 npx playwright test tests/e2e/journey-pictures.spec.ts

It uses test data only: the fixture pages and picture, and a few seconds of silence served in place of the fixture audio. It blocks every request to another host, never taps Share, and fetches no session audio or release. The pictures are `test-results/screens/<screen>-<width>.png`, with the Playwright results in `test-results/screens-results.json`:

| Journey | Screens |
|---|---|
| [1. Land](1-land.md) | `home` |
| [2. Choose](2-choose.md) | `today-session`, `map`, `session` (fixture), `home-picture` (fixture) |
| [3. Rate before](3-rate-before.md) | `rate-before` (fixture player) |
| [4. Listen](4-listen.md) | `listen` (fixture player) |
| [5. Rate after and return](5-rate-after-and-return.md) | `rate-after`, `close` (fixture player), `support` |

The weekly user-test of these files is advisory. It reports findings and never blocks a merge.
