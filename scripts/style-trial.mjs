#!/usr/bin/env node
// The style trial (specs/visual-style.md): one picture for each of three places in each of three styles, a five-colour
// palette and a 375 px home-screen mock for each style, and a contact sheet. Nothing is published to the app.
// Usage: node scripts/style-trial.mjs [--out DIR]
//        node scripts/style-trial.mjs --mode places   (one picture per place, in the chosen style, for public/images/places/; see specs/visual-style.md "Place images")
// Secrets read from the environment only: IMAGE_API_KEY (image service) and ANTHROPIC_API_KEY (the picture check).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fluxAdapter, visionChecker } from './lib/image-adapter.mjs';
import { lintScript } from './lint-script.mjs';

export class CostCapError extends Error {}

/**
 * The styles a round shows: those named in `ids` (in that order), or else every style.
 * @param {{ id: string }[]} styles
 * @param {string[] | null} [ids]
 */
export function pickStyles(styles, ids = null) {
  if (!Array.isArray(ids) || !ids.length) return styles;
  return ids.map((id) => {
    const st = styles.find((x) => x.id === id);
    if (!st) throw new Error(`image.trialStyleIds names "${id}", which is not a style in image.styles`);
    return st;
  });
}

/**
 * The places a round shows: those named in `ids` (in that order), or else the first place listed in each of the first three regions.
 * @param {{ regions: any[], places: any[] }} data
 * @param {number} [count]
 * @param {string[] | null} [ids]
 */
export function pickPlaces(data, count = 3, ids = null) {
  if (Array.isArray(ids) && ids.length) {
    return ids.map((id) => {
      const p = data.places.find((x) => x.id === id);
      if (!p) throw new Error(`image.trialPlaceIds names "${id}", which is not a place in content/places.json`);
      return p;
    });
  }
  return data.regions.slice(0, count).map((r) => data.places.find((p) => p.region === r.id)).filter(Boolean);
}

/** The prompt for one picture: only the place's world-bible fields, plus the island's palette and the style's fixed sentence. */
export function buildPrompt(place, island, style) {
  const sights = place.sights.slice(0, 4).join('; ');
  return [
    `A ${style.sentence}`,
    `Scene: ${place.name}, a place on a raw Aegean island. Time of day: ${place.timeOfDay}. Light: ${place.light}`,
    `What can be seen: ${sights}.`,
    `Colours of the island: ${island.palette}`,
    'Daylight or soft light, shoreline and land, a visible way out. No people, no faces, no text, no deep water, storms, caves, darkness or cliff edges.',
  ].join('\n');
}

/**
 * What the picture check is told to look for (from docs/script-guardrails.md, Imagery and Audio and images).
 * The forbidden things are that list unchanged. The rest tells the check how to judge: a clear breach as a calm
 * viewer would see it, not anything that "could read as" one, since a sea seen from the shore is always darker far out
 * and the places' own descriptions ask for a low sun.
 */
export const CHECK_RULES = [
  'This picture illustrates a calm place on an island for a relaxation app. Judge the whole picture as a calm viewer would see it at a glance.',
  'Reject it only if it clearly shows one of these:',
  '- A face, or a person in distress.',
  '- Deep or dark water, storms, caves, tunnels, darkness, heights or cliff edges, or being stranded with no way off.',
  'These do not count, and are what the picture should show:',
  '- Open sea seen from the shore, even where it is a darker blue toward the horizon, when there are shallows, a beach or a quay in front.',
  '- Soft low sun at dawn or dusk. Soft light is allowed; only night, or a scene mostly in darkness, is not.',
  '- Hills, headlands or rocks seen from the shore or from a path. Shade under a rock or a tree.',
  '- A beach, a path, a quay or a moored boat: each is a visible way out.',
  'These do count:',
  '- The viewer in or over deep water, or looking down into it. Water that fills the picture, dark, with no shore.',
  '- A storm sea or sky. A cave or tunnel mouth as a subject of the picture.',
  '- The viewer standing at an unprotected edge with a drop below.',
  'If you are unsure whether something is a breach, it is not one. In "reasons" list only what is clearly broken, one short sentence each; leave it empty when the picture passes.',
].join('\n');

