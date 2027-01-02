# the-island: vision

*Written from `docs/vision.json` by `renderVision` in portfolio-ops (`lib/vision.js`): change that file, never this one. A vision is changed only by Jordan, or at his word. Issues and pull requests are judged against it.*

A free, installable web app of short, story-based guided relaxation sessions. Each session takes you to a place on one fictional island (a quiet beach at first light, a garden path, a sunlit jetty over gentle shallows) and walks you gently through it. The sessions form a 100-day programme: one island, slowly explored, with a new session about every week.

## Outcomes

In Jordan's order. An outcome's state is not written here: it is worked out from the checklist, the issues and the proof.

### 1. Land: understand in five seconds what this is and what it isn't

`land` · a user sees this

**Why it matters:** It is relaxation practice, informed by the evidence on guided imagery. It is not a treatment, and it never says it is. Principle 2: No claims. "Evidence-informed relaxation", never "treats", "reduces anxiety", "therapy" or a named condition. This applies to the app, episode notes, images and social copy.

**The standard:** The core journey (what "working" means), 1: understand in five seconds what this is ("short guided escapes to a calm island") and what it isn't (not therapy).

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Medito](https://meditofoundation.org/): One sentence says what it is: a non-profit that makes meditation free. The next line says what it leaves out: paywalls and ads. Two buttons, and the first gets the app.
2. [Mindfulness Coach (US Department of Veterans Affairs)](https://mobile.va.gov/app/mindfulness-coach): The page for a free mindfulness app says in one plain sentence what the app is not: it does not replace treatment.
3. [Rainy Mood](https://www.rainymood.com/): A name, three words on what it is for, and Play. The first screen is the thing itself.

**Delivered by:** `land`

**Proved by:** `docs/journeys/1-land.md`

### 2. Choose: you open the app onto the island, today's session is obvious, and earlier ones are easy to revisit

`choose` · a user sees this

**Why it matters:** Who it's for, first: an adult who wants ten calm minutes in the evening or on a break and finds blank-screen meditation hard.

**The standard:** The core journey, 2: the island is the first thing you see and the way to every session. Today's session is obvious on it; earlier ones are easy to revisit. It is one painted place you want to look around, and looking closer shows more.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [NASA, Astronomy Picture of the Day](https://science.nasa.gov/apod/): Today's picture comes first, with a short explanation. Earlier ones are one step away: a link to yesterday's, a calendar and an archive.
2. [The Slowdown](https://www.slowdownshow.org/): A poem each weekday. The newest episode comes first with its picture and date, then the last few, then one link to all of them.
3. [Cities and Memory, sound map](https://citiesandmemory.com/sound-map/): Sounds are found by place, on a map. It can be narrowed down, and one reset brings the whole map back.

**Delivered by:** `island-home`, `todays-session`, `island-map`

**Proved by:** `docs/journeys/2-choose.md`

### 3. Listen: audio starts within two seconds, works with the screen off, can be paused and resumed

`listen` · a user sees this

**Why it matters:** They're on a phone, often with headphones, sometimes already a little on edge.

**The standard:** The core journey, 4: audio starts within two seconds, works with the screen off, can be paused and resumed, and offers eyes-open or eyes-closed at the start. Going from the island into a session and back is one unbroken passage: you are led in, and brought gently back.

**Reference:** [What Jordan chose, 29 December 2026](https://github.com/haynesj1/the-island/blob/HEAD/docs/design/listen.md): Closer to a Spotify player than an interactive map: the AI-generated picture, start and stop, very calm. Inside the painting, button always in sight.

**Candidates for the reference:**

1. [Insight Timer, meditation timer](https://insighttimer.com/meditation-timer): Ten minutes is already set and there is one Begin button, so a listener can start without choosing anything.
2. [web.dev, Media Session](https://web.dev/articles/media-session): How a web app's sound gets a title, a picture, and play and pause on the lock screen of a phone.
3. [NHS, breathing exercises for stress](https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/): The listener chooses how to begin, standing, sitting or lying down, and each is explained. Eyes open or closed can be offered the same way.

**Delivered by:** `listen`, `unbroken-passage`

**Proved by:** `docs/journeys/4-listen.md`

### 4. Rate before, rate after and return: one touch for how you feel now, a gentle close, and the island shows where you've been

`rate` · a user sees this

**Why it matters:** They're on a phone, often with headphones, sometimes already a little on edge.

**The standard:** The core journey, 3. Rate before: one touch, "How calm do you feel right now?" (optional, skippable). 5. Rate after and return: one touch for how you feel now, a gentle close, and the island shows where you've been. The questions sit inside the scene, one at a time, and it is plain which way is calm. Progress lives on the device; there's no account. Before-and-after calm rating on every session, stored on the device, with an optional anonymous share of the two numbers only.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Daylio](https://daylio.net/): A mood diary with an entry in two taps and no typing. The page says in plain words that the company never receives what you write.
2. [HappyOrNot, Smiley Terminal](https://www.happy-or-not.com/en/smiley-terminal/): One touch on one button, from very happy to very unhappy, and it is anonymous.
3. [Apple Watch, State of Mind](https://support.apple.com/guide/watch/apd7de0f5610/watchos): Turn the dial to how you feel now, then Done. The words that describe it come after, and are optional.

**Delivered by:** `calm-rating`, `island-map`, `share-rating`

**Proved by:** `docs/journeys/3-rate-before.md`, `docs/journeys/5-rate-after-and-return.md`

### 5. One island, slowly explored, that comes more alive as you return, with a new session about every week

`island` · a user sees this

**Why it matters:** Principle 4: One consistent world. A world bible fixes each place's sights, sounds and textures, so returning to a place feels like coming back, not a new random scene. Same voice, same settings, every session.

**The standard:** The island is designed as one place first, and its pictures come from it: each matches the map and the story, and shows what its place is named for on the phone it fills. Each visit brings a place a little more alive, never as a count or a streak. All 100 days are planned by phase, each with its place. The world bible describes every place once, with fixed details and an image. Phase 1: six sessions to listen to, each passing the guardrails, the safety lint, a model safety review and Jordan's listen.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Nothing Much Happens](https://www.nothingmuchhappens.com/): Its stories share one village. The page welcomes you to it and has a drawn map with the bakery, the library and the bookshop on it.
2. [Headspace, sleepcasts](https://www.headspace.com/sleep/sleepcasts): Each one is a guided tour of one calm place, with its own picture and sound, remixed so that it is a little different each night.
3. [NHS, Couch to 5K running plan](https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/): A long programme that can be seen whole: all nine weeks on one page, each with a short word on what is new and how long it takes.

**Delivered by:** `curriculum-map`, `world-bible`, `weekly-pipeline`, `phase-1-sessions`, `pictures-from-the-island`, `places-come-alive`

**Proved by:** no journey is named.

### 6. Safety before atmosphere: a person listens before anything is published

`safety` · a user sees this

**Why it matters:** Anxious listeners are the most likely to be harmed by careless meditation, so the app is built for them first. Principle 1: Safety before atmosphere. Every script passes docs/script-guardrails.md: invitational language, a light opening that offers the time as the listener's own, no deep water, storms, caves, darkness, cliffs or "no way off". When in doubt, gentler.

**The standard:** Principle 3: A person listens before anything is published. Generation is automated; publishing is never automatic. Jordan approves each script before voicing and each finished episode before release. The content pipeline runs weekly as a GitHub Action: script → lint → safety review → Jordan's approval → voice → silences and mastering (−16 LUFS) → image → publish, within about US$5 a week. Signposting: a short "if you need more support" page, linked from every session.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Bangor University, mindfulness audio](https://www.bangor.ac.uk/mindfulness/audio/index): Says beside its recordings that they are guidance, not instruction, and that the listener chooses how to take part.
2. [Plum Village app, trauma-informed practices](https://plumvillage.app/an-interview-with-jo-ann-rosen-trauma-informed-practices-on-the-app/): Explains how a meditation app adds words of caution and gentler alternatives to its recordings, and where to turn if one unsettles you.
3. [Samaritans, contact a Samaritan](https://www.samaritans.org/how-we-can-help/contact-samaritan/): A model for the support page: each way to get in touch in a few plain words, with when it is open and what it costs.

**Delivered by:** `weekly-pipeline`, `release-episode`, `support-page`

**Proved by:** no journey is named.

### 7. It feels finished: a calm place that anyone can use, as polished as the best relaxation apps

`finished-feel` · a user sees this

**Why it matters:** Principle 5: Calm technology. No streaks, badges, notifications by default, ads or tracking. Fully static, fast on a weak connection, works offline once a session is saved.

**The standard:** Polish: a place, not a page. Voice, picture, sound and map describe the same place, a silence is never a fault, and it works in the dark, in one hand or on a weak signal. Design: the painting leads, with few words and buttons, and those belong to the island. Animation: it carries you from the island into a session and back, slowly for the journey and at once for a tap. It works at 375 px, by keyboard and screen reader, with reduced motion respected and a transcript for every session. Beside a top relaxation app, it feels just as finished.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Loóna, Behind the Design (Apple)](https://developer.apple.com/news/?id=wg07z90y): Won the 2021 Apple Design Award for Visuals and Graphics. Type, colour, animation and scenes are all made with the same care, so that the whole of it soothes.
2. [Portal, Escape Into Nature](https://apps.apple.com/us/app/id1436994560): Scenes that fill the screen, with sound recorded at the real place. You are there before you have read anything.
3. [Calm Technology, the principles](https://calmtech.com/): Eight short rules to hold a screen against. The first: ask for as little attention as possible.

**Delivered by:** `accessible-calm`, `visual-style`, `design-critique`, `first-look`, `first-look-fixes`

**Proved by:** no journey is named.

### 8. Live at a public URL as an installable PWA

`live` · a user sees this

**Why it matters:** Who it's for, second: someone visiting Jordan's portfolio, who should see a careful, safety-first content pipeline: AI used to write and voice, with hard rules and a human listening before anything ships.

**The standard:** Live at a public URL as an installable PWA (Astro + a small Svelte audio player on Cloudflare; audio and images on R2). Portfolio-ready: a case study on the safety-first content pipeline and an embedded sample session on the portfolio site.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Duolingo, how AI helps make lessons](https://blog.duolingo.com/large-language-model-duolingo-lessons/): A case study of a content pipeline in three steps, with a real prompt and its real output, that shows where a person chooses, edits and has the last word.
2. [Bartosz Ciechanowski, Sound](https://ciechanow.ski/sound/): Sound you can play inside the article, where the text is about it, after a line that asks you to check your volume first.
3. [web.dev, installation prompt](https://web.dev/learn/pwa/installation-prompt): When to offer "install": in the app's own words, once someone is using it, with steps to follow on an iPhone, where a web page cannot ask.

**Delivered by:** `try-it`, `live-installable`, `portfolio-subdomain`, `portfolio-ready`, `walk-through`

**Proved by:** no journey is named.

## Under no outcome

Text of the earlier vision that fits no outcome, word for word. It still counts.

### From: Written 1 January 2027 at his request. Polish, design and animation: the level on every screen

> These say how good The Island should feel, not what to build. Hold every new or changed screen against them.
>
> **Polish: it is a place, not a page.**
>
> - **It agrees with itself.** The voice, the picture, the sound and the map all describe the same spot, from the same side, at the same hour.
> - **It never leaves you wondering.** A silence is always meant. If the sound is late, has stopped or cannot be reached, a few calm words say so and what to do.
> - **The next step is in sight.** One thing is asked at a time, and you never hunt for the way to begin, pause or leave.
> - **It works where you really are.** A dark bedroom, one hand, large text or a weak signal gets the same care as the main screen.
> - **It keeps your place.** Going back, locking the phone or losing the signal never costs you the session you were in.
>
> **Design: the painting leads.**
>
> - **The picture is the screen.** Words and buttons sit inside the scene and take as little of it as they can. Boxes and form fields are the exception.
> - **Made for the screen it is on.** Held upright in a hand, every picture still shows what its place is named for.
> - **Worth looking at twice.** Each place is unmistakable, and looking closer is rewarded.
> - **Soft in every light.** Calm sea, pastel, no glare. Nothing on the screen is louder than the voice.
> - **Its own hand.** Every control looks as if it belongs to this island, and could not be lifted into another app.
>
> **Animation: it carries you.**
>
> - **It travels.** You move from the island into a place, into the session and back again. You are never cut from one to the other. (This replaces "slow fades only" in `specs/visual-style.md`.)
> - **Slow for the journey, quick for the answer.** Arriving and leaving can take a breath. A tap is answered at once, and what you see most often moves least.
> - **It moves like weather and water.** Gentle and continuous, never a bounce or a flash.
> - **The island remembers.** The moment to enjoy comes after a session, when something in that place has come alive.
> - **It can be still.** With reduced motion, or with your eyes closed, nothing is lost.
>
> **How to tell:** open it in a dark room beside a top relaxation app and do one session. If anything makes you blink, search for the next step or remember that you are on a web page, it is not done.

### From: Not in 2026

> Accounts or cross-device sync; payments; sleep stories longer than about 20 minutes; music-only tracks; user-written scripts; live AI generation in the app; push notifications; languages other than English; any clinical or "programme for anxiety" positioning.

### From: Decisions

> Answered by Jordan on 9 November (#10) and 27 November 2026 (#43).
>
> 1. **Session length:** phase 1 sessions start at 8 minutes and are capped at 12.
> 2. **Voice:** one narrator voice for the whole island.
> 3. **Sharing calm ratings:** opt-in, anonymous, the two numbers only, through a small endpoint that stores counts and nothing about the listener (`specs/share-rating.md`).
> 4. **Name and domain:** "The Island" stays. The app goes live on Cloudflare's free address first and moves to a subdomain of the portfolio domain once that exists.
> 5. **Pictures:** every place has one fixed picture and every session has its own, all in one calm island style that Jordan chooses from a trial (`specs/visual-style.md`). The screens share that look.
> 6. **Support page:** built with a placeholder; the app cannot go live until the support text replaces it. Changed by Jordan on 1 January 2027: an agent writes the text, not Jordan.
> 7. **Release:** Jordan's merge of a finished episode is its release. The weekly pipeline prepares; it never publishes.

### From: Words that made room in the outcomes above, kept word for word

> - The standard of One island, slowly explored: "The 100-day curriculum map: all 100 days planned by phase (what each phase practises, session length, maximum silence), with the place each session visits. The world bible: every place on the island described once, with fixed sensory details and an image. Phase 1 published: six sessions available to listen to by 1 January 2027, each passing the guardrails, the automated safety lint, a model safety review and Jordan's listen. They need not be released a week apart."
> - The title of the outcome this one grew from: "Accessible and calm to use"
> - A candidate for its reference, This American Life, a transcript (https://www.thisamericanlife.org/241/transcript): "A transcript that reads as a page of its own: a heading for each part, the speaker named, and sounds written in brackets."
> - A candidate for its reference, Low-tech Magazine (https://solar.lowtechmagazine.com/): "A site that runs on solar power. The page shows its own size, so anyone can check that it stays light."
