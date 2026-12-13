import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readFileSync } from 'node:fs';
import { fluxAdapter } from '../scripts/lib/image-adapter.mjs';
import { altText, listenIssue, main, openIssue, r2Storage, sessionPrompt, stageSession, stagingKey } from '../scripts/stage-session.mjs';

const config = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));
const curriculum = JSON.parse(readFileSync('content/curriculum.json', 'utf8'));
const places = JSON.parse(readFileSync('content/places.json', 'utf8'));
const png = Buffer.from('fake-png');
type Place = { id: string; name: string };
type Call = { url: string; init: { method: string; headers: Record<string, string> } };
type Gen = { seed: number; reference?: Buffer };
const asFetch = (f: unknown) => f as typeof fetch;

const setup = () => {
  const dir = mkdtempSync(join(tmpdir(), 'stage-'));
  const audio = join(dir, 'audio');
  mkdirSync(audio);
  writeFileSync(join(audio, 'session.mp3'), 'mp3');
  writeFileSync(join(audio, 'transcript.txt'), 'words');
  return { dir, audio };
};
const fakes = (ok = true) => {
  const puts: { key: string; type: string }[] = [];
  const prompts: Gen[] = [];
  return {
    puts, prompts,
    adapter: { async generate(a: Gen) { prompts.push(a); return { png, costUsd: 0.03 }; } },
    checker: { async check() { return { ok, reasons: ok ? [] : ['a face'], costUsd: 0.01 }; } },
    storage: { async put(key: string, _b: Buffer, type: string) { puts.push({ key, type }); return key; } },
  };
};

describe('stagingKey', () => {
  it('puts files under the staging prefix, by day', () => {
    expect(stagingKey(config, 1, 'image.png')).toBe('staging/001/image.png');
  });
  it('refuses a production prefix or a bad name', () => {
    expect(() => stagingKey({ staging: { prefix: 'audio' } }, 1, 'a.png')).toThrow(/not a staging/);
    expect(() => stagingKey({ staging: { prefix: '../staging' } }, 1, 'a.png')).toThrow(/not a staging/);
    expect(() => stagingKey(config, 1, '../x')).toThrow(/bad file name/);
  });
});

describe('picture text', () => {
  const session = curriculum.sessions[0];
  const place = places.places.find((p: Place) => p.id === session.place);
  it('uses the fixed style sentence and the place, and asks for the reference to be kept', () => {
    const p = sessionPrompt(place, places.island, config.image.styles[0], session, true);
    expect(p).toContain(config.image.styles[0].sentence);
    expect(p).toContain(place.name);
    expect(p).toContain(session.theme);
    expect(p).toMatch(/reference picture/);
  });
  it('makes alt text that passes the claims rules, and refuses one that does not', () => {
    expect(altText(place, session)).toContain(place.name);
    expect(() => altText(place, { theme: 'A place to treat anxiety.' })).toThrow(/claims/);
  });
});

describe('stageSession', () => {
  it('makes one picture with the fixed seed and stages audio, transcript and picture, only under staging/', async () => {
    const { dir, audio } = setup();
    const f = fakes();
    const r = await stageSession({ day: 1, config, curriculum, places, audioDir: audio, root: dir, ...f });
    expect(f.puts.map((p) => p.key).sort()).toEqual(['staging/001/image.png', 'staging/001/session.mp3', 'staging/001/transcript.txt']);
    expect(f.prompts).toHaveLength(1);
    expect(f.prompts[0].seed).toBe(config.image.seed);
    expect(f.prompts[0].reference).toBeUndefined();
    expect(r.credit).toBe('AI-generated image');
    expect(r.alt).toBeTruthy();
  });
  it('sends the place picture as the reference when it exists', async () => {
    const { dir, audio } = setup();
    mkdirSync(join(dir, 'public/images/places'), { recursive: true });
    writeFileSync(join(dir, 'public/images/places/the-cove.png'), 'ref');
    const f = fakes();
    const r = await stageSession({ day: 1, config, curriculum, places, audioDir: audio, root: dir, ...f });
    expect(f.prompts[0].reference?.toString()).toBe('ref');
    expect(r.usedReference).toBe(true);
  });
  it('finds the reference through the image recorded in places.json (a .webp)', async () => {
    const { dir, audio } = setup();
    mkdirSync(join(dir, 'public/images/places'), { recursive: true });
    writeFileSync(join(dir, 'public/images/places/the-cove.webp'), 'webp-ref');
    const withImage = { ...places, places: places.places.map((p: { id: string }) => (p.id === 'the-cove' ? { ...p, image: { src: '/images/places/the-cove.webp', alt: 'a cove', credit: 'x' } } : p)) };
    const f = fakes();
    const r = await stageSession({ day: 1, config, curriculum, places: withImage, audioDir: audio, root: dir, ...f });
    expect(f.prompts[0].reference?.toString()).toBe('webp-ref');
    expect(r.usedReference).toBe(true);
  });
  it('stages nothing when the picture check rejects every attempt', async () => {
    const { dir, audio } = setup();
    const f = fakes(false);
    await expect(stageSession({ day: 1, config, curriculum, places, audioDir: audio, root: dir, ...f })).rejects.toThrow(/nothing was staged/);
    expect(f.puts).toHaveLength(0);
  });
  it('needs the voiced files and a known day', async () => {
    const { dir } = setup();
    const f = fakes();
    await expect(stageSession({ day: 1, config, curriculum, places, audioDir: join(dir, 'none'), root: dir, ...f })).rejects.toThrow(/voice-script/);
    await expect(stageSession({ day: 9999, config, curriculum, places, audioDir: dir, root: dir, ...f })).rejects.toThrow(/not in/);
  });
});

