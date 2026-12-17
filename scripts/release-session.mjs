#!/usr/bin/env node
// Release a finished session: Jordan's merge of `released: true` on a script is the release (docs/vision.md, decision 7).
// Copies audio, picture and transcript from the STAGING prefix to the PUBLIC prefix on R2, and nothing else.
// This is the only script that writes to the public prefix.
// Usage: node scripts/release-session.mjs --from BASE_SHA   (every script whose `released: true` changed since BASE_SHA)
//        node scripts/release-session.mjs --day N          (one day, by hand; the script must already say `released: true`)
// Secrets read from the environment only: R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (private staging), R2_PUBLIC_BUCKET (the only bucket served publicly).
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lintScript } from './lint-script.mjs';
import { stagingKey } from './stage-session.mjs';

const sha = (d) => createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();
const dayDir = (day) => String(day).padStart(3, '0');

/** The public key for a file of a session: same rules as the staging key (fixed names, no `..`), never the staging prefix. */
export function publicKey(config, day, name) {
  const prefix = config.release?.prefix;
  if (!prefix || /^\/|\.\.|\/$/.test(prefix) || /stag/i.test(prefix) || prefix === config.staging.prefix) throw new Error(`release.prefix "${prefix}" is not a public location`);
  if (!(config.release.files ?? []).includes(name) || !/^[\w.-]+$/.test(name)) throw new Error(`bad file name "${name}"`);
  if (!/^\d+$/.test(String(day))) throw new Error(`bad day "${day}"`);
  return `${prefix}/${dayDir(day)}/${name}`;
}

const frontMatter = (text) => {
  const lines = text.split(/\r?\n/);
  const meta = {};
  if (lines[0]?.trim() === '---') {
    const end = lines.indexOf('---', 1);
    for (const l of end > 0 ? lines.slice(1, end) : []) {
      const m = /^(\w+):\s*(.*)$/.exec(l.trim());
      if (m) meta[m[1]] = m[2].trim();
    }
  }
  return meta;
};
export const isReleased = (text) => text != null && frontMatter(text).released === 'true';

/** The day of a script path `content/sessions/NNN/script.md`, or null for any other path (such as the placeholder). */
export const dayOfPath = (path) => {
  const m = /^content\/sessions\/(\d+)\/script\.md$/.exec(path);
  return m ? Number(m[1]) : null;
};

/** Days to release for a push: scripts that are `released: true` now and were not before. Unrelated changes give none. */
export function daysToRelease(changes) {
  return changes.flatMap(({ path, before, after }) => {
    const day = dayOfPath(path);
    return day !== null && isReleased(after) && !isReleased(before) ? [day] : [];
  });
}

/** What would be copied for one day, or an error that stops everything: lint failure, not released, or missing staged files. */
export async function releasePlan({ day, config, scriptText, storage }) {
  if (!isReleased(scriptText)) throw new Error(`day ${day}: the script does not say "released: true"; nothing copied`);
  const problems = lintScript(scriptText);
  if (problems.length) throw new Error(`day ${day}: the script fails the safety lint (${problems.map((p) => `line ${p.line} [${p.rule}]`).join(', ')}); nothing copied`);
  const copies = config.release.files.map((name) => ({ from: stagingKey(config, day, name), to: publicKey(config, day, name) }));
  const missing = [];
  for (const c of copies) if (!(await storage.exists(c.from))) missing.push(c.from);
  if (missing.length) throw new Error(`day ${day}: staged files are missing (${missing.join(', ')}); nothing copied`);
  return copies;
}

/** Copy every planned file. Only runs after the whole plan has been checked. */
export async function releaseSession(args) {
  const copies = await releasePlan(args);
  for (const c of copies) await args.storage.copy(c.from, c.to);
  return copies;
}

