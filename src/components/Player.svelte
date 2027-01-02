<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { initialState, isListening, progressFraction, reduce, statusLine, timeLeftLabel, toggleLabel, type EyeMode, type PlayerEvent } from '../lib/player-state';
  import { PICTURE_CREDIT } from '../lib/picture';
  import { askEnabled, buildPayload, sendShare, setAskEnabled, shareUrl, shouldAsk } from '../lib/share';
  import { recordVisit } from '../lib/visits';
  import { SCALE, clearRatings, loadRatings, ratingLabel, saveRating, type Rating } from '../lib/calm-rating';

  let { title = 'Session player', src = undefined, day = undefined, placeName = undefined, picture = undefined }: { title?: string; src?: string; day?: number; placeName?: string; picture?: { src: string; alt: string } } = $props();

  const endpoint = shareUrl();

  let state = $state(initialState);
  let audio: HTMLAudioElement | undefined = $state();
  let before: Rating | null = $state(null);
  let after: Rating | null = $state(null);
  let closed = $state(false); // the after-question has been answered or skipped
  let saved = $state(0);
  let askToShare = $state(true);
  let sharePrompt = $state(false); // the share line is showing for this session
  let section: HTMLElement | undefined = $state();
  let toggleButton: HTMLButtonElement | undefined = $state();
  let duration = $state(NaN);
  let current = $state(0);
  let left = $state(''); // changes only when the minute changes, so a screen reader is not told every second

  const listening = $derived(isListening(state.phase));
  const progress = $derived(progressFraction(duration, current));

  function onTime() {
    if (!audio) return;
    duration = audio.duration;
    current = audio.currentTime;
    const next = timeLeftLabel(duration, current);
    if (next !== left) left = next;
  }

  // While the painting fills the screen, the page behind it is inert and does not scroll, and focus moves to the play and pause button.
  $effect(() => {
    if (!listening || !section) return;
    const inerted: HTMLElement[] = [];
    for (let el: HTMLElement = section; el.parentElement; el = el.parentElement) {
      for (const sib of Array.from(el.parentElement.children)) {
        if (sib !== el && sib instanceof HTMLElement && !sib.inert) {
          sib.inert = true;
          inerted.push(sib);
        }
      }
    }
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    tick().then(() => toggleButton?.focus());
    return () => {
      for (const sib of inerted) sib.inert = false;
      document.body.style.overflow = overflow;
    };
  });

  function store() {
    try {
      return globalThis.localStorage;
    } catch {
      return undefined;
    }
  }

  onMount(() => {
    saved = loadRatings(store()).length;
    askToShare = askEnabled(store());
  });

  function finishRating(value: Rating | null) {
    after = value;
    closed = true;
    recordVisit(store(), { at: new Date().toISOString(), session: title });
    saveRating(store(), { at: new Date().toISOString(), session: title, before, after });
    saved = loadRatings(store()).length;
    sharePrompt = askToShare && shouldAsk(endpoint, store(), buildPayload(day, before, after));
  }

  async function share(choice: boolean) {
    sharePrompt = false;
    const payload = buildPayload(day, before, after);
    if (choice && payload) await sendShare(endpoint, payload); // a failure is silent by design
  }

  function toggleAsk(on: boolean) {
    askToShare = on;
    setAskEnabled(store(), on);
  }

  function clearAll() {
    clearRatings(store());
    saved = 0;
  }

  function send(event: PlayerEvent) {
    state = reduce(state, event);
  }

  const LATE_AFTER_MS = 6000; // the sound has not started
  const STOPPED_AFTER_SECONDS = 5; // the sound is playing but the time has not moved

  // Sound that has not come: after a few seconds of "Starting…", say so. The button then tries again.
  $effect(() => {
    if (state.phase !== 'loading' || state.trouble) return;
    const timer = globalThis.setTimeout(() => send({ type: 'late' }), LATE_AFTER_MS);
    return () => globalThis.clearTimeout(timer);
  });

  // Sound that stops part way: the time has not moved for a few seconds although it is meant to be playing.
  // A planned silence is part of the sound itself, so the time keeps moving through it and never shows these words.
  $effect(() => {
    if (state.phase !== 'playing') return;
    let last = audio?.currentTime ?? 0;
    let still = 0;
    const timer = globalThis.setInterval(() => {
      const now = audio?.currentTime ?? 0;
      still = now === last && !audio?.seeking ? still + 1 : 0;
      last = now;
      if (still >= STOPPED_AFTER_SECONDS) send({ type: 'stopped' });
    }, 1000);
    return () => globalThis.clearInterval(timer);
  });

  function onEnded() {
    // An early end (the sound was cut short) is not a finished session.
    if (audio && Number.isFinite(audio.duration) && audio.duration - audio.currentTime > 5) send({ type: 'stopped' });
    else send({ type: 'ended' });
  }

  // A play() that a newer load or pause cut short (AbortError) is not a failure; anything else is.
  function playFailed(e: unknown) {
    if ((e as { name?: string } | null)?.name === 'AbortError') return;
    fail();
  }

  // Once the session has begun to play, a failure is a stop part way: the screen and the place stay, the calm words
  // show, and the button carries on. Only a failure before any sound came shows the error screen.
  let hasPlayed = false;
  function fail() {
    send({ type: hasPlayed ? 'stopped' : 'error' });
  }

  // The one-shot "carry on from where it stopped" listener of a retry. The place to carry on from is kept in
  // `resumeAt` across retries (a load resets the time to zero, so a second retry must not read it again). It is
  // cleared once the seek has happened or the session is restarted, so it can never move a later attempt.
  let pendingResume: (() => void) | null = null;
  let resumeAt = 0;
  function clearPendingResume() {
    if (pendingResume) audio?.removeEventListener('loadedmetadata', pendingResume);
    pendingResume = null;
  }

  function retry() {
    if (!audio) return;
    if (!pendingResume) resumeAt = audio.currentTime;
    clearPendingResume();
    audio.load(); // asks for the sound again
    const resume = () => {
      pendingResume = null;
      const at = resumeAt;
      resumeAt = 0;
      if (at > 0 && at < audio!.duration) audio!.currentTime = at;
    };
    pendingResume = resume;
    audio.addEventListener('loadedmetadata', resume, { once: true });
    send({ type: 'retry' });
    audio.play().catch(playFailed);
  }

  function setupMediaSession() {
    if (!('mediaSession' in navigator)) return;
    navigator.mediaSession.metadata = new MediaMetadata({ title, artist: 'The Island' });
    navigator.mediaSession.setActionHandler('play', () => audio?.play());
    navigator.mediaSession.setActionHandler('pause', () => audio?.pause());
  }

  function begin(eyes: EyeMode) {
    if (!audio || !src) return;
    send({ type: 'choose-eyes', eyes });
    setupMediaSession();
    audio.play().catch(playFailed);
  }

  function toggle() {
    if (!audio) return;
    if (state.trouble) return retry();
    if (state.phase === 'loading') return;
    if (state.phase === 'playing') audio.pause();
    else {
      send({ type: 'resume' });
      audio.play().catch(playFailed);
    }
  }

  function again() {
    clearPendingResume();
    resumeAt = 0;
    hasPlayed = false;
    if (audio) {
      audio.currentTime = 0;
      audio.load(); // clears a failed source so the next play re-requests it
    }
    send({ type: 'restart' });
    before = null;
    after = null;
    closed = false;
    sharePrompt = false;
  }
