#!/usr/bin/env node
// Says whether the app may go live. Exits 1 with a plain reason for each thing still missing.
// Run `npm run build` first: the build checks look at dist/. Nothing here deploys anything.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PLACEHOLDER = '[[SUPPORT-PLACEHOLDER]]';
const isUrl = (s) => /^https?:\/\//.test(s);

/** Front matter and spoken paragraphs of a session script (same rules as src/lib/sessions.ts). */
export function parseScript(text) {
  const lines = text.split(/\r?\n/);
  /** @type {Record<string, string>} */
  const meta = {};
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.indexOf('---', 1);
    if (end > 0) {
      for (const l of lines.slice(1, end)) {
        const m = /^(\w+):\s*(.*)$/.exec(l.trim());
        if (m) meta[m[1]] = m[2].trim();
      }
      start = end + 1;
    }
  }
  const transcript = lines.slice(start).join('\n').split(/\n\s*\n/)
    .map((p) => p.split('\n').filter((l) => !/^#/.test(l)).join(' ').replace(/\[(?:PAUSE|SILENCE) \d+ s\]/g, '').trim())
    .filter(Boolean);
  return { meta, transcript };
}

/** Returns a list of plain-language problems; an empty list means the app may go live. */
export function checkLaunch(root = process.cwd()) {
  const problems = [];
  const read = (p) => readFileSync(join(root, p), 'utf8');

  // 1. The support page text.
  const supportPath = 'content/signposting.md';
  if (!existsSync(join(root, supportPath))) problems.push(`${supportPath} is missing, so the "If you need more support" page has no text.`);
  else if (read(supportPath).includes(PLACEHOLDER)) problems.push(`The support page still shows its placeholder: the support text has not replaced ${PLACEHOLDER} in ${supportPath}.`);

  // 2. Released sessions need audio, a transcript and a picture. The day-0 placeholder session is only the app's fallback and is not checked.
  const sessionsDir = join(root, 'content/sessions');
  const slugs = existsSync(sessionsDir) ? readdirSync(sessionsDir, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name) : [];
  let released = 0;
  for (const slug of slugs) {
    const file = `content/sessions/${slug}/script.md`;
    if (!existsSync(join(root, file))) continue;
    const { meta, transcript } = parseScript(read(file));
    if (meta.released !== 'true' || slug === 'placeholder' || meta.day === '0') continue;
    released++;
    const audio = meta.audio || `/audio/${slug}.mp3`;
    if (!isUrl(audio) && !existsSync(join(root, 'public', audio))) problems.push(`Released session "${slug}" has no audio: ${audio} is not in public/.`);
    if (transcript.length === 0) problems.push(`Released session "${slug}" has no transcript text.`);
    const image = meta.image;
    if (!image) problems.push(`Released session "${slug}" has no picture: its front matter has no image.`);
    else if (!isUrl(image) && !existsSync(join(root, 'public', image))) problems.push(`Released session "${slug}" has no picture: ${image} is not in public/.`);
  }
  if (released === 0) problems.push('No session has been released yet: there is nothing to listen to beyond the placeholder.');

  // 3. The build: manifest, icons and service worker in dist/.
  const dist = join(root, 'dist');
  if (!existsSync(dist)) problems.push('There is no build yet: run `npm run build`, then check again.');
  else {
    const manifestPath = join(dist, 'manifest.webmanifest');
    if (!existsSync(manifestPath)) problems.push('The build has no manifest.webmanifest, so the app cannot be installed.');
    else {
      let manifest;
      try { manifest = JSON.parse(readFileSync(manifestPath, 'utf8')); } catch { problems.push('The build\'s manifest.webmanifest is not valid JSON.'); }
      if (manifest) {
        const icons = Array.isArray(manifest.icons) ? manifest.icons : [];
        if (!icons.some((i) => /192/.test(i.sizes ?? ''))) problems.push('The manifest lists no 192x192 icon.');
        if (!icons.some((i) => /512/.test(i.sizes ?? ''))) problems.push('The manifest lists no 512x512 icon.');
        for (const i of icons) if (i.src && !existsSync(join(dist, i.src))) problems.push(`The manifest names an icon that the build does not contain: ${i.src}.`);
        if (!manifest.name || !manifest.start_url || manifest.display !== 'standalone') problems.push('The manifest needs a name, a start_url and display "standalone".');
      }
    }
    if (!existsSync(join(dist, 'sw.js'))) problems.push('The build has no sw.js service worker, so the app will not open offline.');
    else if (/const BUILT_ASSETS = \[\];/.test(readFileSync(join(dist, 'sw.js'), 'utf8'))) problems.push('The build\'s sw.js has an empty list of built files: the post-build step did not run (use `npm run build`).');
  }
  return problems;
}

export function main(root = process.cwd()) {
  const problems = checkLaunch(root);
  if (problems.length === 0) {
    console.log('Launch check passed: the app may go live.');
    return 0;
  }
  console.error(`Not ready to go live (${problems.length} thing${problems.length === 1 ? '' : 's'} to fix):`);
  for (const p of problems) console.error(`- ${p}`);
  return 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = main();
