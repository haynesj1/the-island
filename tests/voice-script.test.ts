import { afterEach, describe, expect, it, vi } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { assemble, checkLoudness, httpProvider, LoudnessError, main, measure, segments, transcript, voiceScript } from '../scripts/voice-script.mjs';

// Checked once: can ffmpeg be run? Cases that master or encode audio need it.
const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { stdio: 'ignore' }).status === 0;
const inCI = process.env.CI === 'true';
const ffmpegCase = hasFfmpeg || inCI ? it : it.skip.bind(null);
const noFfmpeg = 'skipped: ffmpeg is not installed on this machine';
if (!hasFfmpeg) console.warn(`voice-script tests: ${noFfmpeg}; cases that need it are skipped.`);

const config = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));
const short = '---\nspeech_minutes: 1\nmax_silence_seconds: 20\n---\n# Title\n\nHello there. [PAUSE 2 s]\n\nSecond line.   [SILENCE 3 s]\n\nEnd.\n';
// Fake voice: a quiet 220 Hz tone, 0.5 s per word, that comes up from silence and goes back to it slowly, as speech does, and a record of every call.
// With `clipped`, each piece after the first arrives without its first 40 ms, which are on the end of the piece before, as the real provider does.
const fakeProvider = (level = 3000, clipped = false) => {
  const calls: string[] = [];
  const contexts: Record<string, unknown>[] = [];
  return {
    calls,
    contexts,
    async synthesize(t: string, context: Record<string, unknown> = {}) {
      calls.push(t);
      contexts.push(context);
      const n = Math.round(t.split(' ').length * 0.5 * config.voice.sampleRate);
      const b = Buffer.alloc(n * 2);
      const edge = config.voice.sampleRate * 0.03;
      const tone = (i: number) => Math.round(level * Math.min(1, i / edge, (n - 1 - i) / edge) ** 2 * Math.sin((2 * Math.PI * 220 * i) / config.voice.sampleRate));
      for (let i = 0; i < n; i++) b.writeInt16LE(tone(i), i * 2);
      const cut = config.voice.sampleRate * 0.04 * 2; // bytes
      const pcm = clipped ? Buffer.concat([b.subarray(calls.length > 1 ? cut : 0), ...(context.nextText ? [Buffer.alloc(cut), b.subarray(0, cut)] : [])]) : b;
      return { pcm, requestId: `req-${calls.length}` };
    },
  };
};

describe('segments and transcript', () => {
  it('splits speech from gaps and skips headings', () => {
    expect(segments(short)).toEqual([
      { type: 'speech', text: 'Hello there.' }, { type: 'gap', seconds: 2 },
      { type: 'speech', text: 'Second line.' }, { type: 'gap', seconds: 3 },
      { type: 'speech', text: 'End.' },
    ]);
  });
  it('removes tokens and front matter from the transcript', () => {
    const t = transcript(short);
    expect(t).not.toMatch(/\[|speech_minutes/);
    expect(t).toBe('# Title\n\nHello there.\n\nSecond line.\n\nEnd.\n');
  });
});

describe('assemble', () => {
  it('turns gaps into exact lengths of silence', () => {
    const pcm = assemble([{ type: 'speech', pcm: Buffer.alloc(200) }, { type: 'gap', seconds: 2 }], 1000);
    expect(pcm.length).toBe(200 + 2 * 1000 * 2);
    expect(pcm.subarray(200).every((x) => x === 0)).toBe(true);
  });
});

describe('ffmpeg', () => {
  it('is installed when running in CI (a missing ffmpeg there is a failure, not a skip)', () => {
    if (inCI) expect(hasFfmpeg, 'ffmpeg is not installed but CI=true').toBe(true);
  });
});

describe('voiceScript', () => {
  ffmpegCase('voices with the fixed config, masters to target and writes the transcript', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    const p = fakeProvider();
    const r = await voiceScript({ text: short, provider: p, config, outDir });
    expect(p.calls).toEqual(['Hello there.', 'Second line.', 'End.']);
    expect(p.contexts).toEqual([
      { previousText: undefined, nextText: 'Second line.', previousRequestIds: [] },
      { previousText: 'Hello there.', nextText: 'End.', previousRequestIds: ['req-1'] },
      { previousText: 'Second line.', nextText: undefined, previousRequestIds: ['req-1', 'req-2'] },
    ]);
    expect(existsSync(r.audioFile)).toBe(true);
    expect(readFileSync(r.transcriptFile, 'utf8')).toBe(transcript(short));
    const m = measure(r.audioFile);
    expect(Math.abs(m.lufs + 16)).toBeLessThanOrEqual(1);
    expect(m.truePeak).toBeLessThanOrEqual(-1);
  }, 60000);
  ffmpegCase('puts a clipped word start back, with the same requests and pauses', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    const p = fakeProvider(3000, true);
    const r = await voiceScript({ text: short, provider: p, config, outDir });
    expect(p.calls).toEqual(['Hello there.', 'Second line.', 'End.']);
    expect(r.moved.map((m: { piece: number }) => m.piece)).toEqual([1, 2]);
  }, 60000);
  it('writes the repaired speech into the recording, with every pause its full length', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    const run = voiceScript({ text: short, provider: fakeProvider(3000, true), config, outDir });
    // raw.wav is written before ffmpeg is called, so this part can be checked on a machine without it.
    await (hasFfmpeg || inCI ? run : run.catch(() => {}));
    const file = readFileSync(join(outDir, 'raw.wav'));
    const rate = config.voice.sampleRate;
    const pcm = Array.from({ length: (file.length - 44) >> 1 }, (_, i) => file.readInt16LE(44 + i * 2));
    const pauses: { at: number; end: number }[] = [];
    let from = 0; // below 20 counts as quiet: the first instant of a word is that faint
    pcm.concat(1).forEach((x, i) => { if (Math.abs(x) < 20) return; if (i - from > rate / 2) pauses.push({ at: from, end: i }); from = i + 1; });
    // Each pause runs on from the 40 ms of quiet that came before the stray sound. Left where it was, the sound would break that up.
    expect(pauses.map((p) => Math.round(((p.end - p.at) / rate) * 10) / 10)).toEqual([2, 3]);
    pauses.forEach((p, k) => expect((p.end - p.at) / rate).toBeGreaterThan(k + 2 + 0.035));
    // The words after a pause start softly, as they were spoken, and not part-way through at full level.
    for (const p of pauses) expect(Math.max(...pcm.slice(p.end, p.end + rate * 0.005).map(Math.abs))).toBeLessThan(300);
  }, 60000);
  it('stops, naming the words, before it writes any audio when a word is cut and nothing can be put back', async () => {
    const outDir = join(mkdtempSync(join(tmpdir(), 'voice-')), 'out');
    const whole = fakeProvider();
    const provider = { async synthesize(t: string, c: Record<string, unknown> = {}) { const r = await whole.synthesize(t, c); return t === 'End.' ? { ...r, pcm: r.pcm.subarray(0, r.pcm.length >> 1) } : r; } };
    await expect(voiceScript({ text: short, provider, config, outDir })).rejects.toThrow(/"End\." ends part-way/);
    expect(existsSync(outDir)).toBe(false);
  });
  ffmpegCase('fails the run when the audio cannot be brought to target (silence only)', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    await expect(voiceScript({ text: '[SILENCE 2 s]\n', provider: fakeProvider(), config, outDir })).rejects.toThrow();
  }, 60000);
});