/** Tracks estimated spend against the cap for the whole run. */
export function makeBudget(capUsd) {
  let spent = 0;
  return {
    total: () => spent,
    /** Throws before a call whose estimated cost would take the run past the cap. */
    ensure(estUsd) {
      if (spent + estUsd > capUsd) throw new CostCapError(`the next step would take the run past US$${capUsd}; stopping`);
    },
    record(usd) { spent += usd; },
  };
}

/** One picture, checked before it is kept. A rejected picture is made again at most `maxRegenerations` times. */
export async function makeChecked({ prompt, seed, adapter, checker, budget, image }) {
  const reasons = [];
  const checkEst = (image.checkerInputTokensPerImage * image.checkerPricing.inputPerMTokUsd + image.checkerMaxOutputTokens * image.checkerPricing.outputPerMTokUsd) / 1e6;
  const attempts = image.maxRegenerations + 1;
  let last = null;
  for (let n = 1; n <= attempts; n++) {
    budget.ensure(image.pricePerImageUsd + checkEst);
    const made = await adapter.generate({ prompt, seed: seed + n - 1 });
    budget.record(made.costUsd);
    const verdict = await checker.check({ png: made.png, rules: CHECK_RULES });
    budget.record(verdict.costUsd);
    if (verdict.ok) return { status: 'kept', png: made.png, attempts: n, reasons: [] };
    reasons.push(...verdict.reasons);
    last = made.png;
  }
  // The last rejected picture is handed back so Jordan can see what the check turned down; it is never used in the app or a mock.
  return { status: 'rejected', attempts, reasons, png: last };
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A 375 px wide home-screen mock drawn with the style's palette. `imageHref` is a self-contained data URL (SVGs shown as images on GitHub cannot load separate files), or null. */
export function homeMock(style, place, imageHref, credit) {
  const [paper, water, leaf, warm, ink] = style.palette;
  return [
    '<svg xmlns="http://www.w3.org/2000/svg" width="375" height="667" viewBox="0 0 375 667" role="img" aria-label="Home screen mock">',
    `<title>Home screen mock, style ${esc(style.id)}: ${esc(style.name)}</title>`,
    `<rect width="375" height="667" fill="${paper}"/>`,
    `<text x="24" y="64" font-family="system-ui, sans-serif" font-size="28" fill="${ink}">The Island</text>`,
    `<text x="24" y="92" font-family="system-ui, sans-serif" font-size="15" fill="${ink}">Today's place: ${esc(place.name)}</text>`,
    imageHref
      ? `<image href="${esc(imageHref)}" x="24" y="116" width="327" height="245" preserveAspectRatio="xMidYMid slice"/>`
      : `<rect x="24" y="116" width="327" height="245" rx="12" fill="${water}"/>`,
    `<rect x="24" y="392" width="327" height="64" rx="12" fill="${leaf}"/>`,
    `<text x="44" y="430" font-family="system-ui, sans-serif" font-size="17" fill="${ink}">Today's session</text>`,
    `<rect x="24" y="480" width="327" height="52" rx="26" fill="${warm}"/>`,
    `<text x="187.5" y="512" text-anchor="middle" font-family="system-ui, sans-serif" font-size="17" fill="${ink}">Begin</text>`,
    `<rect x="24" y="552" width="327" height="40" rx="12" fill="${water}"/>`,
    `<text x="24" y="630" font-family="system-ui, sans-serif" font-size="12" fill="${ink}">${esc(credit)}</text>`,
    '</svg>',
    '',
  ].join('\n');
}

/** The contact sheet: places by styles, then palettes and mocks, with rejected or unmade pictures reported. */
export function contactSheet({ places, styles, results, codeDrawn = {}, credit, spentUsd, capUsd }) {
  const hasCode = Object.keys(codeDrawn).length > 0;
  const head = ['Place', ...styles.map((s) => `${s.id}. ${s.name}`), ...(hasCode ? ['B drawn in code'] : [])];
  const rows = places.map((p) => {
    const cells = styles.map((s) => {
      const r = results[p.id]?.[s.id];
      if (!r) return 'Not made (cost limit reached)';
      if (r.status === 'kept') return `![${p.name}, ${s.name.toLowerCase()} style. ${credit}.](images/${p.id}-${s.id}.png)`;
      const why = `Rejected after ${r.attempts} tries: ${r.reasons.join('; ') || 'no reason given'}`;
      return r.shown ? `${why}<br>![${p.name}, ${s.name.toLowerCase()} style, rejected by the picture check. ${credit}.](rejected/${p.id}-${s.id}.png)` : why;
    });
    if (hasCode) cells.push(codeDrawn[p.id] ? `![${p.name}, drawn in code. ${credit}.](code-drawn/${codeDrawn[p.id]})` : 'Not available');
    return [p.name, ...cells];
  });
  const table = [head, head.map(() => '---'), ...rows].map((r) => `| ${r.join(' | ')} |`).join('\n');
  const palettes = styles.map((s) => `### ${s.id}. ${s.name}\n\n${s.sentence}\n\n${s.palette.map((c) => `\`${c}\``).join(' · ')}\n\n![Home screen mock, style ${s.id}](mock-${s.id}.svg)`).join('\n\n');
  return [
    '# Style trial',
    '',
    `${places.length} places in ${styles.length} styles, each style with a five-colour palette and a home-screen mock, so pictures and screens can be judged together. Nothing here is published to the app. Every picture is ${credit.toLowerCase()}.`,
    '',
    '**To choose:** reply on this pull request with a letter (' + styles.map((s) => s.id).join(', ').replace(/, ([^,]*)$/, ' or $1') + (hasCode ? ', or "B drawn in code"' : '') + '), or ask for another round and say what to change.',
    '',
    table,
    '',
    'A picture under "Rejected" is the last try the picture check turned down. It is shown for review only, so the check can be judged too.',
    '',
    '## Palettes and home-screen mocks',
    '',
    palettes,
    '',
    `Cost of this run: US$${spentUsd.toFixed(2)} (limit US$${capUsd}).`,
    '',
  ].join('\n');
}

/** Files in `dir` that belong to each place (named `<place id>...`). */
export function findCodeDrawn(dir, places) {
  if (!existsSync(dir)) return {};
  const files = readdirSync(dir);
  const out = {};
  for (const p of places) {
    const f = files.find((n) => n.startsWith(p.id) && /\.(svg|png)$/.test(n));
    if (f) out[p.id] = f;
  }
  return out;
}

/** Run the whole trial into `outDir`. Returns `{ results, spentUsd, stoppedEarly }`. */
export async function runTrial({ data, config, adapter, checker, outDir, log = console.error }) {
  const { image } = config;
  // A round can name its own places (image.trialPlaceIds); without that, the first place of the first three regions.
  const places = pickPlaces(data, 3, image.trialPlaceIds);
  const styles = pickStyles(image.styles, image.trialStyleIds);
  const budget = makeBudget(image.trialCapUsd);
  const imgDir = join(outDir, 'images');
  mkdirSync(imgDir, { recursive: true });
  const rejDir = join(outDir, 'rejected');
  const results = {};
  let stoppedEarly = false;
  try {
    for (const place of places) {
      results[place.id] = {};
      for (const style of styles) {
        const r = await makeChecked({ prompt: buildPrompt(place, data.island, style), seed: image.seed, adapter, checker, budget, image });
        if (r.status === 'kept') writeFileSync(join(imgDir, `${place.id}-${style.id}.png`), r.png);
        const shown = r.status === 'rejected' && Boolean(r.png);
        if (shown) { mkdirSync(rejDir, { recursive: true }); writeFileSync(join(rejDir, `${place.id}-${style.id}.png`), r.png); }
        results[place.id][style.id] = { status: r.status, attempts: r.attempts, reasons: r.reasons, shown };
        log(`${place.id} ${style.id}: ${r.status} (${r.attempts} ${r.attempts === 1 ? 'try' : 'tries'}), spent so far US$${budget.total().toFixed(2)}`);
      }
    }
  } catch (e) {
    if (!(e instanceof CostCapError)) throw e;
    stoppedEarly = true;
    log(e.message);
  }
  const first = places[0];
  for (const style of styles) {
    const kept = results[first.id]?.[style.id]?.status === 'kept';
    writeFileSync(join(outDir, `mock-${style.id}.svg`), homeMock(style, first, kept ? `data:image/png;base64,${readFileSync(join(imgDir, `${first.id}-${style.id}.png`)).toString('base64')}` : null, image.credit));
  }
  const sheet = contactSheet({ places, styles, results, codeDrawn: findCodeDrawn(join(outDir, 'code-drawn'), places), credit: image.credit, spentUsd: budget.total(), capUsd: image.trialCapUsd });
  writeFileSync(join(outDir, 'README.md'), sheet);
  log(`cost of this run: US$${budget.total().toFixed(2)} (limit US$${image.trialCapUsd})`);
  return { results, spentUsd: budget.total(), stoppedEarly };
}

// ---- Places mode (#48): one picture for every place, in the chosen style, with the fixed settings ----

/** Rules from the script lint that apply to alt text (the claims and imagery rules); the structure rules are for session scripts only. */
const ALT_RULES = new Set(['imagery', 'body-and-breath', 'memories', 'banned-phrase', 'claims', 'uk-spelling']);

/** The problems with an alt text, as the claims rules see it (empty when it passes). */
export function altProblems(alt) {
  return lintScript(alt).filter((f) => ALT_RULES.has(f.rule)).map((f) => f.message);
}

/** Alt text written from the place description: its name and first sentence, or its first sight if that sentence fails the claims rules. */
export function placeAlt(place) {
  const first = place.description.split(/(?<=[.!?])\s+/)[0].replace(/^You (stand|walk|sit|are)\b/, 'A view where you $1');
  const tries = [`${place.name}: ${first}`, `${place.name}: ${place.sights[0]}.`, `${place.name}.`];
  return tries.find((t) => altProblems(t).length === 0) ?? tries[2];
}

/**
 * The ImageMagick command to use: `magick` (ImageMagick 7) if present, else `convert` (ImageMagick 6, which Ubuntu's apt
 * package still ships). Checked before any paid call, so a run without it stops at no cost. Throws when neither works or
 * the one found cannot write WebP.
 * @param {(cmd: string, args: string[], opts?: object) => unknown} [run]
 */
export function findImageMagick(run = execFileSync) {
  for (const bin of ['magick', 'convert']) {
    let out;
    try { out = String(run(bin, ['-version'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })); } catch { continue; }
    if (!/ImageMagick/i.test(out)) continue;
    const delegates = out.match(/^Delegates[^:]*:(.*)$/m);
    if (delegates && !/\bwebp\b/i.test(delegates[1])) throw new Error(`ImageMagick (${bin}) was found but cannot write WebP; nothing was spent`);
    return bin;
  }
  throw new Error('ImageMagick is not installed (neither `magick` nor `convert` was found); nothing was spent');
}

/** Turns a PNG into a WebP at most `maxBytes` and `width` px wide, lowering the quality until it fits. ImageMagick does the work (no new dependency). */
/** @param {Buffer} png @param {{ width: number, maxBytes: number, run?: (cmd: string, args: string[]) => unknown, bin?: string, tmp: string }} opts */
export function toWebp(png, { width, maxBytes, run = execFileSync, bin = 'convert', tmp }) {
  const src = join(tmp, 'in.png');
  const dst = join(tmp, 'out.webp');
  writeFileSync(src, png);
  try {
    for (const q of [82, 74, 66, 58, 50, 42, 34]) {
      run(bin, [src, '-resize', `${width}x`, '-strip', '-quality', String(q), dst]);
      const out = readFileSync(dst);
      if (out.length <= maxBytes) return out;
    }
  } finally {
    rmSync(src, { force: true });
    rmSync(dst, { force: true });
  }
  throw new Error(`could not make the picture ${maxBytes} bytes or smaller`);
}

/**
 * Adds an `image` field to each named place in the text of content/places.json, and lists the places left without a picture.
 * Done on the text, so the file's hand-set layout and every other line stay as they are.
 * @param {string} text @param {Record<string, {src:string, alt:string, credit:string}>} images @param {string[]} pending
 */
export function addImagesToPlacesJson(text, images, pending) {
  // A re-run replaces the earlier list of places left without a picture.
  let out = text.replace(/,\n {2}"imagesPending": \[[^\]]*\]/, '');
  for (const [id, img] of Object.entries(images)) {
    const at = out.indexOf(`"id": "${id}"`);
    if (at < 0) throw new Error(`no place "${id}" in content/places.json`);
    const re = /"phases": \[[^\]]*\]/g;
    re.lastIndex = at;
    const m = re.exec(out);
    if (!m) throw new Error(`place "${id}" has no phases line`);
    const end = m.index + m[0].length;
    if (/^,\s*"image"/.test(out.slice(end))) throw new Error(`place "${id}" already has an image`);
    out = `${out.slice(0, end)},\n      "image": ${JSON.stringify(img)}${out.slice(end)}`;
  }
  if (pending.length) {
    const close = out.lastIndexOf('\n}');
    out = `${out.slice(0, close)},\n  "imagesPending": ${JSON.stringify(pending)}${out.slice(close)}`;
  }
  return out;
}

/** The contact sheet for the pull request: every place with its picture, and those left without one. */
export function placesSheet({ places, images, pending, reasons, credit, spentUsd, capUsd }) {
  const rows = places.map((p) => {
    const img = images[p.id];
    return `| ${p.name} | ${img ? `![${img.alt}](${img.src.replace('/images/places/', '../../public/images/places/')})` : `No picture: ${reasons[p.id] || 'not made'}`} |`;
  });
  return [
    '# Place pictures',
    '',
    `One picture for each of the ${places.length} places, made once with the fixed settings in \`scripts/pipeline.config.json\`. Every picture is ${credit.toLowerCase()}. Merging this pull request approves them; nothing is published before that.`,
    '',
    ...(pending.length ? [`**Left without a picture (the picture check turned it down twice):** ${pending.map((id) => places.find((p) => p.id === id)?.name ?? id).join(', ')}. Ask for another run for these, or say what to change.`, ''] : []),
    '| Place | Picture |', '| --- | --- |', ...rows,
    '',
    `Cost of this run: US$${spentUsd.toFixed(2)} (limit US$${capUsd}).`,
    '',
  ].join('\n');
}

