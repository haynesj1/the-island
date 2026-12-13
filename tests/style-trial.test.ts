import { afterEach, describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CHECK_RULES, addImagesToPlacesJson, altProblems, buildPrompt, findImageMagick, main, placeAlt, runPlaces, toWebp, contactSheet, findCodeDrawn, homeMock, makeBudget, makeChecked, pickPlaces, pickStyles, runTrial, CostCapError } from '../scripts/style-trial.mjs';
import { fluxAdapter, visionChecker } from '../scripts/lib/image-adapter.mjs';

const fileConfig = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));
// Most tests run the default round (three places); the round named in the file is tested on its own below.
// The trial's own sample styles live here: the app's config holds only the chosen style (C), so the trial script is tested with these.
const sampleStyles = [
  {
    "id": "A",
    "name": "Soft watercolour",
    "sentence": "Soft watercolour: loose washes, pale paper showing through, no hard outlines.",
    "palette": [
      "#F3EEE4",
      "#CFE3E1",
      "#9DB8A4",
      "#E8B9A0",
      "#4F6A74"
    ]
  },
  {
    "id": "B",
    "name": "Flat illustration",
    "sentence": "Flat illustration: simple shapes in a small muted palette, like cut paper.",
    "palette": [
      "#F1EAD9",
      "#BFD3CF",
      "#7F9F8B",
      "#D98E73",
      "#3F5560"
    ]
  },
  {
    "id": "C",
    "name": "Gentle painted light",
    "sentence": "Gentle painted light: gouache-like, soft edges, a little more depth and warmth.",
    "palette": [
      "#F4E9D6",
      "#C5D8D3",
      "#8DA98F",
      "#E2A27E",
      "#46596A"
    ]
  },
  {
    "id": "D",
    "name": "Painted animation backdrop",
    "sentence": "Painted animation backdrop: a hand-painted background from a hand-drawn animated film, soft brushed skies, simple rounded forms, gentle warm light, no outlines.",
    "palette": [
      "#F5EBD8",
      "#BFDCD9",
      "#8FB08A",
      "#E9A77C",
      "#44586A"
    ]
  },
  {
    "id": "E",
    "name": "Woodblock print",
    "sentence": "Woodblock print: flat areas of softly graded colour with fine outlines and visible paper grain, in the manner of a traditional landscape print, in warm tones.",
    "palette": [
      "#F2E8D5",
      "#B9CFCB",
      "#86A088",
      "#D9906C",
      "#3A4A58"
    ]
  }
];
const config = { ...fileConfig, image: { ...fileConfig.image, styles: sampleStyles.slice(0, 3) } };
const data = JSON.parse(readFileSync('content/places.json', 'utf8'));
const { image } = config;
const png = Buffer.from('fake-png');

const fakeAdapter = () => {
  const calls: { prompt: string; seed: number }[] = [];
  return { calls, async generate(a: { prompt: string; seed: number }) { calls.push(a); return { png, costUsd: image.pricePerImageUsd }; } };
};
/** A checker that answers from a list (true = fine), then repeats the last answer. */
const fakeChecker = (answers: boolean[], reasons = ['a face']) => {
  let i = 0;
  return { async check() { const ok = answers[Math.min(i++, answers.length - 1)]; return { ok, reasons: ok ? [] : reasons, costUsd: 0.005 }; } };
};

const dirs: string[] = [];
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = mkdtempSync(join(tmpdir(), 'trial-')); dirs.push(d); return d; };

