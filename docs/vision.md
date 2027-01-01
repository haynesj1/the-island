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

### 2. Choose: today's session is obvious; earlier ones are easy to revisit

`choose` · a user sees this

**Why it matters:** Who it's for, first: an adult who wants ten calm minutes in the evening or on a break and finds blank-screen meditation hard.

**The standard:** The core journey, 2: today's session is obvious; earlier ones are easy to revisit from the island map.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [NASA, Astronomy Picture of the Day](https://science.nasa.gov/apod/): Today's picture comes first, with a short explanation. Earlier ones are one step away: a link to yesterday's, a calendar and an archive.
2. [The Slowdown](https://www.slowdownshow.org/): A poem each weekday. The newest episode comes first with its picture and date, then the last few, then one link to all of them.
3. [Cities and Memory, sound map](https://citiesandmemory.com/sound-map/): Sounds are found by place, on a map. It can be narrowed down, and one reset brings the whole map back.

**Delivered by:** `todays-session`, `island-map`

**Proved by:** `docs/journeys/2-choose.md`

### 3. Listen: audio starts within two seconds, works with the screen off, can be paused and resumed

`listen` · a user sees this

**Why it matters:** They're on a phone, often with headphones, sometimes already a little on edge.

**The standard:** The core journey, 4: audio starts within two seconds, works with the screen off, can be paused and resumed, and offers eyes-open or eyes-closed at the start.

**Reference:** [What Jordan chose, 29 December 2026](https://github.com/haynesj1/the-island/blob/HEAD/docs/design/listen.md): Closer to a Spotify player than an interactive map: the AI-generated picture, start and stop, very calm. Inside the painting, button always in sight.

**Candidates for the reference:**

1. [Insight Timer, meditation timer](https://insighttimer.com/meditation-timer): Ten minutes is already set and there is one Begin button, so a listener can start without choosing anything.
2. [web.dev, Media Session](https://web.dev/articles/media-session): How a web app's sound gets a title, a picture, and play and pause on the lock screen of a phone.
3. [NHS, breathing exercises for stress](https://www.nhs.uk/mental-health/self-help/guides-tools-and-activities/breathing-exercises-for-stress/): The listener chooses how to begin, standing, sitting or lying down, and each is explained. Eyes open or closed can be offered the same way.

**Delivered by:** `listen`

**Proved by:** `docs/journeys/4-listen.md`

### 4. Rate before, rate after and return: one tap for how you feel now, a gentle close, and the island map shows where you've been

`rate` · a user sees this

**Why it matters:** They're on a phone, often with headphones, sometimes already a little on edge.

**The standard:** The core journey, 3. Rate before: one tap, "How calm do you feel right now?" (optional, skippable). 5. Rate after and return: one tap for how you feel now, a gentle close, and the island map shows where you've been. Progress lives on the device; there's no account. Before-and-after calm rating on every session, stored on the device, with an optional anonymous share of the two numbers only.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Daylio](https://daylio.net/): A mood diary with an entry in two taps and no typing. The page says in plain words that the company never receives what you write.
2. [HappyOrNot, Smiley Terminal](https://www.happy-or-not.com/en/smiley-terminal/): One touch on one button, from very happy to very unhappy, and it is anonymous.
3. [Apple Watch, State of Mind](https://support.apple.com/guide/watch/apd7de0f5610/watchos): Turn the dial to how you feel now, then Done. The words that describe it come after, and are optional.

**Delivered by:** `calm-rating`, `island-map`, `share-rating`

**Proved by:** `docs/journeys/3-rate-before.md`, `docs/journeys/5-rate-after-and-return.md`

### 5. One island, slowly explored, with a new session about every week

`island` · a user sees this

**Why it matters:** Principle 4: One consistent world. A world bible fixes each place's sights, sounds and textures, so returning to a place feels like coming back, not a new random scene. Same voice, same settings, every session.

**The standard:** The 100-day curriculum map: all 100 days planned by phase (what each phase practises, session length, maximum silence), with the place each session visits. The world bible: every place on the island described once, with fixed sensory details and an image. Phase 1 published: six sessions available to listen to by 1 January 2027, each passing the guardrails, the automated safety lint, a model safety review and Jordan's listen. They need not be released a week apart.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [Nothing Much Happens](https://www.nothingmuchhappens.com/): Its stories share one village. The page welcomes you to it and has a drawn map with the bakery, the library and the bookshop on it.
2. [Headspace, sleepcasts](https://www.headspace.com/sleep/sleepcasts): Each one is a guided tour of one calm place, with its own picture and sound, remixed so that it is a little different each night.
3. [NHS, Couch to 5K running plan](https://www.nhs.uk/better-health/get-active/get-running-with-couch-to-5k/couch-to-5k-running-plan/): A long programme that can be seen whole: all nine weeks on one page, each with a short word on what is new and how long it takes.

**Delivered by:** `curriculum-map`, `world-bible`, `visual-style`, `weekly-pipeline`, `phase-1-sessions`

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

### 7. Accessible and calm to use

`accessible` · a user sees this

**Why it matters:** Principle 5: Calm technology. No streaks, badges, notifications by default, ads or tracking. Fully static, fast on a weak connection, works offline once a session is saved.

**The standard:** Accessible and calm to use: works at 375 px, keyboard and screen-reader friendly, reduced motion respected, transcripts for every session.

**Reference:** not picked yet.

**Candidates for the reference:**

1. [This American Life, a transcript](https://www.thisamericanlife.org/241/transcript): A transcript that reads as a page of its own: a heading for each part, the speaker named, and sounds written in brackets.
2. [Low-tech Magazine](https://solar.lowtechmagazine.com/): A site that runs on solar power. The page shows its own size, so anyone can check that it stays light.
3. [Calm Technology, the principles](https://calmtech.com/): Eight short rules to hold a screen against. The first: ask for as little attention as possible.

**Delivered by:** `accessible-calm`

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

**Delivered by:** `try-it`, `live-installable`, `portfolio-subdomain`, `portfolio-ready`

**Proved by:** no journey is named.

## Under no outcome

Text of the earlier vision that fits no outcome, word for word. It still counts.

### From: The Island — vision

> *Approved by Jordan on 8 November 2026 (#7); last changed by him on 27 November 2026 (#43). This is the contract: agents may not change it, and every issue and PR is judged against it.*

### From: Done for 2026 (the done-2026 milestone): the opening line (its nine lines are in the outcomes above)

> The app is **done** when all of these are true:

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

### From: Order of work

> 1. **Foundations (week 1):** scaffold Astro + the audio player, `.ops.yml`, CI, a preview deploy; write the world bible and the 100-day map.
> 2. **Pipeline (weeks 1–2):** the script → lint → review → approval → audio → image chain, run once end to end on a test session.
> 3. **Phase 1 (weeks 2–7):** one session a week, each approved by Jordan; the calm rating and island map.
> 4. **Launch (weeks 6–7):** accessibility pass, signposting page, design critique, the portfolio case study.
