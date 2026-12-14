<script lang="ts">
  import { onMount } from 'svelte';
  import { loadRatings } from '../lib/calm-rating';
  import { loadVisits } from '../lib/visits';
  import {
    dotPositions, groupByRegion, inSentence, listJoiner, nextPlaces, nextPlacesLead, placeStatus, visitedPlaceIds,
    type CurriculumEntry, type MapPlace, type MapRegion, type MapSession,
  } from '../lib/island-map';
  import { pictureProps } from '../lib/picture';

  let { places, regions, sessions, curriculum }: { places: MapPlace[]; regions: MapRegion[]; sessions: MapSession[]; curriculum: CurriculumEntry[] } = $props();

  // Rendered as "not visited" first; the device's history is read once the page is on the screen.
  let visited = $state(new Set<string>());
  onMount(() => {
    try {
      const store = globalThis.localStorage;
      visited = visitedPlaceIds([...loadVisits(store), ...loadRatings(store)], sessions, curriculum);
    } catch {
      // Storage blocked: the map still works, with nothing marked.
    }
  });

  const shown = $derived(places.map((p) => ({ ...p, visited: visited.has(p.id) })));
  const groups = $derived(groupByRegion(shown, regions));
  const dots = $derived(dotPositions(shown));
  const anyVisited = $derived(shown.some((p) => p.visited));
  const next = $derived(nextPlaces(shown));
</script>

<svg class="drawing" viewBox="0 0 320 240" aria-hidden="true" focusable="false">
  <path class="sea" d="M0 0h320v240H0z" />
  <path class="land" d="M30 170c-10-45 25-95 70-105 20-45 80-55 120-35 45 15 80 55 75 100-5 45-45 70-95 70-45 10-95 5-130-10-20-5-35-12-40-20z" />
  {#each shown as p (p.id)}
    {@const pos = dots.get(p.id)}
    {#if pos}<circle class={p.visited ? 'dot been' : 'dot'} cx={pos.x} cy={pos.y} r={p.visited ? 6 : 4} />{/if}
  {/each}
</svg>

<div role="status">
  {#if !anyVisited}
    <p class="count">Places you listen to are marked here, on this device only.</p>
  {:else if next.length > 0}
    <p class="count next">{nextPlacesLead(next.length)}{#each next as n, i (n.place.id)}<a href={`/sessions/${n.session.slug}/`}>{inSentence(n.place.name)}</a>{listJoiner(i, next.length)}{/each}</p>
  {/if}
</div>

{#each groups as g (g.region.id)}
  <section aria-labelledby={`region-${g.region.id}`}>
    <h2 id={`region-${g.region.id}`}>{g.region.name}</h2>
    <ul>
      {#each g.places as p (p.id)}
        {@const pic = p.image ? pictureProps(p.image) : undefined}
        <li class={p.visited ? 'place been' : 'place'}>
          <div class="shape">
            {#if pic}<img src={pic.src} alt={pic.alt} width={pic.width} height={pic.height} loading={pic.loading} decoding={pic.decoding} />{/if}
          </div>
          <div class="text">
            <h3>
              {#if p.sessions.length === 1}<a href={`/sessions/${p.sessions[0].slug}/`}>{p.name}</a>{:else}{p.name}{/if}
            </h3>
            <p>{placeStatus(p)}{#if p.sessions.length === 1}: {p.sessions[0].title}{/if}</p>
            {#if p.sessions.length > 1}
              <ul class="sessions" aria-label={`Sessions at ${p.name}`}>
                {#each p.sessions as s (s.slug)}<li><a href={`/sessions/${s.slug}/`}>{s.title}</a></li>{/each}
              </ul>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </section>
{/each}

<style>
  .drawing { display: block; width: 100%; height: auto; margin: 1rem 0; border: 1px solid var(--border); border-radius: 0.75rem; }
  .sea { fill: var(--surface); }
  .land { fill: var(--leaf); }
  .dot { fill: var(--paper); opacity: 0.7; }
  .dot.been { fill: var(--warm); opacity: 1; stroke: var(--ink); stroke-width: 1.5; }
  .count { margin: 0 0 1rem; }
  .next a { display: inline-block; min-height: 44px; line-height: 44px; }
  h2 { margin: 1.5rem 0 0.5rem; font-size: 1.25rem; font-weight: 600; }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.75rem; }
  .place { display: grid; grid-template-columns: 6rem 1fr; gap: 0.75rem; align-items: center; padding: 0.5rem; border: 1px solid var(--border); border-radius: 0.75rem; }
  .place.been { border-width: 2px; border-color: var(--warm); }
  .shape { aspect-ratio: 1024 / 768; border-radius: 0.5rem; overflow: hidden; background: var(--surface); border: 1px solid var(--border); }
  .shape img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .text h3 { margin: 0; font-size: 1.125rem; font-weight: 600; }
  .text p { margin: 0; font-size: 1rem; }
  .sessions { display: block; margin-top: 0.25rem; }
  .sessions li { margin: 0; }
  .text a { display: inline-block; min-height: 44px; line-height: 44px; }
</style>
