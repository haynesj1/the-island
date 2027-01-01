# A quiet sound bed for each place

Status: approved (Jordan's answers of 21 December 2026 are recorded in "Decided answers"; his merge of that pull request, #128, was the approval. Changed after he listened to trial mixes on 30 December 2026: see "Changed after listening"; his merge of that change is its approval)
**Vision:** principle 4 (one consistent world: "a world bible fixes each place's sights, sounds and textures"); principle 5 (calm technology).
**Decision (Jordan, 13 December 2026, #108):** "a quiet sound bed. I think it would be great if we could get relevant sounds to the area in which the person is meant to be. We've got to be careful about where and how intense that sound is. We don't want it to be overwhelming by any means. We need the audio to still be completely clear."
**Guardrails it must meet:** `docs/script-guardrails.md` (no sudden noises; final mix at −16 LUFS / −1 dBTP; same voice settings every session).

## What the listener hears

Under the narrator, a very quiet recording of the place itself: for the cove, small waves folding onto sand and faint cicadas far back in the scrub, with a little wind in the pines once a suitable recording is found. The session opens with the voice alone. Each sound comes in faintly when the story reaches it, so the sea arrives with the island and the cicadas when they are first heard, and all of them are gone before the narrator brings the listener back to the room. While the story is on the island, the bed stays through the pauses, a touch more present, so a silence sounds like the island and not like the audio stopping. The sea is calm: slow, separate waves. Nothing in it is sudden, sharp or close.

The voice is always the loudest thing. If a listener can notice the bed more than the words, it is too loud.

## 1. Level

All figures are relative to the narrator's speech loudness (LU, measured with ITU-R BS.1770 gating on the voice track alone). Jordan chose the two levels by listening to the cove on 30 December 2026; the fades are those of the mix he heard:

| Moment | Bed level | Why |
|---|---|---|
| While the narrator speaks | **−34 LU** below the voice | Never harsh against the voice. A trial at about −24 was, and of two quieter ones he chose the quieter. |
| In a `[PAUSE]` or `[SILENCE]` | **−30 LU** below the voice (+4 dB) | Keeps silences alive without becoming the foreground. A pipeline setting (`steadyLevel`, section 6) uses one steady level instead. |
| A sound comes in | from silence to its level over 10 s, starting at its cue in the script (section 3) | It arrives with the story, unnoticed. |
| The sounds leave | from the current level to silence over 13 s (cicadas over 10 s), starting at the closing cue (section 3) | No sudden stop, and nothing under the return to the room. |

- Changes between the speech level and the silence level are gradual, with gentle fades of about 1 to 2 seconds: 2 s to rise as speech ends, 1.5 s to fall as speech begins. The level never jumps at a pause. Nothing pumps.
- The final mix stays at **−16 LUFS ±1 LU and −1 dBTP**, as now. The bed is about 34 dB under the voice, so adding it moves the voice's loudness by well under 0.1 dB, and the existing loudness check (`checkLoudness`) is unchanged and still has to pass.
- Waves rise and fall by nature, and evening them out makes them stop sounding like waves. A wave may rise up to 9 dB above the sea layer's own average, measured in 0.4 s windows on that layer before the pause lift is applied. Any other sound may not be more than 3 dB above its own layer's average for more than a moment (no insect burst). Sharp splashes are softened: a limiter holds the sea's peaks to 15 dB above its loudness. And a recording with a wave "crash" is not used.

## 2. Clarity

Clarity of the voice is a hard rule, not a taste. Three things protect it:

1. **Ducking from the script, not from the audio.** The pipeline already knows which segments are speech and which are gaps (`segments()` in `scripts/voice-script.mjs`). The bed's level over time is drawn from that timeline, so it dips before words begin and cannot be fooled or made to pump by the voice's own sound.
2. **Room in the voice's frequencies.** The bed is high-passed at 80 Hz (no rumble) and has a gentle dip of 6 dB between 1 kHz and 4 kHz, where consonants carry meaning. Waves are low-passed at 5 kHz, which takes off the hiss. Cicadas, which live at 4 to 8 kHz, are high-passed at 1.8 kHz, low-passed at 4.2 kHz (both filters applied twice), evened out gently and set 11 dB under the waves, so they sound far away rather than sharp.
3. **A measured check on every session.** From the voice and bed stems the pipeline measures the bed against the voice. The session fails (nothing is published) if any of these is not met: speech-to-bed ratio, averaged over all the speech while the bed is playing, is at least **28 LU** (the chosen mix measures 32.7); during speech windows only (not during `[PAUSE]` or `[SILENCE]`, where the voice stem is digital silence and the bed is meant to stay audible), the bed's short-term loudness never exceeds the voice's; the final true peak is at or below −1 dBTP. The transcript is unchanged by the bed.

Jordan's own listen is the final test of clarity (section 7).

## 3. Shape

- **Sounds follow the story.** Each session has a short list of cues: for each layer, the words in its script where the sound comes in, and one closing cue where all of them begin to leave. A fade starts at the first word of its cue, or up to 2 s before. For day 1:

  | Sound | Cue in the script | Time in the day 1 recording |
  |---|---|---|
  | Sea | "an island in the Aegean" | 1:09 |
  | Cicadas | "faint cicadas sing" | about 4:39 |
  | All leave | "let the cove soften at its edges" | 7:44, gone by 7:57 |

  The closing cue is always early enough that every sound is gone before the narrator asks the listener to notice the room around them: a recorded sound there would be in the way of the real ones. A session with no cues has no bed.
- **Slow, natural waves.** The sea is one recording of calm water, with at least 5 seconds between waves as the middle value. Waves every 2 to 3 seconds suggest rough water. The recording is never slowed down, layered over itself (apart from the 6 s join of its loop) or cut into single waves: what comes out does not sound like waves. If a sea is too fast, another recording is found.
- **Seamless loops.** Each layer is a recording of at least 90 s, joined end to start with a 6 s equal-power crossfade, so there is no click.
- **No audible loop point in 12 minutes.** A place's bed is one to three layers, as many as its world-bible entry gives (for example waves, cicadas, leaves stirring), and each layer loops at a different length (for instance 97 s, 131 s and 173 s, which only repeat together after hours). Each layer's gain, except the sea's, also drifts slowly by up to ±1.5 dB over 40 to 90 s, so the pattern never feels fixed. A place with only one layer uses a recording of at least 4 minutes, so its loop is not noticed.
- **No one-off events.** The bed holds only continuous sound. The world bible's occasional sounds (a distant bird, a fish touching the surface, a gull, a dog, a goat bell, a broom on stone, a voice) are left out of the bed: they are sudden by nature and the guardrails say no sudden noises. If one is wanted it belongs in the narration.
- **No people or machines** in any recording: no voices, engines, music or bells.

## 4. Sounds for each place

Taken from each place's `sounds` in the world bible, keeping only the continuous ones. Phase 1 places, which are the first places sessions will use:

| Place (`id`) | Layers in the bed | Left out as sudden or one-off |
|---|---|---|
| The Cove (`the-cove`) | smallest waves folding onto sand; faint cicadas far back in the scrub; light wind in pine branches | an occasional distant bird; a fish touching the surface |
| The Cove in the Morning (`cove-in-the-morning`) | near-silent lapping at the waterline; first few cicadas, very sparse | a bird calling once |
| The Pine Shade (`pine-shade`) | small waves across the beach, further away than in the cove; cicadas close in the scrub | the soft creak of branches (a single creak is a one-off) |
| The Warm Rocks (`warm-rocks`) | water lapping softly at rock; cicadas | a gull far out |
| The Path from the Cove (`path-from-the-cove`) | the sea softened by distance, through trees; cicadas; insects in dry grass | birds calling |
| The Olive Terraces (`olive-terraces`) | cicadas in the olives; leaves stirring | a goat bell far off |
| The Harbour (`the-harbour`) | water lapping at the harbour wall; boats and ropes creaking very softly, steadily | quiet conversation along the quay (no voices in any bed) |
| The Whitewashed Lanes (`whitewashed-lanes`) | faint swallows overhead, sparse and distant | a broom on stone; a neighbour's greeting; water poured |
| The Bakery Step (`bakery-step`) | boats knocking gently at the quay, far below | the baker's chatter; a cockerel |
| The Thyme Slope (`thyme-slope`) | the steady hum of bees, kept distant and soft; a light breeze in grasses | a goat bell far off |

The cove starts with its first two layers. No recording of wind in pines that meets section 5 has been found yet; it is added when one is, and Jordan hears it first.

Notes: bees and harbour creaks are the two layers most likely to draw attention; each is checked by ear in its first session and dropped from the bed if it does. Places for phases 2 to 4 get the same treatment from their world-bible entries when their sessions are planned.

## 5. Sources and licence

- **Allowed:** recordings that permit commercial use and use inside a mix: CC0 / public domain, and CC BY with the required credit (decided by Jordan, question 3). **Not allowed:** anything marked non-commercial (CC BY-NC), no-derivatives (CC BY-ND), "personal use" or "research only" licences (including the BBC sound-effects archive licence), and recordings with unclear terms.
- **Cost:** no ElevenLabs or other paid generation is used for the bed. Mixing is done locally with ffmpeg, which is already used for mastering. Sessions 1 to 4 keep this month's voice credits.
- **Record for every file:** title, author, source address, licence name and address, the date it was checked, the credit text if one is required, and the place layers it serves. Kept in `content/sound-bed/sources.json`, next to the files.
- **Where files live:** short loop sources (a few MB each as 44.1 kHz stereo, or smaller as mono) go in `content/sound-bed/` in the repo if each is under 5 MB (an engineering choice for the build issue), otherwise in the staging bucket with their address in `sources.json`. No file over 50 MB goes in the repo.
- **Credits:** any required credit is shown on that session's page and listed on a single "Sound credits" section of the about page. Because the app is public and makes no claims about the sounds, credits say only what the recording is and who made it.
- **Safety of the source material:** before use, each recording is listened to end to end for anything sudden, human or mechanical, and for anything that reads as deep water, storm or darkness (guardrails, "Never use").

**Chosen for the cove:**

| Layer | Recording | Licence | Used |
|---|---|---|---|
| Sea | ["Calm ocean waves"](https://freesound.org/people/SamsterBirdies/sounds/578524/) by SamsterBirdies | CC0, no credit needed | all 3 minutes, a wave about every 5.5 s |
| Cicadas | ["Cicadas (Crete, June 2024)"](https://freesound.org/people/iainmccurdy/sounds/743824/) by iainmccurdy | CC BY 4.0, credit needed | 10:12 to 13:17, the steadiest stretch |

## 6. Pipeline

- **Where:** `scripts/voice-script.mjs`, in `voiceScript()`, after `assemble(parts, …)` writes the raw voice and before `master()`. A new `scripts/lib/sound-bed.mjs` builds the bed track from the session's place and the same segment timeline, mixes it under the voice with ffmpeg, and returns the mix for mastering. The voice settings, seed and request chain are not touched.
- **Which place:** the session's place id, from the same place the picture stage already reads for the session.
- **Cues:** a `sounds.json` next to the session's script, holding each layer's words and the closing words. The time of a cue is worked out from the segment timeline and how far into its segment the words are; the 10 s fade makes an error of a second or two unnoticeable. The run fails if the words are not in the script exactly once, so a changed script cannot leave a cue behind. Day 1's file comes with the build, in a pull request Jordan approves.
- **Config:** a `soundBed` block in `scripts/pipeline.config.json`: `enabled`, `speechDb` (−34), `silenceDb` (−30), `fadeInS` (10), `fadeOutS` (13), `riseS` (2), `fallS` (1.5), `steadyLevel` (false; when true the bed holds the speech level throughout and `silenceDb` is not used), `highpassHz` (80), `consonantDipDb` (−6), `waveLowpassHz` (5000), `wavePeakDb` (15), `cicadaHighpassHz` (1800), `cicadaLowpassHz` (4200), `cicadaFadeOutS` (10), `minSpeechToBedLu` (28), and a `places` map from place id to its layers (file, loop length in seconds, relative gain).
- **Outputs for Jordan's listen:** besides the published `session.mp3`, the build writes `session-no-bed.mp3` and `bed-only.mp3` to the build folder (not published, not committed) so he can compare with and without.
- **Tests:** fakes only, no network and no voice credits. A synthetic voice track and synthetic bed layers prove: the bed level in speech and in silence matches the config within 0.5 dB; each layer is silent before its cue and after the closing fade; fades start and end at silence; a cue whose words are missing or repeated stops the run; the speech-to-bed check fails when the bed is too loud; the final loudness stays within the existing tolerance; a place with no bed configured, or a session with no cues, produces the same audio as today.
- **Off switch:** `soundBed.enabled: false` gives exactly today's output.

## 7. Jordan's check

- He hears the bed in his listen of each session, as he already approves each session before publishing.
- **The first session, on the cove, sets the level for all the rest.** Trial mixes on 30 December 2026 set the starting point above; the mix the pipeline makes still needs his listen. He listens on a phone speaker and on headphones, once with `session.mp3` and once with `session-no-bed.mp3`, and tells the pipeline one of: *about right*, *quieter* (the speech level moves down 3 dB), *louder* (up 2 dB), or *off for this place*. The answer becomes the new `speechDb` in the config by a small pull request.
- If any word is hard to follow, or any sound pulls attention from the voice, the answer is *quieter* or *off*; clarity is never traded for atmosphere.

## What this spec does not cover

Building it (issues follow once this is approved), music, a listener control to turn the bed off (decided answer 2: the bed is mixed in and the player is unchanged), and re-mixing sessions that were approved before the bed existed. Those are left as they are for now and may be remixed later (decided answer 5).

## Decided answers

Jordan answered `1a 2a 3a 4a 5a` on 21 December 2026 (issue #127). They are recorded as decided and are not to be changed by a build.

1. **Starting level while the narrator speaks: −26 LU below the voice**, adjusted after his listen of the cove (section 7). *Now −34: see "Changed after listening".*
2. **The listener cannot turn the bed off.** It is mixed into the audio and the player is unchanged.
3. **Credit-required (CC BY) recordings are allowed,** with the credit on the session page and the about page (section 5).
4. **+4 dB in pauses and silences,** with a pipeline setting (`steadyLevel`, section 6) to use one steady level instead. The level rises and falls with gentle fades of about 1 to 2 seconds, so it does not jump at each pause (section 1).
5. **Sessions voiced earlier are left as they are for now.** They may be remixed later.

## Changed after listening

Jordan listened to trial mixes of day 1 on 30 December 2026 (issue #160). The first replaces the level in answer 1; the +4 dB in pauses from answer 4 stays. These four are not to be changed by a build:

1. **Quieter: −34 LU in speech and −30 LU in pauses,** in place of −26 and −22. "It shouldn't ever be harsh against the main voice."
2. **Sounds come in with the story,** in place of playing from the first second to the last. "The sea should come in faintly at the 'island in the aegean'."
3. **Slower waves.** Frequent ones "would be more associated with rough water".
4. **Real waves, not reshaped ones.** Of the mixes with slowed waves: "it doesn't sound like waves". Of two recordings then tried at their natural speed, "Calm ocean waves" was "much better".

Chosen while making the mixes, and not put to Jordan one by one: the cicadas' recording, cue and level; the closing cue; the lengths of the fades; the filters; and the limits in sections 1 to 3 (9 dB for waves, 15 dB for their peaks, 28 LU for the clarity check, 5 s between waves). A build may adjust these if a measurement calls for it, and says so in its pull request. It may make the clarity check stricter, but never looser without Jordan's approval.
