import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { isReleased, parseScript } from '../src/lib/sessions';

// Every released session's page must carry a transcript (accessible-calm).
describe('released sessions have a transcript', () => {
  const root = 'content/sessions';
  const slugs = readdirSync(root, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
  for (const slug of slugs) {
    const parsed = parseScript(readFileSync(join(root, slug, 'script.md'), 'utf8'));
    if (!isReleased(parsed.meta)) continue;
    it(`session ${slug}`, () => {
      expect(parsed.transcript.length).toBeGreaterThan(0);
    });
  }
  it('the check itself rejects an empty transcript', () => {
    const t = parseScript('---\nreleased: true\n---\n# Title\n').transcript;
    expect(t.length).toBe(0);
  });
});