</script>

<section class="player" class:listening aria-labelledby="player-heading" bind:this={section}>
  <h2 id="player-heading" class:hidden={listening}>{title}</h2>
  <audio
    bind:this={audio}
    {src}
    preload="auto"
    onplaying={() => { hasPlayed = true; send({ type: 'playing' }); }}
    onloadedmetadata={onTime}
    ontimeupdate={onTime}
    onpause={() => audio && !audio.ended && send({ type: 'pause' })}
    onended={onEnded}
    onerror={fail}
  ></audio>

  {#if !src}
    <p>Sessions are on their way. The player will appear here.</p>
    <button type="button" disabled>Play</button>
  {:else if state.phase === 'choose'}
    <p id="before-question">How calm do you feel right now? This is optional, and you can skip it.</p>
    <div class="row" role="group" aria-labelledby="before-question">
      {#each SCALE as n (n)}
        <button type="button" class="scale" aria-pressed={before === n} aria-label={ratingLabel(n)} onclick={() => (before = before === n ? null : n)}>{n}</button>
      {/each}
    </div>
    <p id="eyes-question" class="gap">Before we begin: would you like to keep your eyes open or closed? You can stop at any time.</p>
    <div class="row" role="group" aria-labelledby="eyes-question">
      <button type="button" onclick={() => begin('open')}>Eyes open</button>
      <button type="button" onclick={() => begin('closed')}>Eyes closed</button>
    </div>
  {:else if state.phase === 'error'}
    <p role="alert">Sorry, the audio could not play. Check your connection and try again.</p>
    <button type="button" onclick={again}>Try again</button>
  {:else if state.phase === 'ended'}
    {#if !closed}
      <p id="after-question" role="status">The session has finished. How calm do you feel now? This is optional.</p>
      <div class="row" role="group" aria-labelledby="after-question">
        {#each SCALE as n (n)}
          <button type="button" class="scale" aria-label={ratingLabel(n)} onclick={() => finishRating(n)}>{n}</button>
        {/each}
        <button type="button" onclick={() => finishRating(null)}>Skip</button>
      </div>
    {:else}
      <p role="status">Thank you for taking this time. Come back whenever you like.</p>
      {#if sharePrompt}
        <div class="share" role="group" aria-labelledby="share-question">
          <p id="share-question">Share these two numbers anonymously? They help show whether sessions like this one feel calming. Nothing else is sent.</p>
          <div class="row">
            <button type="button" onclick={() => share(true)}>Share</button>
            <button type="button" onclick={() => share(false)}>Not now</button>
          </div>
        </div>
      {/if}
      <button type="button" onclick={again}>Listen again</button>
    {/if}
  {:else}
    <div class="stage" class:plain={!picture}>
      {#if picture}
        <img class="painting" src={picture.src} alt={picture.alt} />
      {/if}
      <div class="shade">
        <div class="words">
          <h2 class="place">{placeName ?? title}</h2>
          <p class="left" role="status">{statusLine(state.phase, left, state.trouble)}</p>
        </div>
        <div class="line" aria-hidden="true"><span style="width: {progress * 100}%"></span></div>
        <button type="button" class="main" bind:this={toggleButton} aria-label={toggleLabel(state.phase, state.trouble)} aria-disabled={state.phase === 'loading' && !state.trouble} onclick={toggle}>
          {#if state.phase === 'playing'}
            <svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>
          {:else}
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13a1 1 0 0 0 1.5.9l10-6.5a1 1 0 0 0 0-1.8l-10-6.5A1 1 0 0 0 8 5.5z" /></svg>
          {/if}
        </button>
        <div class="foot">
          <a href="/map/">← Back to the island</a>
          {#if picture}<span class="credit">{PICTURE_CREDIT}</span>{/if}
        </div>
      </div>
    </div>
  {/if}
  {#if saved > 0 && !listening}
    <p class="note">
      {saved} {saved === 1 ? 'rating' : 'ratings'} saved on this device only.
      <button type="button" class="link" onclick={clearAll}>Clear my ratings</button>
    </p>
  {/if}
  {#if endpoint && !listening}
    <label class="note setting">
      <input type="checkbox" checked={askToShare} onchange={(e) => toggleAsk(e.currentTarget.checked)} />
      Ask to share my calm numbers
    </label>
  {/if}
</section>

<style>
  .player { margin-top: 2rem; padding: 1rem 1.25rem; border: 1px solid var(--border); border-radius: 0.75rem; }
  h2 { margin: 0 0 0.5rem; font-size: 1.125rem; }
  p { margin: 0 0 1rem; }
  .row { display: flex; flex-wrap: wrap; gap: 0.75rem; }
  button { font: inherit; padding: 0.6rem 1.25rem; border-radius: 999px; border: 1px solid var(--accent); background: var(--bg); color: var(--text); min-height: 44px; cursor: pointer; }
  .scale { min-width: 44px; padding: 0.6rem 0; }
  .scale[aria-pressed='true'] { background: var(--accent); color: var(--on-accent); }
  .gap { margin-top: 1.25rem; }
  .share { margin: 0 0 1rem; }
  .setting { display: flex; align-items: center; gap: 0.5rem; min-height: 44px; }
  .setting input { width: 1.25rem; height: 1.25rem; accent-color: var(--accent); }
  .note { margin: 1rem 0 0; font-size: 0.875rem; }
  .link { border: 0; background: none; text-decoration: underline; padding: 0.6rem 0.25rem; }
  button:disabled { opacity: 0.6; cursor: default; }
  .hidden { display: none; }
  .player.listening { margin: 0; padding: 0; border: 0; }
  .stage { position: fixed; inset: 0; z-index: 50; background: var(--bg); color: var(--text); overflow: hidden; }
  .painting { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
  .shade { position: absolute; inset: auto 0 0 0; display: flex; flex-direction: column; justify-content: flex-end; align-items: center; gap: 1rem; padding: 4rem 1.25rem 1rem; text-align: center; }
  /* Keyboard focus there is drawn in the paper colour too: the page's ink outline would vanish into the darkened block over a light painting. */
  /* The block of words is darkened, from its own top edge (the shade is only as tall as its content, so the words never rise out of the dark on a short or sideways screen); with the palette's ink, deepened, so the paper-coloured words meet AA over any painting, in light and dark. */
  .stage:not(.plain) .shade { --veil: color-mix(in srgb, color-mix(in srgb, var(--ink) 75%, black) 94%, transparent); color: var(--paper); --focus: var(--paper); background: linear-gradient(to bottom, transparent, var(--veil) 4rem); }
  .stage:not(.plain) button.main { border-color: var(--paper); background: var(--veil); color: var(--paper); }
  .words { width: 100%; max-width: 40rem; }
  .place { margin: 0; font-size: 1.5rem; font-weight: 600; }
  .left { margin: 0.25rem 0 0; min-height: 1.7em; }
  .line { width: 100%; max-width: 40rem; height: 2px; background: color-mix(in srgb, currentColor 35%, transparent); }
  .line span { display: block; height: 100%; background: currentColor; }
  button.main { width: 80px; height: 80px; min-height: 80px; padding: 0; display: grid; place-items: center; border-width: 2px; }
  button.main svg { width: 36px; height: 36px; fill: currentColor; }
  button.main[aria-disabled='true'] { opacity: 0.7; cursor: default; }
  .foot { display: flex; justify-content: space-between; align-items: center; width: 100%; max-width: 40rem; font-size: 0.875rem; }
  .foot a { display: inline-flex; align-items: center; min-height: 44px; }
  .credit { padding: 0.1rem 0.5rem; }
</style>