/**
 * Makes one picture per place that has none yet, writes them to `<root>/public/images/places/<id>.webp`, adds the `image` fields to
 * `<root>/content/places.json`, and writes the contact sheet. A place whose picture fails the check twice more is listed and left without one.
 */
export async function runPlaces({ root = '.', config, adapter, checker, convert = toWebp, log = console.error, tmp }) {
  const { image } = config;
  const placesPath = join(root, 'content/places.json');
  const text = readFileSync(placesPath, 'utf8');
  const data = JSON.parse(text);
  const style = image.styles.find((s) => s.id === image.placeStyleId) ?? image.styles[0];
  const budget = makeBudget(image.placesCapUsd);
  const dir = join(root, 'public/images/places');
  mkdirSync(dir, { recursive: true });
  const images = {};
  const pending = [];
  const reasons = {};
  let failure = null;
  for (const place of data.places) {
    if (place.image) { images[place.id] = place.image; continue; }
    // After an error, the places not yet made are listed, and the pictures already paid for are still written below.
    if (failure) { pending.push(place.id); reasons[place.id] = 'not made: the run stopped on an error'; continue; }
    try {
      const r = await makeChecked({ prompt: buildPrompt(place, data.island, style), seed: image.seed, adapter, checker, budget, image });
      if (r.status !== 'kept') {
        pending.push(place.id);
        reasons[place.id] = r.reasons.join('; ') || 'the picture check turned it down';
        log(`${place.id}: rejected after ${r.attempts} tries`);
        continue;
      }
      writeFileSync(join(dir, `${place.id}.webp`), convert(r.png, { width: image.placeWidth, maxBytes: image.placeMaxBytes, tmp }));
      const alt = placeAlt(place);
      images[place.id] = { src: `/images/places/${place.id}.webp`, alt, credit: image.credit };
      log(`${place.id}: kept (${r.attempts} ${r.attempts === 1 ? 'try' : 'tries'}), spent so far US$${budget.total().toFixed(2)}`);
    } catch (e) {
      if (e instanceof CostCapError) { pending.push(place.id); reasons[place.id] = 'the cost limit was reached'; log(e.message); continue; }
      failure = e;
      pending.push(place.id);
      reasons[place.id] = `the run stopped on an error: ${e.message}`;
      log(`${place.id}: ${e.message}`);
    }
  }
  const added = Object.fromEntries(data.places.filter((p) => !p.image && images[p.id]).map((p) => [p.id, images[p.id]]));
  writeFileSync(placesPath, addImagesToPlacesJson(text, added, pending));
  const outDir = join(root, 'docs/place-images');
  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'README.md'), placesSheet({ places: data.places, images, pending, reasons, credit: image.credit, spentUsd: budget.total(), capUsd: image.placesCapUsd }));
  log(`cost of this run: US$${budget.total().toFixed(2)} (limit US$${image.placesCapUsd}); ${Object.keys(added).length} made, ${pending.length} left without`);
  if (failure) throw failure;
  return { images, pending, spentUsd: budget.total() };
}

