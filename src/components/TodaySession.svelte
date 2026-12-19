<script lang="ts">
  import { onMount } from 'svelte';
  import { localDateString, placePicture, programmeDay, todaysSession, type PictureData, type SessionInfo } from '../lib/sessions';
  import { pictureProps } from '../lib/picture';

  let { sessions, places = {} }: { sessions: SessionInfo[]; places?: Record<string, PictureData> } = $props();

  const KEY = 'island-start-date';
  // Server-rendered default is day 1; replaced on the device once the stored start date is read.
  let day = $state(1);
  const session = $derived(todaysSession(sessions, day));
  const picture = $derived(placePicture(session, places));
  const pic = $derived(picture ? pictureProps(picture) : undefined);

  onMount(() => {
    const today = localDateString(new Date());
    let start = today;
    try {
      start = localStorage.getItem(KEY) ?? today;
      if (!localStorage.getItem(KEY)) localStorage.setItem(KEY, today);
    } catch {
      // Storage blocked: every visit counts as day 1, which still shows a session.
    }
    day = programmeDay(start, today);
  });
</script>

<section class="today" aria-labelledby="today-heading">
  <h2 id="today-heading">Today's session</h2>
  {#if session}
    {#if pic}
      <figure class="picture" style={`aspect-ratio: ${pic.aspectRatio}`}>
        <img src={pic.src} alt={pic.alt} width={pic.width} height={pic.height} loading={pic.loading} decoding={pic.decoding} />
        <figcaption>{pic.credit}</figcaption>
      </figure>
    {/if}
    <p class="name">{session.title}{session.minutes ? ` · about ${session.minutes} minutes` : ''}</p>
    <a class="go" href={`/sessions/${session.slug}/`}>Open today's session</a>
  {:else}
    <p>Sessions are on their way.</p>
  {/if}
  <p class="more"><a href="/map/">See the island map</a></p>
</section>

<style>
  .today { margin-top: 2rem; padding: 1rem 1.25rem; border: 1px solid var(--border); border-radius: 0.75rem; }
  h2 { margin: 0 0 0.5rem; font-size: 1.125rem; }
  .name { margin: 0 0 1rem; }
  .more { margin: 1rem 0 0; }
  .more a { display: inline-block; min-height: 44px; line-height: 44px; }
  .go { display: inline-flex; align-items: center; min-height: 44px; padding: 0 1.25rem; border-radius: 999px; border: 1px solid var(--accent); background: var(--accent); color: var(--on-accent); text-decoration: none; }
  .picture { position: relative; margin: 0 0 1rem; background: var(--surface); border: 1px solid var(--border); border-radius: 0.75rem; overflow: hidden; }
  .picture img { display: block; width: 100%; height: 100%; object-fit: cover; animation: picture-fade 900ms ease-out both; }
  .picture figcaption { position: absolute; right: 0.5rem; bottom: 0.5rem; padding: 0.1rem 0.5rem; border-radius: 999px; font-size: 0.8125rem; line-height: 1.5; background: var(--bg); color: var(--text); }
  @keyframes picture-fade { from { opacity: 0; } to { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .picture img { animation: none; } }
</style>
