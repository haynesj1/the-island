// The one place that knows which image service is used (a FLUX model through its maker's API, Jordan's choice in #44).
// Changing service later means changing this file only. The key comes from the environment (IMAGE_API_KEY); agents never handle it.
// The request shape (create a job, poll it, download the result) follows the maker's API reference for FLUX.2 [pro]
// (docs.bfl.ai, read 12 Dec 2026); check it again when the model in scripts/pipeline.config.json changes.
// FLUX.2 [pro] rewrites the prompt unless `disable_pup` is true; the fixed prompt frame and seed need it used as written.

// A job that is still being made: the current names, then the two older ones.
const WAITING = ['Pending', 'Reasoning', 'Generating', 'Queued', 'Processing'];

/** The image service adapter: `generate({ prompt, seed })` returns `{ png: Buffer, costUsd }`. An optional `reference` (PNG Buffer) is sent as the input picture, so a place stays recognisable. */
export function fluxAdapter(image, apiKey, { fetchImpl = fetch, sleep = (ms) => new Promise((r) => globalThis.setTimeout(r, ms)), maxPolls = 60 } = {}) {
  if (!apiKey) throw new Error('IMAGE_API_KEY is not set in the environment');
  return {
    /** @param {{ prompt: string, seed: number, reference?: Buffer | null }} args */
    async generate({ prompt, seed, reference }) {
      const create = await fetchImpl(`${image.baseUrl}/v1/${image.model}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-key': apiKey },
        body: JSON.stringify({ prompt, seed, width: image.width, height: image.height, output_format: 'png', safety_tolerance: 2, disable_pup: true, ...(reference ? { input_image: reference.toString('base64') } : {}) }),
      });
      if (!create.ok) throw new Error(`image service returned ${create.status}`);
      const job = await create.json();
      for (let i = 0; i < maxPolls; i++) {
        const poll = await fetchImpl(job.polling_url ?? `${image.baseUrl}/v1/get_result?id=${encodeURIComponent(job.id)}`, { headers: { 'x-key': apiKey } });
        if (!poll.ok) throw new Error(`image service returned ${poll.status} while waiting`);
        const r = await poll.json();
        if (r.status === 'Ready') {
          const img = await fetchImpl(r.result.sample);
          if (!img.ok) throw new Error(`image download returned ${img.status}`);
          return { png: Buffer.from(await img.arrayBuffer()), costUsd: image.pricePerImageUsd };
        }
        if (!WAITING.includes(r.status)) throw new Error(`image service reported ${r.status}`);
        await sleep(1500);
      }
      throw new Error('image service did not finish in time');
    },
  };
}

/** Checks an image with a vision model: no faces, no banned imagery. Returns `{ ok, reasons, costUsd }`. */
export function visionChecker(image, apiKey, model, { fetchImpl = fetch } = {}) {
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is not set in the environment');
  return {
    async check({ png, rules }) {
      const res = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'x-api-key': apiKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({
          model,
          // The model thinks before it answers and the thinking counts toward this limit, so the limit is sized for both.
          max_tokens: image.checkerMaxOutputTokens,
          output_config: { effort: 'low' },
          messages: [{ role: 'user', content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: png.toString('base64') } },
            { type: 'text', text: `${rules}\n\nReply with JSON only: {"ok": true|false, "reasons": ["..."]}. ok is false if any rule is broken.` },
          ] }],
        }),
      });
      if (!res.ok) throw new Error(`image check failed: ${res.status}`);
      const j = await res.json();
      // A reply cut off at the limit is a fault in the check, not in the picture: stop, so no picture is made again (and paid for) because of it.
      if (j.stop_reason === 'max_tokens') throw new Error(`image check was cut off at ${image.checkerMaxOutputTokens} output tokens before it answered; raise image.checkerMaxOutputTokens`);
      const text = j.content.map((c) => c.text ?? '').join('');
      const m = /\{[\s\S]*\}/.exec(text);
      let v;
      try { v = JSON.parse(m?.[0] ?? ''); } catch { v = { ok: false, reasons: [`the check did not give a readable answer (stop reason: ${j.stop_reason ?? 'not given'})`] }; }
      const p = image.checkerPricing;
      const costUsd = (j.usage.input_tokens * p.inputPerMTokUsd + j.usage.output_tokens * p.outputPerMTokUsd) / 1e6;
      return { ok: v.ok === true, reasons: Array.isArray(v.reasons) ? v.reasons.map(String) : [], costUsd };
    },
  };
}
