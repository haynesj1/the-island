import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { PICTURE_CREDIT, PICTURE_HEIGHT, PICTURE_WIDTH, pictureProps } from '../src/lib/picture';

const base = readFileSync('src/layouts/Base.astro', 'utf8');
const config = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));

const lum = (hex: string) => {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

const rootBlock = base.match(/:root \{([^}]*)\}/)![1];
const darkBlock = base.match(/prefers-color-scheme: dark\) \{\s*:root \{([^}]*)\}/)![1];
const vars = (block: string) => Object.fromEntries([...block.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
const light = vars(rootBlock);
const dark = { ...light, ...vars(darkBlock) };
const resolve = (t: Record<string, string>, name: string): string => { const v = t[name]; const m = v.match(/^var\(--([\w-]+)\)$/); return m ? resolve(t, m[1]) : v; };

describe('palette', () => {
  it('is the chosen style C palette, defined once', () => {
    const palette = config.image.styles[0].palette.map((c: string) => c.toLowerCase());
    expect(['paper', 'water', 'leaf', 'warm', 'ink'].map((n) => light[n].toLowerCase())).toEqual(palette);
  });
  it('never uses pure white or pure black', () => {
    for (const t of [light, dark]) for (const k of Object.keys(t)) expect(resolve(t, k).toLowerCase()).not.toMatch(/^#(fff|ffffff|000|000000)$/);
  });
  it('is the only place a colour is written in src/', () => {
    const files: string[] = [];
    const walk = (d: string) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
    walk('src');
    for (const f of files.filter((x) => x !== 'src/layouts/Base.astro')) expect(readFileSync(f, 'utf8'), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/);
  });
});

describe('contrast (WCAG AA)', () => {
  const pairs: [string, string, number][] = [['text', 'bg', 4.5], ['text', 'surface', 4.5], ['on-accent', 'accent', 4.5], ['focus', 'bg', 3], ['accent', 'bg', 3]];
  for (const [name, t] of [['light', light], ['dark', dark]] as const) {
    for (const [fg, bg, min] of pairs) {
      it(`${name}: ${fg} on ${bg} is at least ${min}:1`, () => {
        expect(contrast(resolve(t, fg), resolve(t, bg))).toBeGreaterThanOrEqual(min);
      });
    }
  }
});

describe('motion', () => {
  it('is off under prefers-reduced-motion and uses fades only', () => {
    expect(base).toMatch(/prefers-reduced-motion: reduce\) \{ \* \{ animation: none !important; transition: none !important; \} \}/);
    const keyframes = [...base.matchAll(/@keyframes[^{]+\{([\s\S]*?\}\s*)\}/g)].map((m) => m[1]);
    for (const k of keyframes) expect(k).not.toMatch(/transform|translate|scale|rotate/);
  });
});

describe('picture', () => {
  it('reserves the shape of the generated pictures, loads lazily and carries the credit', () => {
    const p = pictureProps({ src: '/images/places/the-cove.png', alt: 'A quiet cove at dawn.' });
    expect(`${p.width}x${p.height}`).toBe(`${config.image.width}x${config.image.height}`);
    expect([PICTURE_WIDTH, PICTURE_HEIGHT]).toEqual([config.image.width, config.image.height]);
    expect(p.aspectRatio).toBe('1024 / 768');
    expect(p.loading).toBe('lazy');
    expect(p.credit).toBe(PICTURE_CREDIT);
    expect(PICTURE_CREDIT).toBe(config.image.credit);
  });
  it('refuses a picture without alt text or src', () => {
    expect(() => pictureProps({ src: 'a.png', alt: '  ' })).toThrow(/alt text/);
    expect(() => pictureProps({ src: '', alt: 'x' })).toThrow(/src/);
  });
});

describe('fixed picture settings', () => {
  it('holds only style C, with its model, seed and size, and no trial round', () => {
    expect(config.image.styles.map((s: { id: string }) => s.id)).toEqual(['C']);
    expect(config.image.styles[0].sentence).toBe('Gentle painted light: gouache-like, soft edges, a little more depth and warmth.');
    expect(config.image.model).toBe('flux-2-pro');
    expect(config.image.seed).toBe(1);
    expect(config.image).not.toHaveProperty('trialPlaceIds');
    expect(config.image).not.toHaveProperty('trialStyleIds');
  });
});

describe('headings', () => {
  it('set their own tighter line height rather than inheriting the body text\'s 1.7', () => {
    expect(base).toMatch(/h1, h2, h3 \{ line-height: 1\.3; \}/);
  });
});

describe('small fixes from the design critique', () => {
  it('gives the top links of the map and session pages a 44 px target', () => {
    for (const f of ['src/pages/map.astro', 'src/components/SessionPage.astro']) {
      const src = readFileSync(f, 'utf8');
      expect(src).toMatch(/\.nav a \{[^}]*min-height: 44px/);
      expect(src).toContain('<p class="nav">');
    }
  });
  it('colours the share checkbox from the palette, not the browser blue', () => {
    expect(readFileSync('src/components/Player.svelte', 'utf8')).toMatch(/\.setting input \{[^}]*accent-color: var\(--accent\)/);
  });
});

describe('footer', () => {
  it('pins the support link to the foot of short pages', () => {
    expect(base).toMatch(/body \{[^}]*min-height: 100dvh[^}]*display: flex[^}]*flex-direction: column/);
    expect(base).toMatch(/\.site-footer \{[^}]*margin: auto auto 0/);
  });

  it('keeps the text column as wide as before (padding outside the 40rem)', () => {
    expect(base).toMatch(/body > \* \{ width: calc\(100% - 2rem\); \}/);
    expect(base).not.toMatch(/box-sizing: border-box/);
  });
});