describe('checkLoudness', () => {
  it('rejects off-target loudness and hot peaks, accepts in-range', () => {
    expect(() => checkLoudness({ lufs: -16.4, truePeak: -1.2 }, config.audio)).not.toThrow();
    expect(() => checkLoudness({ lufs: -20, truePeak: -3 }, config.audio)).toThrow(LoudnessError);
    expect(() => checkLoudness({ lufs: -16, truePeak: -0.2 }, config.audio)).toThrow(LoudnessError);
    expect(() => checkLoudness({ lufs: -Infinity, truePeak: -Infinity }, config.audio)).toThrow(LoudnessError);
  });
});

describe('httpProvider', () => {
  it('sends the configured model, voice, seed and settings every time, and needs a voice id', async () => {
    const bodies: Record<string, unknown>[] = [];
    const f = (async (_u: string, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return new Response(new Uint8Array(4)); }) as unknown as typeof fetch;
    const voice = { ...config.voice, voiceId: 'abc' };
    const p = httpProvider(voice, 'k', f);
    await p.synthesize('a'); await p.synthesize('b');
    expect(bodies[0]).toMatchObject({ model_id: voice.model, seed: voice.seed, voice_settings: voice.settings });
    expect({ ...bodies[0], text: '' }).toEqual({ ...bodies[1], text: '' });
    await expect(httpProvider({ ...config.voice, voiceId: '' }, 'k', f).synthesize('a')).rejects.toThrow(/voiceId/);
  });
});

