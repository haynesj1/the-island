import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';

const DIR = 'docs/style-trial/code-drawn';
const palette = Object.values(
  JSON.parse(readFileSync(`${DIR}/palette.json`, 'utf8')).colours as Record<string, string>,
).map((c) => c.toLowerCase());
const files = ['the-cove.svg', 'path-from-the-cove.svg', 'the-harbour.svg'];
const all = [...files, 'home-mock.svg'];
const places = (JSON.parse(readFileSync('content/places.json', 'utf8')) as { places: { id: string; region: string }[] }).places;

describe('code-drawn style trial', () => {
  it('has five palette colours, none pure white or black', () => {
    expect(palette).toHaveLength(5);
    expect(palette).not.toContain('#ffffff');
    expect(palette).not.toContain('#000000');
  });

  it('draws the first place of each of the first three regions', () => {
    const seen = new Set<string>();
    const first: string[] = [];
    for (const p of places) if (!seen.has(p.region)) { seen.add(p.region); first.push(p.id); }
    expect(first.slice(0, 3).map((id) => `${id}.svg`)).toEqual(files);
    expect(readdirSync(DIR)).toEqual(expect.arrayContaining(all));
  });

  for (const f of all) {
    describe(f, () => {
      const svg = readFileSync(`${DIR}/${f}`, 'utf8');
      it('uses only palette colours', () => {
        const colours = (svg.match(/#[0-9a-fA-F]{3,8}\b/g) ?? []).map((c) => c.toLowerCase());
        expect(colours.length).toBeGreaterThan(0);
        expect(colours.filter((c) => !palette.includes(c))).toEqual([]);
        expect(svg).not.toMatch(/\b(white|black)\b|rgb\(|hsl\(/i);
      });
      it('is self-contained, small and carries the credit', () => {
        expect(Buffer.byteLength(svg)).toBeLessThanOrEqual(30 * 1024);
        expect(svg).not.toMatch(/<script|<image|<foreignObject|@import|href=|font-face/i);
        expect(svg).toContain('Drawn in code by an AI model');
      });
    });
  }

  for (const f of files) {
    it(`${f} has a 4:3 viewBox and a claims-safe title`, () => {
      const svg = readFileSync(`${DIR}/${f}`, 'utf8');
      expect(svg).toContain('viewBox="0 0 400 300"');
      const title = /<title[^>]*>([^<]+)<\/title>/.exec(svg)?.[1] ?? '';
      expect(title.length).toBeGreaterThan(20);
      expect(title).not.toMatch(/\b(treat|cure|reduce anxiety|therapy|CBT|clinically proven|deep|dark|storm|cave|cliff)\b/i);
    });
  }

  it('the mock is 375 px wide', () => {
    expect(readFileSync(`${DIR}/home-mock.svg`, 'utf8')).toContain('width="375"');
  });
});