describe('pickPlaces', () => {
  it('takes the first place of each of the first three regions', () => {
    const picked = pickPlaces(data);
    expect(picked.map((p: { id: string }) => p.id)).toEqual(['the-cove', 'path-from-the-cove', 'the-harbour']);
    expect(new Set(picked.map((p: { region: string }) => p.region)).size).toBe(3);
  });
  it('takes the places a round names, in that order', () => {
    expect(pickPlaces(data, 3, ['thyme-slope', 'the-cove']).map((p: { id: string }) => p.id)).toEqual(['thyme-slope', 'the-cove']);
    expect(pickPlaces(data, 3, []).map((p: { id: string }) => p.id)).toEqual(['the-cove', 'path-from-the-cove', 'the-harbour']);
  });
  it('stops on a place that does not exist', () => {
    expect(() => pickPlaces(data, 3, ['the-cove', 'no-such-place'])).toThrow(/"no-such-place", which is not a place/);
  });
  it('takes the styles a round names, every style without a list, and stops on one that does not exist', () => {
    const all = sampleStyles;
    expect(pickStyles(all, ['E', 'A']).map((x: { id: string }) => x.id)).toEqual(['E', 'A']);
    expect(pickStyles(all)).toBe(all);
    expect(pickStyles(all, [])).toBe(all);
    expect(() => pickStyles(all, ['Z'])).toThrow(/"Z", which is not a style/);
  });
  it('a full run of a round that names its places and styles makes only those pictures', async () => {
    const out = tmp();
    const adapter = fakeAdapter();
    const ids = ['the-cove', 'thyme-slope'];
    const round = { ...fileConfig, image: { ...fileConfig.image, styles: sampleStyles, trialPlaceIds: ids, trialStyleIds: ['D', 'E'] } };
    const r = await runTrial({ data, config: round, adapter, checker: fakeChecker([true]), outDir: out, log: () => {} });
    expect(adapter.calls).toHaveLength(4);
    expect(r.stoppedEarly).toBe(false);
    const sheet = readFileSync(join(out, 'README.md'), 'utf8');
    for (const id of ids) for (const st of ['D', 'E']) expect(sheet).toContain(`(images/${id}-${st}.png)`);
    expect(sheet).toContain('| Place | D. Painted animation backdrop | E. Woodblock print |');
    expect(existsSync(join(out, 'images', 'the-cove-A.png'))).toBe(false);
    expect(existsSync(join(out, 'mock-D.svg'))).toBe(true);
    expect(existsSync(join(out, 'mock-A.svg'))).toBe(false);
  });
});

describe('buildPrompt', () => {
  const place = data.places[0];
  const style = image.styles[0];
  const prompt = buildPrompt(place, data.island, style);
  it('uses the style sentence and the place world-bible fields', () => {
    expect(prompt).toContain(style.sentence);
    expect(prompt).toContain(place.name);
    expect(prompt).toContain(place.timeOfDay);
    expect(prompt).toContain(place.sights[0]);
  });
  it('asks for no people or faces, and uses nothing outside the world bible', () => {
    expect(prompt).toMatch(/No people, no faces/);
    expect(prompt).not.toContain(place.wayIn);
  });
  it('differs by style but keeps the scene', () => {
    const other = buildPrompt(place, data.island, image.styles[1]);
    expect(other).not.toBe(prompt);
    expect(other).toContain(place.sights[0]);
  });
});

describe('makeChecked retry rule', () => {
  const run = async (answers: boolean[], capUsd = 3) => {
    const adapter = fakeAdapter();
    const r = await makeChecked({ prompt: 'p', seed: 10, adapter, checker: fakeChecker(answers), budget: makeBudget(capUsd), image });
    return { r, adapter };
  };
  it('keeps a picture that passes first time', async () => {
    const { r, adapter } = (await run([true])) as { r: { status: string; attempts: number }; adapter: ReturnType<typeof fakeAdapter> };
    expect(r.status).toBe('kept');
    expect(r.attempts).toBe(1);
    expect(adapter.calls).toHaveLength(1);
  });
  it('regenerates a rejected picture with a new seed and keeps one that then passes', async () => {
    const { r, adapter } = (await run([false, true])) as { r: { status: string; attempts: number }; adapter: ReturnType<typeof fakeAdapter> };
    expect(r.status).toBe('kept');
    expect(r.attempts).toBe(2);
    expect(adapter.calls.map((c) => c.seed)).toEqual([10, 11]);
  });
  it('regenerates at most twice, then reports the rejection', async () => {
    const { r, adapter } = (await run([false])) as { r: { status: string; attempts: number; reasons: string[] }; adapter: ReturnType<typeof fakeAdapter> };
    expect(r.status).toBe('rejected');
    expect(r.attempts).toBe(3);
    expect(adapter.calls).toHaveLength(3);
    expect(r.reasons).toEqual(['a face', 'a face', 'a face']);
    // The last rejected picture comes back, so it can be shown for review.
    expect((r as unknown as { png: Buffer }).png).toEqual(png);
  });
});

