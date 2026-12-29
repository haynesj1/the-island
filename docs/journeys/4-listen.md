# Journey 4: Listen

## Who
The listener from journey 3, often with headphones, who may want to pause or stop at any moment.

## Goal
Choose eyes open or closed, listen, and pause and resume.

## Start
The fixture player at `/player-check/`, as journey 3 leaves it. No session is released yet; the pictures run serves a few seconds of silence in place of the fixture audio file, and no session audio is played.

## Steps
1. Choose "Eyes open" or "Eyes closed" (the pictures run chooses closed).
2. Wait for the session to start.
3. Pause, then resume.
4. On a phone only: turn the screen off for a moment, then come back. A browser run cannot do this step.

## Success looks like
- The player offers eyes open or eyes closed at the start (vision).
- Audio starts within two seconds of the choice (vision): the player says "Playing" and offers "Pause".
- It can be paused and resumed (vision), and carries on from where it stopped.
- It works with the screen off (vision; features: `listen`). A browser run checks only that the lock-screen controls are set up (Media Session); playing with the screen off is checked on a phone (features: `live-installable`, "plays a session with the screen off").
- While it plays or is paused, the session's painting fills the screen (look: `docs/design/listen.md`). The screen shows only the place's name, about how many minutes are left ("About 6 minutes left"; "Paused · About 6 minutes left" when paused), a thin progress line, the way back to the island and the "AI-generated image" label, with the play and pause button always in sight.

## Must never see
- An error message while the session plays, or a session that cannot be paused.
- Sideways scrolling at 375 px (vision: "works at 375 px").
- A streak, a badge or an ad (vision, principle 5: "No streaks, badges, notifications by default, ads or tracking").

## Time limit
Two seconds from the choice to sound (vision).
