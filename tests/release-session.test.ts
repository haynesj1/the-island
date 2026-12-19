import { describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { dayOfPath, daysToRelease, main, publicKey, r2Release, releasePlan, releaseSession } from '../scripts/release-session.mjs';

const config = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));
const good = readFileSync('content/sessions/placeholder/script.md', 'utf8'); // released: true, passes the lint
const draft = good.replace('released: true', 'released: false');
const unsafe = good.replace('# Placeholder', 'This will cure your anxiety.\n\n# Placeholder');

const fakeStorage = (present: string[]) => {
  const copies: { from: string; to: string }[] = [];
  return { copies, async exists(k: string) { return present.includes(k); }, async copy(from: string, to: string) { copies.push({ from, to }); return to; } };
};
const staged = ['staging/007/session.mp3', 'staging/007/image.png', 'staging/007/transcript.txt'];

describe('publicKey', () => {
  it('puts the three fixed files under the public prefix, by day', () => {
    expect(publicKey(config, 7, 'session.mp3')).toBe('sessions/007/session.mp3');
  });
  it('refuses staging or odd prefixes, odd names and odd days', () => {
    const c = (prefix: string) => ({ ...config, release: { ...config.release, prefix } });
    for (const p of ['', 'staging', '../x', '/x', 'x/', 'staging-old']) expect(() => publicKey(c(p), 1, 'session.mp3')).toThrow(/not a public/);
    expect(() => publicKey(config, 1, '../session.mp3')).toThrow(/bad file name/);
    expect(() => publicKey(config, 1, 'other.txt')).toThrow(/bad file name/);
    expect(() => publicKey(config, '1/../2', 'session.mp3')).toThrow(/bad day/);
  });
});

describe('daysToRelease', () => {
  const p = 'content/sessions/007/script.md';
  it('picks a script that became released', () => {
    expect(daysToRelease([{ path: p, before: draft, after: good }])).toEqual([7]);
    expect(daysToRelease([{ path: p, before: null, after: good }])).toEqual([7]);
  });
  it('copies nothing for an unrelated push', () => {
    expect(daysToRelease([])).toEqual([]);
    expect(daysToRelease([{ path: p, before: good, after: `${good}\nmore` }])).toEqual([]); // already released
    expect(daysToRelease([{ path: p, before: draft, after: `${draft}\nmore` }])).toEqual([]); // still a draft
    expect(daysToRelease([{ path: 'content/sessions/placeholder/script.md', before: draft, after: good }])).toEqual([]);
    expect(dayOfPath('content/sessions/7/../script.md')).toBeNull();
  });
  it('reads CRLF front matter the same as LF', async () => {
    const crlf = good.replace(/\r?\n/g, '\r\n');
    expect(daysToRelease([{ path: p, before: draft, after: crlf }])).toEqual([7]);
    const storage = fakeStorage(staged);
    await releaseSession({ day: 7, config, scriptText: crlf, storage });
    expect(storage.copies).toHaveLength(3);
  });
});

describe('releasePlan and releaseSession', () => {
  it('copies exactly the three staged files to the public prefix', async () => {
    const storage = fakeStorage(staged);
    await releaseSession({ day: 7, config, scriptText: good, storage });
    expect(storage.copies).toEqual([
      { from: 'staging/007/session.mp3', to: 'sessions/007/session.mp3' },
      { from: 'staging/007/image.png', to: 'sessions/007/image.png' },
      { from: 'staging/007/transcript.txt', to: 'sessions/007/transcript.txt' },
    ]);
    expect(storage.copies.every((c) => c.to.startsWith('sessions/007/'))).toBe(true);
  });
  it('stops, copying nothing, when the lint fails', async () => {
    const storage = fakeStorage(staged);
    await expect(releaseSession({ day: 7, config, scriptText: unsafe, storage })).rejects.toThrow(/safety lint/);
    expect(storage.copies).toEqual([]);
  });
  it('stops, copying nothing, when a staged file is missing', async () => {
    const storage = fakeStorage(staged.slice(0, 2));
    await expect(releaseSession({ day: 7, config, scriptText: good, storage })).rejects.toThrow(/staging\/007\/transcript.txt/);
    expect(storage.copies).toEqual([]);
  });
  it('refuses a script that is not released', async () => {
    await expect(releasePlan({ day: 7, config, scriptText: draft, storage: fakeStorage(staged) })).rejects.toThrow(/released: true/);
  });
});