describe('cost limit', () => {
  it('stops before a step that would pass the cap', async () => {
    await expect(makeChecked({ prompt: 'p', seed: 1, adapter: fakeAdapter(), checker: fakeChecker([true]), budget: makeBudget(0.01), image })).rejects.toBeInstanceOf(CostCapError);
  });
  it('never spends more than the cap over a whole run, and still writes a contact sheet', async () => {
    const out = tmp();
    const cfg = { ...config, image: { ...image, trialCapUsd: 0.2 } };
    const r = await runTrial({ data, config: cfg, adapter: fakeAdapter(), checker: fakeChecker([true]), outDir: out, log: () => {} });
    expect(r.stoppedEarly).toBe(true);
    expect(r.spentUsd).toBeLessThanOrEqual(0.2);
    expect(readFileSync(join(out, 'README.md'), 'utf8')).toContain('Not made (cost limit reached)');
  });
  it('a full run with the real settings costs under US$3', async () => {
    const out = tmp();
    const r = await runTrial({ data, config, adapter: fakeAdapter(), checker: fakeChecker([true]), outDir: out, log: () => {} });
    expect(r.stoppedEarly).toBe(false);
    expect(r.spentUsd).toBeLessThan(3);
  });
});

describe('contact sheet', () => {
  const places = pickPlaces(data);
  const results: Record<string, Record<string, object>> = {};
  for (const p of places) { results[p.id] = {}; for (const s of image.styles) results[p.id][s.id] = { status: 'kept', attempts: 1, reasons: [] }; }
  results['the-cove'].B = { status: 'rejected', attempts: 3, reasons: ['a face'] };
  const sheet = contactSheet({ places, styles: image.styles, results, credit: image.credit, spentUsd: 1.234, capUsd: 3 });
  it('is a table of places by styles with alt text and credit', () => {
    expect(sheet).toContain('| Place | A. Soft watercolour | B. Flat illustration | C. Gentle painted light |');
    expect(sheet).toContain('![The Cove, soft watercolour style. AI-generated image.](images/the-cove-A.png)');
    expect(sheet.match(/\.png\)/g)).toHaveLength(8);
  });
  it('reports a rejected picture and the cost', () => {
    expect(sheet).toContain('Rejected after 3 tries: a face');
    expect(sheet).toContain('US$1.23 (limit US$3)');
    expect(sheet).toContain('3 places in 3 styles');
    expect(sheet).toContain('with a letter (A, B or C)');
    expect(sheet).not.toContain('rejected/');
  });
  it('shows a rejected picture under its reasons when the picture was saved', () => {
    const r2 = { ...results, 'the-cove': { ...results['the-cove'], B: { status: 'rejected', attempts: 3, reasons: ['a face'], shown: true } } };
    const s2 = contactSheet({ places, styles: image.styles, results: r2, credit: image.credit, spentUsd: 0, capUsd: 3 });
    expect(s2).toContain('Rejected after 3 tries: a face<br>![The Cove, flat illustration style, rejected by the picture check. AI-generated image.](rejected/the-cove-B.png)');
    expect(s2).toContain('shown for review only');
    expect(s2).not.toContain('images/the-cove-B.png');
  });
  it('shows each palette and mock', () => {
    for (const s of image.styles) { expect(sheet).toContain(`mock-${s.id}.svg`); for (const c of s.palette) expect(sheet).toContain(c); }
  });
  it('adds a "B drawn in code" column only when those files exist', () => {
    expect(sheet).not.toContain('drawn in code');
    const withCode = contactSheet({ places, styles: image.styles, results, codeDrawn: { 'the-cove': 'the-cove.svg' }, credit: image.credit, spentUsd: 0, capUsd: 3 });
    expect(withCode).toContain('| B drawn in code |');
    expect(withCode).toContain('code-drawn/the-cove.svg');
    expect(withCode).toContain('Not available');
  });
  it('finds code-drawn files by place id', () => {
    const d = tmp();
    expect(findCodeDrawn(join(d, 'none'), places)).toEqual({});
    mkdirSync(join(d, 'code-drawn'));
    writeFileSync(join(d, 'code-drawn', 'the-cove.svg'), '<svg/>');
    expect(findCodeDrawn(join(d, 'code-drawn'), places)).toEqual({ 'the-cove': 'the-cove.svg' });
  });
});

