# Journey 2: Choose

## Who
The listener from journey 1, ready for today's session, or back for an earlier one.

## Goal
Find today's session at once, and find the island's places, and earlier sessions, from the island map.

## Start
The home page at 375 px, as journey 1 leaves it. Today's session is still the placeholder session (no picture, silent placeholder audio).

## Steps
1. On the home page, find today's session and open it ("Open today's session").
2. On the session page, follow "Island map".
3. Look over the map: the island's places, by region, and how to come back to one.
4. A session page with its own picture: no released session has one yet, so open the fixture page `/picture-check/session/`, the real session page fed a fixture session and picture.
5. Today's card with its place picture: likewise, open the fixture page `/picture-check/`, the real card fed the fixture picture.

## Success looks like
- Today's session is obvious (vision): the home page has a card headed "Today's session" with a link, "Open today's session", that opens it.
- The island map shows every place with its picture and links each place that has a released session to it, with no streaks and nothing locked (features: `island-map`).
- Earlier sessions are easy to revisit from the island map (vision). No released session belongs to a place yet, so no place links to one: not testable until the first release.
- The session page shows the session's own picture, and today's card its place's picture, each with alt text and the "AI-generated" credit (features: `visual-style`; `specs/visual-style.md`).
- The session page links to the support page (features: `support-page`, "linked from every session page") and offers its transcript (vision: "transcripts for every session").
- How many taps from home to an earlier session: not decided.

## Must never see
- A locked place, a streak or a count of places visited (features: `island-map`, "with no streaks and nothing locked"; vision, principle 5).
- A picture without alt text or without the "AI-generated" credit (`specs/visual-style.md`: "Every picture carries an 'AI-generated' credit and alt text").
- Sideways scrolling at 375 px (vision: "works at 375 px").
- An error, a broken picture or a blank page.

## Time limit
Not decided.