describe('httpProvider stitching', () => {
  const voice = { ...config.voice, voiceId: 'abc' };
  const recorder = (headers: Record<string, string> = {}) => {
    const bodies: Record<string, unknown>[] = [];
    const f = (async (_u: string, init: { body: string }) => { bodies.push(JSON.parse(init.body)); return new Response(new Uint8Array(4), { headers }); }) as unknown as typeof fetch;
    return { bodies, f };
  };

  it('sends neighbouring speech as previous_text and next_text, never pause tokens or headings', async () => {
    const { bodies, f } = recorder({ 'request-id': 'r1' });
    const script = '# Title\n\nOne. [PAUSE 2 s]\n\nTwo. [SILENCE 3 s]\n\nThree.\n';
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    // Stop after the requests: only the request bodies matter here.
    await voiceScript({ text: script, provider: httpProvider(voice, 'k', f), config: { ...config, audio: { ...config.audio, targetLufs: 0 } }, outDir }).catch(() => {});
    expect(bodies.length).toBe(3);
    expect(bodies.map((b) => b.text)).toEqual(['One.', 'Two.', 'Three.']);
    expect(bodies[0]).not.toHaveProperty('previous_text');
    expect(bodies[0]).toMatchObject({ next_text: 'Two.' });
    expect(bodies[0]).not.toHaveProperty('previous_request_ids');
    expect(bodies[1]).toMatchObject({ previous_text: 'One.', next_text: 'Three.', previous_request_ids: ['r1'] });
    expect(bodies[2]).toMatchObject({ previous_text: 'Two.', previous_request_ids: ['r1', 'r1'] });
    expect(bodies[2]).not.toHaveProperty('next_text');
    for (const b of bodies) {
      expect(JSON.stringify(b)).not.toMatch(/PAUSE|SILENCE|Title/);
      expect(b).toMatchObject({ model_id: voice.model, seed: voice.seed, voice_settings: voice.settings });
    }
  }, 60000);

  it('drops older request ids when a response has none, so the next request uses text context', async () => {
    const bodies: Record<string, unknown>[] = [];
    const f = (async (_u: string, init: { body: string }) => {
      bodies.push(JSON.parse(init.body));
      return new Response(new Uint8Array(4), { headers: bodies.length === 1 ? { 'request-id': 'r1' } : {} });
    }) as unknown as typeof fetch;
    const outDir = mkdtempSync(join(tmpdir(), 'voice-'));
    await voiceScript({ text: 'One. [PAUSE 1 s]\n\nTwo. [PAUSE 1 s]\n\nThree.\n', provider: httpProvider(voice, 'k', f), config: { ...config, audio: { ...config.audio, targetLufs: 0 } }, outDir }).catch(() => {});
    expect(bodies[1]).toMatchObject({ previous_request_ids: ['r1'] });
    expect(bodies[2]).toMatchObject({ previous_text: 'Two.' });
    expect(bodies[2]).not.toHaveProperty('previous_request_ids');
  }, 60000);

  it('carries on with text context only when the response has no request-id header', async () => {
    const { bodies, f } = recorder();
    const p = httpProvider(voice, 'k', f);
    const r = await p.synthesize('a', { nextText: 'b' });
    expect(r.requestId).toBeUndefined();
    expect(bodies[0]).toMatchObject({ next_text: 'b' });
    expect(bodies[0]).not.toHaveProperty('previous_request_ids');
  });
});

describe('main (command line)', () => {
  afterEach(() => vi.restoreAllMocks());
  const quiet = () => vi.spyOn(console, 'error').mockImplementation(() => {});
  // A temporary project root holding the config and a day-007 script.
  const project = (voiceId: string) => {
    const root = mkdtempSync(join(tmpdir(), 'voice-main-'));
    mkdirSync(join(root, 'scripts'), { recursive: true });
    mkdirSync(join(root, 'content/sessions/007'), { recursive: true });
    writeFileSync(join(root, 'scripts/pipeline.config.json'), JSON.stringify({ ...config, voice: { ...config.voice, voiceId } }));
    writeFileSync(join(root, 'content/sessions/007/script.md'), short);
    return root;
  };

  it('rejects a missing or non-numeric day with exit code 2', async () => {
    quiet();
    expect(await main([], { VOICE_API_KEY: 'k' })).toBe(2);
    expect(await main(['--day', 'abc'], { VOICE_API_KEY: 'k' })).toBe(2);
  });

  it('exits 1 when VOICE_API_KEY is not set', async () => {
    quiet();
    expect(await main(['--day', '7'], {}, project('v'))).toBe(1);
  });

  it('exits 1 when the narrator voice is not configured', async () => {
    quiet();
    const root = project('');
    expect(await main(['--day', '7', '--out', join(root, 'out')], { VOICE_API_KEY: 'k' }, root)).toBe(1);
  });

  it('exits 1 when the script for the day does not exist', async () => {
    quiet();
    const root = project('v');
    expect(await main(['--day', '8'], { VOICE_API_KEY: 'k' }, root)).toBe(1);
  });

  ffmpegCase('pads the day, voices the script and writes audio and transcript to --out', async () => {
    quiet();
    const provider = fakeProvider();
    const urls: string[] = [];
    vi.stubGlobal('fetch', async (url: string, init: { body: string }) => {
      urls.push(url);
      const { pcm } = await provider.synthesize(JSON.parse(init.body).text);
      return { ok: true, arrayBuffer: async () => pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength) };
    });
    const root = project('narrator');
    const out = join(root, 'out');
    const code = await main(['--day', '7', '--out', out], { VOICE_API_KEY: 'k' }, root);
    vi.unstubAllGlobals();
    expect(code).toBe(0);
    expect(urls.length).toBe(3);
    expect(urls[0]).toContain('/narrator?');
    expect(existsSync(join(out, 'session.mp3'))).toBe(true);
    expect(readFileSync(join(out, 'transcript.txt'), 'utf8')).toBe('# Title\n\nHello there.\n\nSecond line.\n\nEnd.\n');
  });
});
