// Puts right where the voice provider split a script. Each piece of speech is its own request, and the provider
// sometimes leaves the first sound of the next piece on the end of the piece before it: the listener hears a stray
// clipped sound, a pause, and then a word without its beginning (issue #159). The sound is all there, so it can be moved back.
// Pieces are 16-bit mono PCM buffers. Levels are dBFS (RMS).

const LOUD_END_DB = -56; // a piece whose last moments are louder than this does not end in quiet
const QUIET_DB = -66; // the quiet between the real last word and a stray sound
const ABRUPT_END_DB = -48; // checked after the repair
const ABRUPT_START_DB = -40; // a soft consonant may start a little above silence, a word cut into does not
const CUT_START_DB = -45; // the piece after a stray sound must start louder than this: proof that its beginning is missing
const LONGEST_STRAY_MS = 200; // the longest one heard so far was 78 ms

export class JoinError extends Error {}

const toSamples = (pcm) => {
  const out = new Int16Array(pcm.length >> 1);
  for (let i = 0; i < out.length; i++) out[i] = pcm.readInt16LE(i * 2);
  return out;
};
const toPcm = (samples) => {
  const out = Buffer.alloc(samples.length * 2);
  for (let i = 0; i < samples.length; i++) out.writeInt16LE(samples[i], i * 2);
  return out;
};
const level = (s) => {
  if (!s.length) return -Infinity;
  let sum = 0;
  for (const x of s) sum += x * x;
  return 20 * Math.log10(Math.sqrt(sum / s.length) / 32768);
};
const samplesIn = (ms, rate) => Math.max(1, Math.round((ms * rate) / 1000));

/** Where a sound starts that follows a quiet moment and runs to the last sample. -1 when the piece has none. */
function strayStart(s, rate) {
  if (level(s.subarray(-samplesIn(4, rate))) <= LOUD_END_DB) return -1;
  const step = samplesIn(2, rate);
  const first = Math.max(step, s.length - samplesIn(LONGEST_STRAY_MS, rate));
  for (let i = s.length; i >= first; i -= step) if (level(s.subarray(i - step, i)) <= QUIET_DB) return i;
  return -1; // no quiet before it: the last word itself is cut, which moving cannot put right
}

/** `head` then `tail`, overlapped by up to 4 ms where the two waves match best, so that the join does not click. */
function blend(head, tail, rate) {
  const n = Math.min(samplesIn(4, rate), head.length >> 1, tail.length);
  const end = head.subarray(head.length - n);
  let best = { match: -Infinity, skip: 0 };
  for (let skip = 0; skip < samplesIn(8, rate) && skip + n <= tail.length; skip++) {
    let both = 0, a = 0, b = 0;
    for (let i = 0; i < n; i++) { both += end[i] * tail[skip + i]; a += end[i] ** 2; b += tail[skip + i] ** 2; }
    const match = both / (Math.sqrt(a * b) + 1);
    if (match > best.match) best = { match, skip };
  }
  const rest = tail.subarray(best.skip);
  const out = new Int16Array(head.length + rest.length - n);
  out.set(head);
  out.set(rest.subarray(n), head.length);
  for (let i = 0; i < n; i++) {
    const w = (i + 1) / (n + 1);
    out[head.length - n + i] = Math.round(end[i] * (1 - w) + rest[i] * w);
  }
  return out;
}

/**
 * Is the sound at the end of a piece the missing beginning of the next one? Only if the next one starts part-way through a sound.
 * If it starts from quiet it is whole, and the sound is this piece's own last word, cut off: that is left for checkEdges to stop.
 */
const startsCut = (s, rate) => level(s.subarray(0, samplesIn(5, rate))) > CUT_START_DB;

/**
 * Move each stray sound to the start of the piece it belongs to. A piece with nothing to put right is returned as it came.
 * @param {Buffer[]} pieces the speech of a script, in order
 * @returns {{ pieces: Buffer[], moved: { piece: number, ms: number }[] }} `piece` is the one that got its beginning back
 */
export function repairJoins(pieces, rate) {
  const out = [...pieces];
  const moved = [];
  for (let k = 0; k + 1 < out.length; k++) {
    const s = toSamples(out[k]);
    const at = strayStart(s, rate);
    if (at < 0) continue;
    const stray = s.subarray(at);
    const next = toSamples(out[k + 1]);
    if (!stray.length || !startsCut(next, rate)) continue;
    out[k] = toPcm(s.subarray(0, at));
    out[k + 1] = toPcm(blend(stray, next, rate));
    moved.push({ piece: k + 1, ms: Math.round((stray.length * 1000) / rate) });
  }
  return { pieces: out, moved };
}

/** Throws, naming the words, if a piece still ends or starts in the middle of a sound, or ends with a stray one that could not be placed. */
export function checkEdges(pieces, texts, rate) {
  const faults = [];
  pieces.forEach((pcm, k) => {
    const s = toSamples(pcm);
    if (level(s.subarray(0, samplesIn(3, rate))) > ABRUPT_START_DB) faults.push(`"${texts[k].slice(0, 30)}" starts part-way through a sound`);
    if (level(s.subarray(-samplesIn(4, rate))) > ABRUPT_END_DB || strayStart(s, rate) >= 0) faults.push(`"${texts[k].slice(-30)}" ends part-way through a sound`);
  });
  if (faults.length) throw new JoinError(`the voice is cut off: ${faults.join('; ')}`);
}
