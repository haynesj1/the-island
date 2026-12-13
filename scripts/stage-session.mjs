#!/usr/bin/env node
// Stage an approved, voiced session for Jordan's listen (specs/visual-style.md, "Session images"):
// make the session's picture with the fixed settings, upload audio + picture + transcript to a STAGING prefix, open an issue for the listen.
// Usage: node scripts/stage-session.mjs --day N [--audio DIR]   (DIR holds session.mp3 and transcript.txt from voice-script.mjs)
// Secrets read from the environment only: IMAGE_API_KEY, ANTHROPIC_API_KEY, R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, GITHUB_TOKEN.
// Publishing is never done here: nothing is written outside the staging prefix and nothing is added to the app.
import { createHash, createHmac } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fluxAdapter, visionChecker } from './lib/image-adapter.mjs';
import { lintScript } from './lint-script.mjs';
import { buildPrompt, makeBudget, makeChecked } from './style-trial.mjs';

const dayDir = (day) => String(day).padStart(3, '0');
const sha = (d) => createHash('sha256').update(d).digest('hex');
const hmac = (k, d) => createHmac('sha256', k).update(d).digest();

/** The staging key for a file of a session. Anything outside the staging prefix is refused: publishing is a separate step. */
export function stagingKey(config, day, name) {
  const prefix = config.staging.prefix;
  if (!prefix || /^\/|\.\./.test(prefix) || !/stag/i.test(prefix)) throw new Error(`staging.prefix "${prefix}" is not a staging location`);
  if (!/^[\w.-]+$/.test(name)) throw new Error(`bad file name "${name}"`);
  return `${prefix}/${dayDir(day)}/${name}`;
}

/** The session's own picture prompt: the place's frame and the style's fixed sentence, plus what this session is about. */
export function sessionPrompt(place, island, style, session, hasReference) {
  return [
    buildPrompt(place, island, style),
    `This picture shows the place as this session finds it: ${session.theme}`,
    hasReference ? 'Keep the place recognisably the same as in the reference picture.' : '',
  ].filter(Boolean).join('\n');
}

/** Alt text from the place's description. Throws if it breaks the claims rules (the same word list as the script lint). */
export function altText(place, session) {
  const alt = `${place.name}: ${place.sights[0]}. ${session.theme}`.replace(/\.\./g, '.');
  const bad = lintScript(`---\nspeech_minutes: 1\nmax_silence_seconds: 20\n---\n${alt}\n`).filter((v) => v.rule === 'claims');
  if (bad.length) throw new Error(`alt text breaks the claims rules: ${bad.map((b) => b.message).join('; ')}`);
  return alt;
}

/** A storage client for R2's S3-compatible API (SigV4, node:crypto only). Tests pass a fake with the same `put`. */
export function r2Storage({ accountId, accessKeyId, secretAccessKey, bucket, region = 'auto' }, { fetchImpl = fetch, now = () => new Date() } = {}) {
  if (!accountId || !accessKeyId || !secretAccessKey || !bucket) throw new Error('R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET must all be set');
  const host = `${accountId}.r2.cloudflarestorage.com`;
  return {
    async put(key, body, contentType) {
      const amz = now().toISOString().replace(/[-:]|\.\d{3}/g, '');
      const date = amz.slice(0, 8);
      const path = `/${bucket}/${key.split('/').map(encodeURIComponent).join('/')}`;
      const hash = sha(body);
      const headers = `content-type:${contentType}\nhost:${host}\nx-amz-content-sha256:${hash}\nx-amz-date:${amz}\n`;
      const signed = 'content-type;host;x-amz-content-sha256;x-amz-date';
      const scope = `${date}/${region}/s3/aws4_request`;
      const canonical = `PUT\n${path}\n\n${headers}\n${signed}\n${hash}`;
      const toSign = `AWS4-HMAC-SHA256\n${amz}\n${scope}\n${sha(canonical)}`;
      const signature = hmac(hmac(hmac(hmac(hmac(`AWS4${secretAccessKey}`, date), region), 's3'), 'aws4_request'), toSign).toString('hex');
      const res = await fetchImpl(`https://${host}${path}`, {
        method: 'PUT',
        headers: { 'content-type': contentType, 'x-amz-content-sha256': hash, 'x-amz-date': amz, authorization: `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}` },
        body,
      });
      if (!res.ok) throw new Error(`staging upload of ${key} returned ${res.status}`);
      return key;
    },
  };
}

/** The issue for Jordan's listen. It never publishes: it says that only he starts that. */
export function listenIssue({ day, session, place, keys, alt, credit }) {
  return {
    title: `Listen: day ${day}, ${session.theme}`,
    body: [
      '🤖 Agent: a session is staged for your listen. Nothing is published.',
      '',
      `- Day ${day} (${session.id}), place: ${place.name}`,
      `- Audio: \`${keys.audio}\``,
      `- Picture: \`${keys.image}\`. Alt text: "${alt}". Credit: ${credit}`,
      `- Transcript: \`${keys.transcript}\``,
      '',
      'Listen to the audio and look at the picture in the staging bucket, then say here whether it is approved or what to change. Publishing is a separate step that only you start.',
      '',
      '---',
      '_Generated by [Claude Code](https://claude.ai/code)_',
    ].join('\n'),
  };
}