describe('main', () => {
  const root = () => {
    const dir = mkdtempSync(join(tmpdir(), 'release-'));
    mkdirSync(join(dir, 'scripts'));
    mkdirSync(join(dir, 'content/sessions/007'), { recursive: true });
    writeFileSync(join(dir, 'scripts/pipeline.config.json'), JSON.stringify(config));
    writeFileSync(join(dir, 'content/sessions/007/script.md'), good);
    return dir;
  };
  it('--from releases a newly released script', async () => {
    const storage = fakeStorage(staged);
    const code = await main(['--from', 'abc'], {}, root(), { storage, changedScripts: () => [{ path: 'content/sessions/007/script.md', before: draft, after: good }] });
    expect(code).toBe(0);
    expect(storage.copies).toHaveLength(3);
  });
  it('--from copies nothing when no script was newly released', async () => {
    const storage = fakeStorage(staged);
    const code = await main(['--from', 'abc'], {}, root(), { storage, changedScripts: () => [{ path: 'content/sessions/007/script.md', before: good, after: good }] });
    expect(code).toBe(0);
    expect(storage.copies).toEqual([]);
  });
  it('--day fails when files are missing, and on bad usage', async () => {
    const storage = fakeStorage([]);
    expect(await main(['--day', '7'], {}, root(), { storage })).toBe(1);
    expect(storage.copies).toEqual([]);
    expect(await main([], {}, root())).toBe(2);
    expect(await main(['--day', 'x'], {}, root())).toBe(2);
  });
});

describe('r2Release', () => {
  const creds = { accountId: 'acc', accessKeyId: 'AK', secretAccessKey: 'SK', bucket: 'b', publicBucket: 'pub' };
  type Call = { url: string; init: { method: string; headers: Record<string, string> } };
  const fakeFetch = (status: number, calls: Call[]) => (async (url: string, init: Call['init']) => { calls.push({ url, init }); return { ok: status < 300, status }; }) as unknown as typeof fetch;
  it('signs a HEAD and a server-side copy, with the source named in a signed header', async () => {
    const calls: Call[] = [];
    const r2 = r2Release(creds, { fetchImpl: fakeFetch(200, calls), now: () => new Date('2026-12-01T10:00:00Z') });
    expect(await r2.exists('staging/007/session.mp3')).toBe(true);
    await r2.copy('staging/007/session.mp3', 'sessions/007/session.mp3');
    expect(calls[0].init.method).toBe('HEAD');
    expect(calls[1].url).toBe('https://acc.r2.cloudflarestorage.com/pub/sessions/007/session.mp3');
    expect(calls[1].init.headers['x-amz-copy-source']).toBe('/b/staging/007/session.mp3');
    expect(calls[1].init.headers.authorization).toMatch(/SignedHeaders=host;x-amz-content-sha256;x-amz-copy-source;x-amz-date, Signature=[0-9a-f]{64}$/);
  });
  it('refuses a public bucket that is the staging bucket, or missing', () => {
    expect(() => r2Release({ ...creds, publicBucket: 'b' })).toThrow(/different bucket/);
    expect(() => r2Release({ ...creds, publicBucket: '' })).toThrow(/must all be set/);
  });
  it('treats 404 as missing, other errors as errors, and needs all the settings', async () => {
    expect(await r2Release(creds, { fetchImpl: fakeFetch(404, []) }).exists('k')).toBe(false);
    await expect(r2Release(creds, { fetchImpl: fakeFetch(500, []) }).exists('k')).rejects.toThrow(/500/);
    await expect(r2Release(creds, { fetchImpl: fakeFetch(403, []) }).copy('a', 'b')).rejects.toThrow(/403/);
    expect(() => r2Release({ ...creds, bucket: '' })).toThrow(/must all be set/);
  });
});

describe('only the release script writes to the public prefix', () => {
  it('no other script or workflow mentions the release config or copies objects', () => {
    for (const f of ['scripts/stage-session.mjs', 'scripts/voice-script.mjs', 'scripts/generate-script.mjs', '.github/workflows/voice-script.yml', '.github/workflows/weekly-script.yml']) {
      const text = readFileSync(f, 'utf8');
      expect(text, f).not.toMatch(/config\.release|x-amz-copy-source/);
    }
  });
});

describe('release workflow', () => {
  const wf = readFileSync('.github/workflows/release-session.yml', 'utf8');
  it('gives each commit its own concurrency group, so a queued release is never cancelled by a newer one', () => {
    expect(wf).toMatch(/group: release-session-\$\{\{ github\.sha \}\}/);
    expect(wf).not.toMatch(/group: release-session\s*$/m);
    expect(wf).toMatch(/cancel-in-progress: false/);
  });
  it('only runs on main', () => {
    expect(wf).toMatch(/if: github\.ref == 'refs\/heads\/main'/);
    expect(wf).toMatch(/ref: main/);
  });
});
