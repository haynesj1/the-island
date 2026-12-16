import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkLaunch, parseScript } from '../scripts/check-launch.mjs';

const dirs: string[] = [];
function put(root: string, path: string, text: string) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}
const script = (front: string, body = '# T\n\nSpoken words. [PAUSE 3 s]\n') => `---\nreleased: true\nday: 7\n${front}---\n${body}`;

/** A project that is ready to go live; each test breaks one thing. */
function readyProject(): string {
  const root = mkdtempSync(join(tmpdir(), 'launch-'));
  dirs.push(root);
  put(root, 'content/signposting.md', 'Real support text.\n');
  put(root, 'content/sessions/007/script.md', script('audio: /audio/007.mp3\nimage: /images/sessions/007.webp\n'));
  put(root, 'public/audio/007.mp3', 'a');
  put(root, 'public/images/sessions/007.webp', 'i');
  put(root, 'dist/manifest.webmanifest', JSON.stringify({ name: 'X', start_url: '/', display: 'standalone', icons: [{ src: '/icon-192.png', sizes: '192x192' }, { src: '/icon-512.png', sizes: '512x512' }] }));
  put(root, 'dist/icon-192.png', 'x');
  put(root, 'dist/icon-512.png', 'x');
  put(root, 'dist/sw.js', 'const BUILT_ASSETS = ["/_astro/a.js"];');
  return root;
}
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

describe('check:launch', () => {
  it('passes a project that is ready', () => {
    expect(checkLaunch(readyProject())).toEqual([]);
  });
  it('fails while the support page still has its placeholder', () => {
    const root = readyProject();
    put(root, 'content/signposting.md', '[[SUPPORT-PLACEHOLDER]]\n');
    expect(checkLaunch(root).join(' ')).toMatch(/support page still shows its placeholder/);
  });
  it('fails for a released session without audio, a transcript or a picture', () => {
    const root = readyProject();
    put(root, 'content/sessions/008/script.md', script('audio: /audio/008.mp3\n', '# Only a heading\n'));
    const out = checkLaunch(root).join('\n');
    expect(out).toMatch(/"008" has no audio/);
    expect(out).toMatch(/"008" has no transcript/);
    expect(out).toMatch(/"008" has no picture/);
  });
  it('fails when a named picture file is missing, and accepts a web address for audio', () => {
    const root = readyProject();
    put(root, 'content/sessions/009/script.md', script('audio: https://media.example/009.mp3\nimage: /images/sessions/009.webp\n'));
    const out = checkLaunch(root).join('\n');
    expect(out).toMatch(/"009" has no picture/);
    expect(out).not.toMatch(/"009" has no audio/);
  });
  it('ignores unreleased drafts and the day-0 placeholder', () => {
    const root = readyProject();
    put(root, 'content/sessions/010/script.md', '---\nday: 10\n---\n# Draft\n');
    put(root, 'content/sessions/placeholder/script.md', script('day: 0\naudio: /audio/placeholder.wav\n'));
    expect(checkLaunch(root)).toEqual([]);
  });
  it('fails when nothing is released', () => {
    const root = readyProject();
    rmSync(join(root, 'content/sessions/007'), { recursive: true });
    expect(checkLaunch(root).join(' ')).toMatch(/No session has been released/);
  });
  it('fails when the build is missing, or lacks manifest, icons or service worker', () => {
    const root = readyProject();
    rmSync(join(root, 'dist/manifest.webmanifest'));
    rmSync(join(root, 'dist/sw.js'));
    const out = checkLaunch(root).join('\n');
    expect(out).toMatch(/no manifest\.webmanifest/);
    expect(out).toMatch(/no sw\.js/);
    const bare = mkdtempSync(join(tmpdir(), 'launch-'));
    dirs.push(bare);
    expect(checkLaunch(bare).join('\n')).toMatch(/no build yet/);
    const noIcon = readyProject();
    rmSync(join(noIcon, 'dist/icon-512.png'));
    expect(checkLaunch(noIcon).join('\n')).toMatch(/icon that the build does not contain: \/icon-512\.png/);
  });
  it('fails when the post-build step did not fill in the service worker list', () => {
    const root = readyProject();
    put(root, 'dist/sw.js', 'const BUILT_ASSETS = [];');
    expect(checkLaunch(root).join(' ')).toMatch(/empty list of built files/);
  });
  it('reads front matter and strips pause markers from the transcript', () => {
    const p = parseScript('---\nreleased: true\n---\n# H\n\nHello [PAUSE 3 s]\n\n[SILENCE 10 s]\n');
    expect(p.meta.released).toBe('true');
    expect(p.transcript).toEqual(['Hello']);
  });
});