/** Opens the issue through the REST API. */
export async function openIssue(repo, token, issue, fetchImpl = fetch) {
  const res = await fetchImpl(`https://api.github.com/repos/${repo}/issues`, {
    method: 'POST',
    headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json', 'user-agent': 'the-island-stage' },
    body: JSON.stringify(issue),
  });
  if (!res.ok) throw new Error(`opening the listen issue returned ${res.status}`);
  return (await res.json()).html_url;
}

/** Make the picture, stage the files, return what was staged. Services are passed in so tests fake them. */
export async function stageSession({ day, config, curriculum, places, audioDir, adapter, checker, storage, root = '.' }) {
  const session = curriculum.sessions.find((s) => s.day === Number(day));
  if (!session) throw new Error(`day ${day} is not in content/curriculum.json`);
  const place = places.places.find((p) => p.id === session.place);
  if (!place) throw new Error(`place "${session.place}" is not in content/places.json`);
  const style = config.image.styles[0];
  const audioFile = join(audioDir, 'session.mp3');
  const transcriptFile = join(audioDir, 'transcript.txt');
  for (const f of [audioFile, transcriptFile]) if (!existsSync(f)) throw new Error(`${f} is missing: run scripts/voice-script.mjs first`);
  // The approved place picture is the one recorded in places.json (a .webp); an older .png named by id still works.
  const refCandidates = [
    ...(typeof place.image?.src === 'string' ? [join(root, 'public', place.image.src.replace(/^\/+/, ''))] : []),
    join(root, 'public', 'images', 'places', `${place.id}.webp`),
    join(root, 'public', 'images', 'places', `${place.id}.png`),
  ];
  const refFile = refCandidates.find((f) => existsSync(f));
  const reference = refFile ? readFileSync(refFile) : null;
  const alt = altText(place, session);
  const budget = makeBudget(config.image.trialCapUsd);
  const made = await makeChecked({
    prompt: sessionPrompt(place, places.island, style, session, Boolean(reference)),
    seed: config.image.seed,
    adapter: reference ? { generate: (a) => adapter.generate({ ...a, reference }) } : adapter,
    checker, budget, image: config.image,
  });
  if (made.status !== 'kept') throw new Error(`the picture check rejected every attempt (${made.reasons.join('; ')}); nothing was staged`);
  const keys = {
    audio: await storage.put(stagingKey(config, day, 'session.mp3'), readFileSync(audioFile), 'audio/mpeg'),
    transcript: await storage.put(stagingKey(config, day, 'transcript.txt'), readFileSync(transcriptFile), 'text/plain; charset=utf-8'),
    image: await storage.put(stagingKey(config, day, 'image.png'), made.png, 'image/png'),
  };
  return { session, place, keys, alt, credit: config.image.credit, costUsd: budget.total(), usedReference: Boolean(reference) };
}

export async function main(argv, env = process.env, root = '.') {
  const i = argv.indexOf('--day');
  const a = argv.indexOf('--audio');
  if (i < 0 || !/^\d+$/.test(argv[i + 1] ?? '')) { console.error('usage: stage-session.mjs --day N [--audio DIR]'); return 2; }
  const day = argv[i + 1];
  try {
    const config = JSON.parse(readFileSync(join(root, 'scripts/pipeline.config.json'), 'utf8'));
    const r = await stageSession({
      day, config, root,
      curriculum: JSON.parse(readFileSync(join(root, 'content/curriculum.json'), 'utf8')),
      places: JSON.parse(readFileSync(join(root, 'content/places.json'), 'utf8')),
      audioDir: a >= 0 ? argv[a + 1] : join('build', 'audio', dayDir(day)),
      adapter: fluxAdapter(config.image, env.IMAGE_API_KEY),
      checker: visionChecker(config.image, env.ANTHROPIC_API_KEY, config.model),
      storage: r2Storage({ accountId: env.R2_ACCOUNT_ID, accessKeyId: env.R2_ACCESS_KEY_ID, secretAccessKey: env.R2_SECRET_ACCESS_KEY, bucket: env.R2_BUCKET || config.staging.bucket, region: config.staging.region }),
    });
    console.error(`staged: ${Object.values(r.keys).join(', ')} (about US$${r.costUsd.toFixed(2)})`);
    if (env.GITHUB_TOKEN && env.GITHUB_REPOSITORY) console.error(`listen issue: ${await openIssue(env.GITHUB_REPOSITORY, env.GITHUB_TOKEN, listenIssue({ day, ...r }))}`);
    else console.error('GITHUB_TOKEN or GITHUB_REPOSITORY not set: no listen issue opened');
    return 0;
  } catch (e) {
    console.error(`staging failed: ${e.message}`);
    return 1;
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exit(await main(process.argv.slice(2)));
