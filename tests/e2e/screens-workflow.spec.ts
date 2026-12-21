import { expect, test } from '@playwright/test';
import { readFileSync } from 'node:fs';

/**
 * Portfolio-ops decision 0027, build 4 (issue #135): .github/workflows/screens.yml keeps the shape answer 1a
 * set, and stays in step with the pictures run in playwright.config.ts. Reads files only (no browser), so it
 * runs in every e2e run; each broken copy below changes one thing, and the check must find it.
 */

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const WORKFLOW = read('.github/workflows/screens.yml');

type Line = readonly [indent: number, text: string];

/** The problems with a copy of screens.yml, read line by line as London's and Portfolio's checks do; none means the shape holds. */
function workflowProblems(raw: string): string[] {
  const problems: string[] = [];
  const fail = (m: string) => problems.push(m);
  // Lines without comments or blanks, as [indent, text].
  const L: Line[] = raw
    .split('\n')
    .map((l) => l.replace(/(^|\s)#.*$/, '').trimEnd())
    .filter((l) => l.trim() !== '')
    .map((l) => [l.length - l.trimStart().length, l.trim()] as const);
  /** The lines under `key:` at `indent`, up to the next line at that indent or less. */
  const block = (key: string, indent: number, from: Line[] = L): Line[] => {
    const i = from.findIndex(([n, t]) => n === indent && t === `${key}:`);
    if (i < 0) return [];
    const end = from.findIndex(([n], j) => j > i && n <= indent);
    return from.slice(i + 1, end < 0 ? undefined : end);
  };
  const children = (lines: Line[]): string[] => {
    if (!lines.length) return [];
    const top = Math.min(...lines.map(([n]) => n));
    return lines.filter(([n]) => n === top).map(([, t]) => t);
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const text = L.map(([, t]) => t).join('\n');
  const artifactName = /^name: \$\{\{.*'screens-\{0\}'.*'screens' \}\}$/;

  const jobs = children(block('jobs', 0));
  const job = jobs.length === 1 ? block(jobs[0].replace(/:$/, ''), 2, block('jobs', 0)) : [];
  // Each step as its own lines, the first without its `- `.
  const steps: string[][] = [];
  for (const [n, t] of block('steps', 4, job)) {
    if (n === 6 && t.startsWith('- ')) steps.push([t.slice(2)]);
    else steps.at(-1)?.push(t);
  }

  // Started only by hand, with at most one optional string input, used only in the artifact's name.
  if (!same(children(block('on', 0)), ['workflow_dispatch:'])) fail('on: must be workflow_dispatch alone');
  const inputs = block('inputs', 4, block('workflow_dispatch', 2, block('on', 0)));
  const names = children(inputs);
  if (names.length > 1) fail('more than one input');
  if (names.length === 1 && !inputs.some(([, t]) => t === 'type: string')) fail('the input is not a string');
  if (L.some(([, t]) => t.includes('inputs.') && !artifactName.test(t))) fail('an input is used outside the artifact name');

  // Reads the repository and nothing more; no secret and no token anywhere.
  if (!same(children(block('permissions', 0)), ['contents: read'])) fail('permissions must be exactly contents: read');
  if (L.filter(([, t]) => t.startsWith('permissions:')).length !== 1) fail('a second permissions block');
  if (raw.includes('secrets.')) fail('names a secret');
  if (/token/i.test(text)) fail('a token is named');
  if (L.some(([n, t]) => n <= 4 && t === 'env:')) fail('env set for the whole workflow or job');
  if (jobs.length !== 1) fail('one job only');
  if (!job.some(([n, t]) => n === 4 && /^runs-on: ubuntu-/.test(t))) fail('runs-on must be a GitHub-hosted ubuntu runner');

  // A 10-minute limit; a newer start on the same ref cancels the older run.
  const limits = L.filter(([, t]) => t.startsWith('timeout-minutes:')).map(([, t]) => Number(t.split(':')[1]));
  if (!job.some(([n, t]) => n === 4 && t.startsWith('timeout-minutes:'))) fail('the job has no timeout-minutes');
  if (limits.some((m) => !(m > 0 && m <= 10))) fail('timeout-minutes over 10');
  const c = block('concurrency', 0).map(([, t]) => t);
  if (!c.find((t) => t.startsWith('group:'))?.includes('github.ref')) fail('concurrency is not keyed by github.ref');
  if (!c.includes('cancel-in-progress: true')) fail('cancel-in-progress is not true');

  // Exactly these steps, in order: checkout, setup-node 22, npm ci, the pictures spec, one upload.
  const kinds = steps.map((s) => s.find((t) => t.startsWith('uses:') || t.startsWith('run:')) ?? '?');
  const want = [
    'uses: actions/checkout@v4',
    'uses: actions/setup-node@v4',
    'run: npm ci',
    'run: npx playwright test tests/e2e/journey-pictures.spec.ts',
    'uses: actions/upload-artifact@v4',
  ];
  if (!same(kinds, want)) fail(`steps are ${kinds.join(' | ')}`);
  if (steps.some((s) => s.filter((t) => t.startsWith('uses:') || t.startsWith('run:')).length !== 1)) fail('a step both uses and runs');
  const step = (start: string) => steps.filter((s) => s.some((t) => t.startsWith(start)));
  if (!(step('uses: actions/checkout@')[0] ?? []).includes('persist-credentials: false')) fail('checkout keeps credentials');
  if (!(step('uses: actions/setup-node@')[0] ?? []).some((t) => /^node-version: '?22'?$/.test(t))) fail('setup-node is not Node 22');
  // The pictures run: SCREENS=1 and the runner's own Chrome, and nothing else in its environment.
  const run = step('run: npx playwright test')[0] ?? [];
  const env = run.slice(run.indexOf('env:') + 1).filter((t) => !t.startsWith('run:'));
  if (!run.includes('env:') || !same(env, ["SCREENS: '1'", 'PW_CHROMIUM: /usr/bin/google-chrome'])) fail(`the pictures step's env is ${env.join(', ') || 'missing'}`);
  for (const s of steps) {
    for (const t of s) {
      if (t.startsWith('name:')) continue;
      if (/\bgit\s+push\b|\bgh\s|wrangler|deploy|publish|release|\br2\b|\bcurl\b|\bwget\b|playwright\s+install|apt-get|\bsudo\b|ffmpeg/i.test(t)) fail(`forbidden command: ${t}`);
    }
  }

  // One upload of exactly the pictures folder and the results file, always, kept 14 days.
  const uploads = step('uses: actions/upload-artifact@');
  const upload = uploads[0] ?? [];
  if (uploads.length !== 1) fail('not exactly one upload');
  if (!upload.includes('if: always()')) fail('the upload is not if: always()');
  if (!upload.includes('retention-days: 14')) fail('retention-days is not 14');
  if (upload.filter((t) => artifactName.test(t)).length !== 1) fail('the artifact is not named screens or screens-<sha>');
  const at = upload.indexOf('path: |');
  const paths: string[] = [];
  if (at >= 0) for (const t of upload.slice(at + 1)) { if (t.includes(':')) break; paths.push(t); }
  if (!same(paths, ['test-results/screens/', 'test-results/screens-results.json'])) fail(`uploads ${paths.join(', ') || 'no path list'}`);
  return problems;
}

test('screens.yml has the shape of answer 1a', () => {
  expect(workflowProblems(WORKFLOW)).toEqual([]);
});

test('the pictures run writes what screens.yml uploads, and serves on 127.0.0.1 only', () => {
  const config = read('playwright.config.ts');
  expect(config).toContain("outputFile: 'test-results/screens-results.json'");
  expect(config).toContain('astro preview --host 127.0.0.1 --port 4321 --ignore-lock');
  expect(read('tests/e2e/journey-pictures.spec.ts')).toContain("new URL('../../test-results/screens/', import.meta.url)");
});

// Each broken copy changes one thing; the check must find a problem in every one.
const BROKEN: Record<string, [from: string, to: string]> = {
  'a push trigger': ['on:\n  workflow_dispatch:', 'on:\n  push:\n  workflow_dispatch:'],
  'a pull_request trigger': ['on:\n  workflow_dispatch:', 'on:\n  pull_request:\n  workflow_dispatch:'],
  'a schedule': ['on:\n  workflow_dispatch:', "on:\n  schedule:\n    - cron: '0 3 * * *'\n  workflow_dispatch:"],
  'a second input': ['        type: string\n', '        type: string\n      ref:\n        type: string\n'],
  'an input used in a step': ['run: npm ci', 'run: npm ci ${{ inputs.sha }}'],
  'write permission': ['  contents: read', '  contents: write'],
  'an extra permission': ['  contents: read', '  contents: read\n  actions: read'],
  'a job-level permissions block': ['    timeout-minutes: 10\n', '    timeout-minutes: 10\n    permissions:\n      contents: read\n'],
  'a secret': ['PW_CHROMIUM: /usr/bin/google-chrome', 'PW_CHROMIUM: ${{ secrets.CHROME }}'],
  'the run token': ['PW_CHROMIUM: /usr/bin/google-chrome', 'PW_CHROMIUM: /usr/bin/google-chrome\n          GH_TOKEN: ${{ github.token }}'],
  'a job-level env': ['    timeout-minutes: 10\n', '    timeout-minutes: 10\n    env:\n      PUBLIC_SHARE_URL: https://example.com/\n'],
  'credentials kept by checkout': ['persist-credentials: false', 'persist-credentials: true'],
  'a self-hosted runner': ['runs-on: ubuntu-24.04', 'runs-on: self-hosted'],
  'a 15-minute limit': ['timeout-minutes: 10', 'timeout-minutes: 15'],
  'no limit': ['    timeout-minutes: 10\n', ''],
  'no cancel': ['cancel-in-progress: true', 'cancel-in-progress: false'],
  'a group not keyed by ref': ['group: screens-${{ github.ref }}', 'group: screens'],
  'no SCREENS': ["          SCREENS: '1'\n", ''],
  'the full suite': ['run: npx playwright test tests/e2e/journey-pictures.spec.ts', 'run: npx playwright test'],
  'a push step': ['run: npx playwright test tests/e2e/journey-pictures.spec.ts', 'run: npx playwright test tests/e2e/journey-pictures.spec.ts && git push'],
  'a release step': ['run: npm ci', 'run: npm ci && node scripts/release-session.mjs'],
  'a deploy step': ['run: npm ci', 'run: npm ci && npx wrangler pages deploy dist'],
  'a downloaded browser': ['run: npm ci', 'run: npm ci && npx playwright install --with-deps chromium'],
  'ffmpeg': ['run: npm ci', 'run: sudo apt-get install -y ffmpeg && npm ci'],
  'a third-party action': ['      - name: Install\n', '      - uses: someone/action@v1\n\n      - name: Install\n'],
  'Node 20': ["node-version: '22'", "node-version: '20'"],
  'the upload not always': ['        if: always()\n', ''],
  'a 90-day artifact': ['retention-days: 14', 'retention-days: 90'],
  'a fixed artifact name': ["name: ${{ inputs.sha != '' && format('screens-{0}', inputs.sha) || 'screens' }}", 'name: pictures'],
  'an extra upload path': ['            test-results/screens-results.json\n', '            test-results/screens-results.json\n            dist/\n'],
  'the whole results folder': ['            test-results/screens/\n            test-results/screens-results.json\n', '            test-results/\n'],
  'a second upload': ['          retention-days: 14\n', '          retention-days: 14\n\n      - uses: actions/upload-artifact@v4\n        with:\n          name: more\n          path: dist/\n'],
  'a second job': ['jobs:\n', 'jobs:\n  other:\n    runs-on: ubuntu-24.04\n    steps:\n      - run: echo hi\n'],
};

test('the shape check finds a problem in every broken copy', () => {
  for (const [what, [from, to]] of Object.entries(BROKEN)) {
    expect.soft(WORKFLOW.includes(from), `${what}: the text to replace is not in screens.yml`).toBe(true);
    const broken = WORKFLOW.replace(from, to);
    expect.soft(broken, `${what}: the copy is unchanged`).not.toBe(WORKFLOW);
    expect.soft(workflowProblems(broken), `${what}: no problem found`).not.toEqual([]);
  }
});