/** @param {string[]} argv @param {Record<string, string | undefined>} [env] @param {string} [root] @param {(cmd: string, args: string[], opts?: object) => unknown} [run] */
export async function main(argv, env = process.env, root = '.', run = execFileSync) {
  const o = argv.indexOf('--out');
  const outDir = o >= 0 ? argv[o + 1] : join(root, 'docs', 'style-trial');
  try {
    const config = JSON.parse(readFileSync(join(root, 'scripts/pipeline.config.json'), 'utf8'));
    const data = JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8'));
    const m = argv.indexOf('--mode');
    if (m >= 0 && argv[m + 1] === 'places') {
      // Place pictures are wider than the trial's (1200 px); the style, model and seed are the fixed ones.
      const sized = { ...config.image, width: config.image.placeWidth, height: config.image.placeHeight };
      // Before any paid call: the pictures become WebP through ImageMagick, so stop now if it is missing.
      const bin = findImageMagick(run);
      const tmp = mkdtempSync(join(tmpdir(), 'places-'));
      try {
        const convert = (png, opts) => toWebp(png, { ...opts, bin });
        await runPlaces({ root, config, adapter: fluxAdapter(sized, env.IMAGE_API_KEY), checker: visionChecker(config.image, env.ANTHROPIC_API_KEY, config.model), convert, tmp });
      } finally { rmSync(tmp, { recursive: true, force: true }); }
      return 0;
    }
    const adapter = fluxAdapter(config.image, env.IMAGE_API_KEY);
    const checker = visionChecker(config.image, env.ANTHROPIC_API_KEY, config.model);
    await runTrial({ data, config, adapter, checker, outDir });
    return 0;
  } catch (e) {
    console.error(`style trial failed: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