describe('image adapter reference', () => {
  it('sends the reference picture as input_image only when given', async () => {
    const bodies: Record<string, unknown>[] = [];
    const f = asFetch(async (url: string, init?: { body?: string }) => {
      if (init?.body) bodies.push(JSON.parse(init.body));
      if (url.includes('/v1/')) return { ok: true, json: async () => ({ id: '1', polling_url: 'https://p' }) };
      if (url === 'https://p') return { ok: true, json: async () => ({ status: 'Ready', result: { sample: 'https://s' } }) };
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(1) };
    });
    const a = fluxAdapter(config.image, 'k', { fetchImpl: f, sleep: async () => {} });
    await a.generate({ prompt: 'p', seed: 1 });
    await a.generate({ prompt: 'p', seed: 1, reference: Buffer.from('ref') });
    expect(bodies[0]).not.toHaveProperty('input_image');
    expect(bodies[1].input_image).toBe(Buffer.from('ref').toString('base64'));
  });
});

describe('r2Storage', () => {
  it('signs a PUT to the bucket and reports a failure', async () => {
    const calls: Call[] = [];
    const mk = (status: number) => r2Storage({ accountId: 'acc', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b' }, {
      now: () => new Date('2026-12-13T10:00:00Z'),
      fetchImpl: asFetch(async (url: string, init: Call['init']) => { calls.push({ url, init }); return { ok: status === 200, status }; }),
    });
    await mk(200).put('staging/001/a b.png', png, 'image/png');
    expect(calls[0].url).toBe('https://acc.r2.cloudflarestorage.com/b/staging/001/a%20b.png');
    expect(calls[0].init.method).toBe('PUT');
    expect(calls[0].init.headers.authorization).toMatch(/^AWS4-HMAC-SHA256 Credential=AK\/20261213\/auto\/s3\/aws4_request, SignedHeaders=.*Signature=[0-9a-f]{64}$/);
    await expect(mk(403).put('staging/x', png, 'image/png')).rejects.toThrow(/403/);
  });
  it('needs all its settings', () => {
    expect(() => r2Storage({ accountId: '', accessKeyId: 'a', secretAccessKey: 'b', bucket: 'c' })).toThrow(/must all be set/);
  });
});

describe('listen issue', () => {
  const session = curriculum.sessions[0];
  const place = places.places[0];
  const issue = listenIssue({ day: 1, session, place, keys: { audio: 'staging/001/session.mp3', image: 'staging/001/image.png', transcript: 'staging/001/transcript.txt' }, alt: 'alt', credit: 'AI-generated image' });
  it('names the staged files and says nothing is published', () => {
    expect(issue.body).toContain('staging/001/session.mp3');
    expect(issue.body).toMatch(/Nothing is published/);
    expect(issue.body).toMatch(/only you start/);
  });
  it('is opened through the REST API', async () => {
    let seen: { u: string } | undefined;
    const url = await openIssue('o/r', 't', issue, asFetch(async (u: string) => { seen = { u }; return { ok: true, json: async () => ({ html_url: 'https://x/1' }) }; }));
    expect(url).toBe('https://x/1');
    expect(seen?.u).toBe('https://api.github.com/repos/o/r/issues');
    await expect(openIssue('o/r', 't', issue, asFetch(async () => ({ ok: false, status: 401 })))).rejects.toThrow(/401/);
  });
});

describe('main', () => {
  it('needs --day, and stops without keys', async () => {
    expect(await main([], {})).toBe(2);
    expect(await main(['--day', '1'], {})).toBe(1);
  });
});
