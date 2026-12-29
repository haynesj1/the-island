import { describe, expect, it } from 'vitest';
import { checkEdges, JoinError, repairJoins } from '../scripts/lib/join-pieces.mjs';

const rate = 24000;
const ms = (n: number) => Math.round((n * rate) / 1000);
// A word: a 150 Hz tone that comes up from silence and goes back to it over 30 ms, slowly at first, as speech does.
const word = (length: number, level = 6000) => {
  const n = ms(length), edge = ms(30);
  return Int16Array.from({ length: n }, (_, i) => Math.round(level * Math.min(1, i / edge, (n - 1 - i) / edge) ** 2 * Math.sin((2 * Math.PI * 150 * i) / rate)));
};
const quiet = (length: number) => new Int16Array(ms(length));
const pcm = (...parts: Int16Array[]) => {
  const all = parts.flatMap((p) => [...p]);
  const b = Buffer.alloc(all.length * 2);
  all.forEach((x, i) => b.writeInt16LE(x, i * 2));
  return b;
};
const samples = (b: Buffer) => Array.from({ length: b.length / 2 }, (_, i) => b.readInt16LE(i * 2));
const biggestStep = (s: number[]) => s.reduce((m, x, i) => (i ? Math.max(m, Math.abs(x - s[i - 1])) : 0), 0);

describe('repairJoins', () => {
  it.each([20, 50, 80])('moves a stray %i ms word start back to the piece it belongs to', (cut) => {
    const next = word(400);
    const first = pcm(word(300), quiet(60));
    const { pieces, moved } = repairJoins([pcm(word(300), quiet(60), next.subarray(0, ms(cut))), pcm(next.subarray(ms(cut)))], rate);
    expect(moved.map((m) => m.piece)).toEqual([1]);
    expect(Math.abs(moved[0].ms - cut)).toBeLessThanOrEqual(3);
    // The first piece ends in its own quiet, and the second is a whole word again.
    expect(Math.abs(pieces[0].length - first.length) / 2).toBeLessThanOrEqual(ms(3));
    expect(Math.abs(pieces[1].length / 2 - next.length)).toBeLessThanOrEqual(ms(13));
    expect(() => checkEdges(pieces, ['One.', 'Two.'], rate)).not.toThrow();
  });

  it('does not click where the sound meets its word', () => {
    const next = word(400);
    const { pieces } = repairJoins([pcm(word(300), quiet(60), next.subarray(0, ms(50))), pcm(next.subarray(ms(52)))], rate); // 2 ms apart, so the two waves do not line up by themselves
    expect(biggestStep(samples(pieces[1]))).toBeLessThanOrEqual(biggestStep([...next]) * 1.5);
  });

  it('returns pieces that end normally as they came', () => {
    const given = [pcm(word(300), quiet(60)), pcm(word(200)), pcm(quiet(20), word(100), quiet(5))];
    const { pieces, moved } = repairJoins(given, rate);
    expect(moved).toEqual([]);
    pieces.forEach((p, k) => expect(p).toBe(given[k]));
  });

  it('puts right several joins in a row, and leaves empty and tiny pieces alone', () => {
    const w = word(300), c = ms(30);
    const { moved } = repairJoins([pcm(w, quiet(40), w.subarray(0, c)), pcm(w.subarray(c), quiet(40), w.subarray(0, c)), pcm(w.subarray(c))], rate);
    expect(moved.map((m) => m.piece)).toEqual([1, 2]);
    expect(repairJoins([Buffer.alloc(0), Buffer.alloc(4), Buffer.alloc(2)], rate).moved).toEqual([]);
    expect(repairJoins([], rate)).toEqual({ pieces: [], moved: [] });
  });

  it('does not mistake a last word that is cut off for the beginning of the next piece, which is whole', () => {
    const given = [pcm(word(300), quiet(60), word(400).subarray(0, ms(100))), pcm(word(400))];
    const { pieces, moved } = repairJoins(given, rate);
    expect(moved).toEqual([]);
    pieces.forEach((p, k) => expect(p).toBe(given[k]));
    expect(() => checkEdges(pieces, ['It is cut.', 'Whole.'], rate)).toThrow(/"It is cut\." ends part-way/);
  });

  it('does not move a sound too long to be a word start, or one whose word begins softly: the run stops instead', () => {
    const w = word(600);
    const long = [pcm(word(300), quiet(60), w.subarray(0, ms(250))), pcm(w.subarray(ms(250)))];
    expect(repairJoins(long, rate).moved).toEqual([]);
    expect(() => checkEdges(long, ['One.', 'Two.'], rate)).toThrow(JoinError);
    // Too faint to count as a word cut in the middle (between -56 and -48 dB), but still a sound left behind.
    const faint = [pcm(word(300), quiet(60), word(400, 130).subarray(0, ms(50))), pcm(word(400))];
    expect(repairJoins(faint, rate).moved).toEqual([]);
    expect(() => checkEdges(faint, ['One.', 'Two.'], rate)).toThrow(/"One\." ends part-way/);
  });

  it('does not move the end of a word that is itself cut off', () => {
    const cut = pcm(word(900).subarray(0, ms(600)));
    const { pieces, moved } = repairJoins([cut, pcm(word(200))], rate);
    expect(moved).toEqual([]);
    expect(pieces[0]).toBe(cut);
  });
});

describe('checkEdges', () => {
  it('names the words of a piece that ends or starts in the middle of a sound', () => {
    const w = word(400);
    expect(() => checkEdges([pcm(w), pcm(w.subarray(0, ms(200)))], ['Fine.', 'This one is cut.'], rate)).toThrow(JoinError);
    expect(() => checkEdges([pcm(w), pcm(w.subarray(0, ms(200)))], ['Fine.', 'This one is cut.'], rate)).toThrow(/"This one is cut\." ends part-way/);
    expect(() => checkEdges([pcm(w.subarray(ms(101)))], ['Now, in your own time.'], rate)).toThrow(/"Now, in your own time\." starts part-way/);
  });
  it('passes whole words and silence', () => {
    expect(() => checkEdges([pcm(word(400)), pcm(quiet(10)), Buffer.alloc(0)], ['a', 'b', 'c'], rate)).not.toThrow();
  });
});
