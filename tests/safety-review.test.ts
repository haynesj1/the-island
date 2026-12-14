import { afterEach, describe, expect, it, vi } from 'vitest';
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CostCapError, anthropicProvider } from '../scripts/generate-script.mjs';
import { formatPrBody, formatReview, main, reviewScript } from '../scripts/safety-review.mjs';

const config = JSON.parse(readFileSync('scripts/pipeline.config.json', 'utf8'));
const guardrails = readFileSync('docs/script-guardrails.md', 'utf8');
const text = readFileSync('tests/fixtures/scripts/pass.md', 'utf8');
const fake = (reply: string) => {
  const calls: { stage: string; system: string; prompt: string }[] = [];
  return { calls, async complete(c: { stage: string; system: string; prompt: string }) { calls.push(c); return { text: reply, inputTokens: 1000, outputTokens: 100 }; } };
};

describe('reviewScript', () => {
  it('passes only on an exact PASS and sends the guardrails and script to a separate stage', async () => {
    const p = fake(' PASS\n');
    const r = await reviewScript({ text, guardrails, provider: p, config });
    expect(r.pass).toBe(true);
    expect(p.calls[0].stage).toBe('safety');
    expect(p.calls[0].prompt).toContain('# Script guardrails');
    expect(p.calls[0].prompt).toContain(text.slice(-40));
    expect(r.spentUsd).toBeGreaterThan(0);
  });

  it('turns each line of any other reply into a finding', async () => {
    const r = await reviewScript({ text, guardrails, provider: fake('- Imagery: "dark water"\n- Claims: "reduce anxiety"'), config });
    expect(r.pass).toBe(false);
    expect(r.findings).toEqual(['Imagery: "dark water"', 'Claims: "reduce anxiety"']);
  });

  it('never reads an empty or chatty reply as clear', async () => {
    expect((await reviewScript({ text, guardrails, provider: fake(''), config })).pass).toBe(false);
    expect((await reviewScript({ text, guardrails, provider: fake('Looks fine to me'), config })).pass).toBe(false);
  });

  it('stops before the call when the weekly cap is spent', async () => {
    const p = fake('PASS');
    await expect(reviewScript({ text, guardrails, provider: p, config, spentUsd: 5 })).rejects.toBeInstanceOf(CostCapError);
    expect(p.calls).toHaveLength(0);
  });
});

// The reply shape behind issue #101: the model (adaptive thinking on by default) spent the whole
// max_tokens on a thinking block, so the response held no text block and stopped at max_tokens.
describe('reading the model reply (#101)', () => {
  afterEach(() => vi.unstubAllGlobals());
  const reply = (body: object) => {
    const sent: { max_tokens: number }[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      sent.push(JSON.parse(init.body));
      return { ok: true, status: 200, json: async () => body };
    });
    return sent;
  };
  const provider = () => anthropicProvider(config, { ANTHROPIC_API_KEY: 'test' });

  it('says the review did not finish when only a thinking block came back at max_tokens', async () => {
    reply({ content: [{ type: 'thinking', thinking: '', signature: 'sig' }], stop_reason: 'max_tokens', usage: { input_tokens: 2400, output_tokens: 1500 } });
    const r = await reviewScript({ text, guardrails, provider: provider(), config });
    expect(r.pass).toBe(false);
    expect(r.findings).toEqual(['The reviewer did not finish (stop reason: max_tokens); treat as not reviewed.']);
  });

  it('reads the text block after a thinking block', async () => {
    reply({ content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: 'PASS' }], stop_reason: 'end_turn', usage: { input_tokens: 2400, output_tokens: 900 } });
    expect((await reviewScript({ text, guardrails, provider: provider(), config })).pass).toBe(true);
    reply({ content: [{ type: 'thinking', thinking: '', signature: 'sig' }, { type: 'text', text: '- Imagery: "dark cave"' }], stop_reason: 'end_turn', usage: { input_tokens: 2400, output_tokens: 900 } });
    expect((await reviewScript({ text, guardrails, provider: provider(), config })).findings).toEqual(['Imagery: "dark cave"']);
  });

  it('never passes a reply that was cut short or refused, even one reading PASS', async () => {
    reply({ content: [{ type: 'text', text: 'PASS' }], stop_reason: 'max_tokens', usage: { input_tokens: 10, output_tokens: 10 } });
    expect((await reviewScript({ text, guardrails, provider: provider(), config })).pass).toBe(false);
    reply({ content: [], stop_reason: 'refusal', usage: { input_tokens: 10, output_tokens: 0 } });
    const r = await reviewScript({ text, guardrails, provider: provider(), config });
    expect(r.pass).toBe(false);
    expect(r.findings[0]).toMatch(/stop reason: refusal/);
  });

  it('gives thinking room: the safety stage asks for far more than the old 1500 tokens', async () => {
    const sent = reply({ content: [{ type: 'text', text: 'PASS' }], stop_reason: 'end_turn', usage: { input_tokens: 10, output_tokens: 10 } });
    await reviewScript({ text, guardrails, provider: provider(), config });
    expect(sent[0].max_tokens).toBeGreaterThanOrEqual(8000);
  });
});

describe('PR text', () => {
  const session = { day: 8, theme: 'The Cove' };
  it('lists findings in the review and body, and states the owner step', () => {
    const review = { pass: false, findings: ['Imagery: "cave"'], spentUsd: 0.5 };
    expect(formatReview(review)).toMatch(/1 finding\(s\)[\s\S]*- Imagery: "cave"/);
    const body = formatPrBody({ session, revisions: 2, spentUsd: 0.5, review });
    expect(body).toMatch(/content\/sessions\/008\/script\.md/);
    expect(body).toMatch(/1 finding\(s\)/);
    expect(body).toMatch(/Nothing is voiced or published until Jordan/);
  });
  it('says clear when there are no findings', () => {
    const review = { pass: true, findings: [], spentUsd: 0.2 };
    expect(formatReview(review)).toMatch(/no findings/);
    expect(formatPrBody({ session, revisions: 0, spentUsd: 0.2, review })).toMatch(/Model safety review: no findings/);
  });
});

describe('main', () => {
  it('writes the body and review files from a faked model', async () => {
    const root = mkdtempSync(join(tmpdir(), 'rev-'));
    mkdirSync(join(root, '001'));
    writeFileSync(join(root, '001', 'script.md'), text);
    const body = join(root, 'body.md');
    const rev = join(root, 'review.md');
    expect(await main(['--day', '1', '--body-out', body, '--review-out', rev], fake('- Language: "relax now"'), root)).toBe(0);
    expect(readFileSync(rev, 'utf8')).toMatch(/relax now/);
    expect(readFileSync(body, 'utf8')).toMatch(/day 1/);
  });
});
