# Journey 5: Rate after and return

## Who
The listener from journey 4, at the end of a session.

## Goal
Say how they feel now, be closed gently, and see where they have been on the island map.

## Start
The fixture player at `/player-check/`, as journey 4 leaves it, playing to its end (silence in the pictures run). The build knows a share endpoint, so the share line can appear; in a test run it is a test address and Share is never tapped.

## Steps
1. Let the session finish.
2. Answer "How calm do you feel now?" with one tap (the pictures run taps 4), or skip it.
3. Read the close.
4. If a line asks to share the two numbers, leave it.
5. Follow "If you need more support" and read the page.
6. Open the island map.

## Success looks like
- One tap for how you feel now (vision). Whether it can be skipped: not decided (the vision says "optional, skippable" of the first rating only).
- A gentle close follows (vision). Its wording: not decided.
- Both numbers are kept on this device only, with no account (vision: "Progress lives on the device; there's no account").
- If the share line appears, it reads "Share these two numbers anonymously? They help show whether sessions like this one feel calming. Nothing else is sent." with Share and Not now, and nothing is sent unless Share is tapped (`specs/share-rating.md`).
- The support page is reached from the session (features: `support-page`). Its text is `content/signposting.md`. While that file holds only the placeholder, the page says "This page is being written" (vision, decision 6).
- The island map shows where you've been (vision): it marks the places listened to on this device (features: `island-map`). The fixture session belongs to no place, so nothing can be marked yet: not testable until a released session has been heard.

## Must never see
- A request sent before Share is tapped, or anything sent other than the session's day and the two numbers (`specs/share-rating.md`).
- A reminder or a count of how often they shared (`specs/share-rating.md`), a streak or a badge (vision, principle 5).
- A claim that the session reduced anxiety or treated anything (vision, principle 2; `specs/share-rating.md`).
- Sideways scrolling at 375 px (vision: "works at 375 px").

## Time limit
One tap to rate (vision). Any other limit: not decided.