describe('what the picture check is told', () => {
  it('keeps every forbidden thing from the guardrails', () => {
    for (const w of ['face', 'person in distress', 'Deep or dark water', 'storms', 'caves', 'tunnels', 'darkness', 'heights or cliff edges', 'stranded with no way off']) expect(CHECK_RULES).toContain(w);
  });
  it('asks for clear breaches only, and says what a calm shoreline scene may show', () => {
    expect(CHECK_RULES).toContain('Reject it only if it clearly shows');
    expect(CHECK_RULES).toContain('If you are unsure whether something is a breach, it is not one.');
    for (const w of ['darker blue toward the horizon', 'Soft low sun at dawn or dusk', 'Hills, headlands or rocks seen from the shore', 'Shade under a rock', 'a visible way out']) expect(CHECK_RULES).toContain(w);
  });
  it('still names what counts, and asks for reasons only when something is broken', () => {
    for (const w of ['in or over deep water', 'no shore', 'storm sea or sky', 'cave or tunnel mouth', 'unprotected edge with a drop']) expect(CHECK_RULES).toContain(w);
    expect(CHECK_RULES).toContain('leave it empty when the picture passes');
  });
});

describe('palettes and mock', () => {
  it('every style has five valid colours', () => {
    for (const s of image.styles) { expect(s.palette).toHaveLength(5); for (const c of s.palette) expect(c).toMatch(/^#[0-9A-F]{6}$/i); }
  });
  it('draws a 375 px mock with the palette and the credit', () => {
    const svg = homeMock(image.styles[0], data.places[0], 'images/x.png', image.credit);
    expect(svg).toContain('width="375"');
    for (const c of image.styles[0].palette) expect(svg).toContain(c);
    expect(svg).toContain('images/x.png');
    expect(svg).toContain(image.credit);
  });
});

describe('runTrial writes the trial folder', () => {
  it('makes nine pictures, three mocks and a README', async () => {
    const out = tmp();
    const adapter = fakeAdapter();
    await runTrial({ data, config, adapter, checker: fakeChecker([true]), outDir: out, log: () => {} });
    expect(adapter.calls).toHaveLength(9);
    for (const p of ['the-cove', 'path-from-the-cove', 'the-harbour']) for (const s of ['A', 'B', 'C']) expect(existsSync(join(out, 'images', `${p}-${s}.png`))).toBe(true);
    for (const s of ['A', 'B', 'C']) expect(existsSync(join(out, `mock-${s}.svg`))).toBe(true);
    expect(existsSync(join(out, 'README.md'))).toBe(true);
    expect(existsSync(join(out, 'rejected'))).toBe(false);
  });
  it('saves a rejected picture apart from the kept ones, and keeps it out of the mock', async () => {
    const out = tmp();
    const r = await runTrial({ data, config, adapter: fakeAdapter(), checker: fakeChecker([false]), outDir: out, log: () => {} });
    expect(existsSync(join(out, 'rejected', 'the-cove-A.png'))).toBe(true);
    expect(existsSync(join(out, 'images', 'the-cove-A.png'))).toBe(false);
    expect((r.results as Record<string, Record<string, object>>)['the-cove'].A).toMatchObject({ status: 'rejected', shown: true });
    expect(readFileSync(join(out, 'README.md'), 'utf8')).toContain('(rejected/the-cove-A.png)');
    expect(readFileSync(join(out, 'mock-A.svg'), 'utf8')).not.toContain('data:image/png');
  });
});

describe('fluxAdapter', () => {
  const resp = (body: unknown, ok = true) => ({ ok, status: ok ? 200 : 500, json: async () => body, arrayBuffer: async () => Buffer.from('img') });
  it('creates a job, polls until ready and downloads the picture', async () => {
    const urls: string[] = [];
    let sent: Record<string, unknown> = {};
    const states = [{ status: 'Pending' }, { status: 'Reasoning' }, { status: 'Generating' }, { status: 'Ready', result: { sample: 'https://cdn/x.png' } }];
    const fetchImpl = async (url: string, init?: { body?: string }) => {
      urls.push(url);
      if (url.endsWith(`/v1/${image.model}`)) { sent = JSON.parse(init?.body ?? '{}'); return resp({ id: 'j1', polling_url: 'https://poll/j1' }); }
      if (url === 'https://poll/j1') return resp(states.shift());
      return resp({});
    };
    const a = fluxAdapter(image, 'k', { fetchImpl: fetchImpl as never, sleep: async () => {} });
    const r = await a.generate({ prompt: 'p', seed: 1 });
    expect(r.png.toString()).toBe('img');
    expect(r.costUsd).toBe(image.pricePerImageUsd);
    expect(urls).toContain('https://cdn/x.png');
    // The model the service offers now, at its own address, with the prompt used as written.
    expect(urls[0]).toBe('https://api.bfl.ai/v1/flux-2-pro');
    expect(sent).toEqual({ prompt: 'p', seed: 1, width: image.width, height: image.height, output_format: 'png', safety_tolerance: 2, disable_pup: true });
    expect(states).toHaveLength(0);
  });
  it('stops with the state\'s name when the service refuses or fails a job', async () => {
    for (const status of ['Request Moderated', 'Content Moderated', 'Error', 'Task not found']) {
      const fetchImpl = async (url: string) => (url.endsWith(`/v1/${image.model}`) ? resp({ id: 'j1', polling_url: 'https://poll/j1' }) : resp({ status }));
      const a = fluxAdapter(image, 'k', { fetchImpl: fetchImpl as never, sleep: async () => {} });
      await expect(a.generate({ prompt: 'p', seed: 1 })).rejects.toThrow(`image service reported ${status}`);
    }
  });
  it('needs a key, and reports a service error', async () => {
    expect(() => fluxAdapter(image, undefined)).toThrow(/IMAGE_API_KEY/);
    const a = fluxAdapter(image, 'k', { fetchImpl: (async () => resp({}, false)) as never });
    await expect(a.generate({ prompt: 'p', seed: 1 })).rejects.toThrow(/500/);
  });
});

describe('visionChecker', () => {
  const reply = (text: string, ok = true) => async () => ({ ok, status: ok ? 200 : 500, json: async () => ({ content: [{ type: 'text', text }], usage: { input_tokens: 1000, output_tokens: 100 } }) });
  const run = (fetchImpl: unknown) => visionChecker(image, 'k', 'm', { fetchImpl } as never).check({ png, rules: 'RULES' });
  it('sends the image and rules, and passes a clean picture with its cost', async () => {
    let body: { messages: { content: { source: { data: string }; text: string }[] }[] } | undefined;
    const f = async (_u: string, init: { body: string }) => { body = JSON.parse(init.body); return reply('{"ok": true, "reasons": []}')(); };
    const r = await run(f);
    expect(r.ok).toBe(true);
    expect(body!.messages[0].content[0].source.data).toBe(png.toString('base64'));
    expect(body!.messages[0].content[1].text).toContain('RULES');
    expect(r.costUsd).toBeCloseTo((1000 * image.checkerPricing.inputPerMTokUsd + 100 * image.checkerPricing.outputPerMTokUsd) / 1e6);
  });
  it('rejects a picture the model refuses, with its reasons', async () => {
    const r = await run(reply('{"ok": false, "reasons": ["a face"]}'));
    expect(r).toMatchObject({ ok: false, reasons: ['a face'] });
  });
  it('fails closed on an unreadable answer', async () => {
    const r = await run(reply('sure, looks fine'));
    expect(r.ok).toBe(false);
    expect(r.reasons.length).toBeGreaterThan(0);
    expect(r.reasons[0]).toContain('stop reason: not given');
  });
  it('leaves room for the model to think, and asks for low effort', async () => {
    let body: { max_tokens: number; output_config: { effort: string } } | undefined;
    await run(async (_u: string, init: { body: string }) => { body = JSON.parse(init.body); return reply('{"ok": true, "reasons": []}')(); });
    expect(body!.max_tokens).toBe(2000);
    expect(body!.output_config).toEqual({ effort: 'low' });
  });
  it('reads the answer after a thinking block', async () => {
    const f = async () => ({ ok: true, status: 200, json: async () => ({ stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"ok": true, "reasons": []}' }], usage: { input_tokens: 1000, output_tokens: 400 } }) });
    expect((await run(f)).ok).toBe(true);
  });
  it('stops, and does not reject the picture, when the reply was cut off', async () => {
    const f = async () => ({ ok: true, status: 200, json: async () => ({ stop_reason: 'max_tokens', content: [{ type: 'thinking', thinking: '' }], usage: { input_tokens: 1200, output_tokens: 2000 } }) });
    await expect(run(f)).rejects.toThrow(/cut off at 2000 output tokens/);
  });
  it('only accepts ok exactly true', async () => {
    expect((await run(reply('{"ok": "yes"}'))).ok).toBe(false);
  });
  it('throws when the service fails, and without a key', async () => {
    await expect(run(reply('', false))).rejects.toThrow('image check failed: 500');
    expect(() => visionChecker(image, '', 'm')).toThrow('ANTHROPIC_API_KEY');
  });
});

describe('places mode (#48)', () => {
  const places = JSON.parse(readFileSync('content/places.json', 'utf8'));
  const dirs: string[] = [];
  afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });
  const setup = () => {
    const root = mkdtempSync(join(tmpdir(), 'places-run-'));
    dirs.push(root);
    mkdirSync(join(root, 'content'), { recursive: true });
    // Image-free fixture: the real file gains `image` fields once pictures are merged.
    const fixture = JSON.parse(readFileSync('content/places.json', 'utf8'));
    delete fixture.imagesPending;
    for (const p of fixture.places) delete p.image;
    writeFileSync(join(root, 'content/places.json'), JSON.stringify(fixture, null, 2) + '\n');
    return root;
  };
  const config = { ...fileConfig, image: { ...fileConfig.image, maxRegenerations: 1 } };
  const png = Buffer.from('png');
  const adapter = { generate: async () => ({ png, costUsd: 0.03 }) };
  const convert = () => Buffer.from('webp');

  it('makes one picture per place and adds the image field to each', async () => {
    const root = setup();
    const checker = { check: async () => ({ ok: true, reasons: [], costUsd: 0.01 }) };
    const r = await runPlaces({ root, config, adapter, checker, convert, log: () => {}, tmp: root });
    expect(r.pending).toEqual([]);
    const out = JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8'));
    expect(out.places).toHaveLength(places.places.length);
    for (const p of out.places) {
      expect(p.image).toEqual({ src: `/images/places/${p.id}.webp`, alt: expect.any(String), credit: 'AI-generated image' });
      expect(existsSync(join(root, p.image.src.replace(/^\//, 'public/')))).toBe(true);
      expect(altProblems(p.image.alt)).toEqual([]);
    }
    expect(out.imagesPending).toBeUndefined();
    expect(readFileSync(join(root, 'docs/place-images/README.md'), 'utf8')).toContain('ai-generated image');
  });
  it('lists a place whose picture fails twice, leaves it without one, and a re-run fills it in', async () => {
    const root = setup();
    const bad = places.places[0].id;
    let current = '';
    const wrap = { generate: async (a: { prompt: string }) => { current = a.prompt; return { png, costUsd: 0.03 }; } };
    const checker = { check: async () => ({ ok: !current.includes(places.places[0].name + ','), reasons: ['a face'], costUsd: 0.01 }) };
    const r = await runPlaces({ root, config, adapter: wrap, checker, convert, log: () => {}, tmp: root });
    expect(r.pending).toEqual([bad]);
    let out = JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8'));
    expect(out.imagesPending).toEqual([bad]);
    expect(out.places[0].image).toBeUndefined();
    expect(out.places[1].image).toBeDefined();
    expect(readFileSync(join(root, 'docs/place-images/README.md'), 'utf8')).toContain('Left without a picture');
    // Second run: only the missing place is made, and the pending list goes.
    const ok = { check: async () => ({ ok: true, reasons: [], costUsd: 0.01 }) };
    await runPlaces({ root, config, adapter, checker: ok, convert, log: () => {}, tmp: root });
    out = JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8'));
    expect(out.imagesPending).toBeUndefined();
    expect(out.places[0].image.src).toBe(`/images/places/${bad}.webp`);
  });
  it('stops at the cost limit and lists the places not made', async () => {
    const root = setup();
    const checker = { check: async () => ({ ok: true, reasons: [], costUsd: 0.01 }) };
    const capped = { ...config, image: { ...config.image, placesCapUsd: 0.2 } };
    const r = await runPlaces({ root, config: capped, adapter, checker, convert, log: () => {}, tmp: root });
    expect(r.pending.length).toBeGreaterThan(0);
    expect(r.spentUsd).toBeLessThanOrEqual(0.2);
  });
  it('writes alt text from the description that passes the claims rules', () => {
    for (const p of places.places) {
      const alt = placeAlt(p);
      expect(alt.startsWith(p.name)).toBe(true);
      expect(altProblems(alt)).toEqual([]);
    }
  });
  it('catches a claim in alt text', () => {
    expect(altProblems('A cove that will cure your anxiety.').length).toBeGreaterThan(0);
  });
  it('edits places.json as text and refuses a second image', () => {
    const text = '{\n  "places": [\n    {\n      "id": "a",\n      "phases": [1, 2]\n    }\n  ]\n}\n';
    const img = { src: '/images/places/a.webp', alt: 'A', credit: 'AI-generated image' };
    const out = addImagesToPlacesJson(text, { a: img }, ['b']);
    expect(JSON.parse(out).places[0].image).toEqual(img);
    expect(JSON.parse(out).imagesPending).toEqual(['b']);
    expect(() => addImagesToPlacesJson(out, { a: img }, [])).toThrow();
  });
  it('checks the real file settings: chosen style, 1200 px, 150 KB', () => {
    expect(fileConfig.image.placeStyleId).toBe('C');
    expect(fileConfig.image.placeWidth).toBe(1200);
    expect(fileConfig.image.placeMaxBytes).toBe(150000);
    expect(fileConfig.image.credit).toBe('AI-generated image');
  });
  it('converts with ImageMagick to at most the byte limit, or says it cannot', () => {
    const dir = mkdtempSync(join(tmpdir(), 'webp-'));
    dirs.push(dir);
    const sizes = [200000, 100000];
    const run = (_c: string, args: string[]) => writeFileSync(args[args.length - 1], Buffer.alloc(sizes.shift() ?? 999999));
    expect(toWebp(png, { width: 1200, maxBytes: 150000, run, tmp: dir }).length).toBe(100000);
    expect(() => toWebp(png, { width: 1200, maxBytes: 10, run: (_c: string, a: string[]) => writeFileSync(a[a.length - 1], Buffer.alloc(100)), tmp: dir })).toThrow();
  });
  it('runs the ImageMagick command it is given', () => {
    const dir = mkdtempSync(join(tmpdir(), 'webp-'));
    dirs.push(dir);
    const used: string[] = [];
    const run = (c: string, a: string[]) => { used.push(c); writeFileSync(a[a.length - 1], Buffer.alloc(10)); };
    toWebp(png, { width: 1200, maxBytes: 150000, run, bin: 'magick', tmp: dir });
    expect(used).toEqual(['magick']);
  });
  it('keeps the pictures already paid for when a later place fails, then reports the error', async () => {
    const root = setup();
    const checker = { check: async () => ({ ok: true, reasons: [], costUsd: 0.01 }) };
    let n = 0;
    const flaky = () => { if (++n === 3) throw new Error('convert broke'); return Buffer.from('webp'); };
    await expect(runPlaces({ root, config, adapter, checker, convert: flaky, log: () => {}, tmp: root })).rejects.toThrow('convert broke');
    const out = JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8'));
    expect(out.places[0].image).toBeDefined();
    expect(out.places[1].image).toBeDefined();
    expect(out.places[2].image).toBeUndefined();
    expect(existsSync(join(root, `public/images/places/${out.places[1].id}.webp`))).toBe(true);
    // The failed place and every one after it are listed, and nothing more is paid for after the error.
    expect(out.imagesPending).toEqual(out.places.slice(2).map((p: { id: string }) => p.id));
    expect(n).toBe(3);
    expect(readFileSync(join(root, 'docs/place-images/README.md'), 'utf8')).toContain('the run stopped on an error: convert broke');
  });
});

describe('ImageMagick pre-flight', () => {
  const v6 = 'Version: ImageMagick 6.9.12-98 Q16 x86_64\nDelegates (built-in): bzlib fontconfig freetype jpeg png tiff webp xml zlib\n';
  const v7 = 'Version: ImageMagick 7.1.1-41 Q16-HDRI aarch64\nDelegates (built-in): heic jpeg png webp zlib\n';
  const missing = () => { throw Object.assign(new Error('spawn ENOENT'), { code: 'ENOENT' }); };
  it('prefers magick when it is there', () => {
    expect(findImageMagick((c: string) => (c === 'magick' ? v7 : v6))).toBe('magick');
  });
  it('falls back to convert (ImageMagick 6, as Ubuntu ships it)', () => {
    expect(findImageMagick((c: string) => (c === 'magick' ? missing() : v6))).toBe('convert');
  });
  it('ignores a convert that is not ImageMagick', () => {
    expect(() => findImageMagick((c: string) => (c === 'magick' ? missing() : 'Converts FAT volumes to NTFS.'))).toThrow(/not installed/);
  });
  it('stops when neither is there, or the one found cannot write WebP', () => {
    expect(() => findImageMagick(missing)).toThrow(/not installed.*nothing was spent/);
    expect(() => findImageMagick(() => 'Version: ImageMagick 6.9.12\nDelegates (built-in): jpeg png zlib\n')).toThrow(/cannot write WebP/);
  });
  it('a places run without ImageMagick fails before any paid call', async () => {
    const root = mkdtempSync(join(tmpdir(), 'places-main-'));
    dirs.push(root);
    mkdirSync(join(root, 'scripts'));
    mkdirSync(join(root, 'content'));
    writeFileSync(join(root, 'scripts/pipeline.config.json'), JSON.stringify(fileConfig));
    writeFileSync(join(root, 'content/places.json'), readFileSync('content/places.json'));
    const calls: unknown[] = [];
    const realFetch = globalThis.fetch;
    globalThis.fetch = (async (...a: unknown[]) => { calls.push(a); throw new Error('no network in tests'); }) as typeof fetch;
    try {
      const code = await main(['--mode', 'places'], { IMAGE_API_KEY: 'k', ANTHROPIC_API_KEY: 'k' }, root, missing);
      expect(code).toBe(1);
    } finally { globalThis.fetch = realFetch; }
    expect(calls).toHaveLength(0);
    expect(existsSync(join(root, 'docs/place-images'))).toBe(false);
    expect(existsSync(join(root, 'public/images/places'))).toBe(false);
  });
});