/** R2's S3-compatible API (SigV4, node:crypto only): HEAD and server-side copy. Tests pass a fake with the same methods. */
export function r2Release({ accountId, accessKeyId, secretAccessKey, bucket, publicBucket, region = 'auto' }, { fetchImpl = fetch, now = () => new Date() } = {}) {
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket || !publicBucket) throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_BUCKET must all be set');
  // Staging is private; the public bucket is the only one served. They must be different buckets, or staged files would be public too.
  if (publicBucket === bucket) throw new Error('R2_PUBLIC_BUCKET must be a different bucket from the private staging bucket R2_BUCKET');
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const objectPath = (key, b = bucket) => `/${b}/${key.split('/').map(encodeURIComponent).join('/')}`;
  const send = (method, key, extra = {}, b = bucket) => {
    const amz = now().toISOString().replace(/[-:]|\.\d{3}/g, '');
    const date = amz.slice(0, 8);
    const path = objectPath(key, b);
    const hash = sha('');
    const h = { host, 'x-amz-content-sha256': hash, 'x-amz-date': amz, ...extra };
    const names = Object.keys(h).sort();
    const canonical = `${method}\n${path}\n\n${names.map((n) => `${n}:${h[n]}\n`).join('')}\n${names.join(';')}\n${hash}`;
    const scope = `${date}/${region}/s3/aws4_request`;
    const signature = hmac(hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, date), region), 's3'), 'aws4_request'), `AWS4-HMAC-SHA256\n${amz}\n${scope}\n${sha(canonical)}`).toString('hex');
    const headers = Object.fromEntries(Object.entries(h).filter(([n]) => n !== 'host'));
    return fetchImpl(`https://${host}${path}`, { method, headers: { ...headers, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${names.join(';')}, Signature=${signature}` } });
  };
  return {
    async exists(key) {
      const res = await send('HEAD', key);
      if (res.status === 404) return false;
      if (!res.ok) throw new Error(`checking ${key} returned ${res.status}`);
      return true;
    },
    async copy(from, to) {
      const res = await send('PUT', to, { 'x-amz-copy-source': objectPath(from) }, publicBucket);
      if (!res.ok) throw new Error(`copy of ${from} to ${to} returned ${res.status}`);
      return to;
    },
  };
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const gitShow = (rev, path) => { try { return git('show', `${rev}:${path}`); } catch { return null; } };

/** The scripts changed between BASE and HEAD, with their text before and after. */
export function changedScripts(base, root = '.') {
  const from = (() => { try { git('cat-file', '-e', `${base}^{commit}`); return base; } catch { return 'HEAD~1'; } })();
  const names = git('diff', '--name-only', '--diff-filter=AM', from, 'HEAD', '--', 'content/sessions/*/script.md').split('\n').filter(Boolean);
  return names.map((path) => ({ path, before: gitShow(from, path), after: readFileSync(join(root, path), 'utf8') }));
}

export async function main(argv, env = process.env, root = '.', deps = {}) {
  const f = argv.indexOf('--from');
  const d = argv.indexOf('--day');
  if ((f < 0) === (d < 0) || (d >= 0 && !/^\d+$/.test(argv[d + 1] ?? ''))) { console.error('usage: release-session.mjs --from BASE_SHA | --day N'); return 2; }
  try {
    const config = JSON.parse(readFileSync(join(root, 'scripts/pipeline.config.json'), 'utf8'));
    const days = d >= 0 ? [Number(argv[d + 1])] : daysToRelease((deps.changedScripts ?? changedScripts)(argv[f + 1], root));
    if (!days.length) { console.error('No script was newly released: nothing copied.'); return 0; }
    const storage = deps.storage ?? r2Release({ accountId: env.R2_ACCOUNT_ID, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, bucket: env.R2_BUCKET || config.staging.bucket, publicBucket: env.R2_PUBLIC_BUCKET, region: config.staging.region });
    let failed = 0;
    for (const day of days) {
      const file = join(root, 'content/sessions', dayDir(day), 'script.md');
      try {
        if (!existsSync(file)) throw new Error(`day ${day}: ${file} does not exist`);
        const copies = await releaseSession({ day, config, scriptText: readFileSync(file, 'utf8'), storage });
        console.error(`released day ${day}: ${copies.map((c) => c.to).join(', ')}`);
      } catch (e) {
        failed++;
        console.error(`release failed: ${e.message}`);
      }
    }
    return failed ? 1 : 0;
  } catch (e) {
    console.error(`release failed: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
