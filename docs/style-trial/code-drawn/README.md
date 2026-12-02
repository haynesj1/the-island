# Style trial: drawn in code

A fourth candidate, "B drawn in code": flat illustrations written by hand as SVG, shown beside the image-service samples (#46). Nothing here is published to the app. Every picture is drawn in code by an AI model.

| The Cove | The Path from the Cove | The Harbour |
| --- | --- | --- |
| ![The Cove at sunset, drawn in code](the-cove.svg) | ![The Path from the Cove, drawn in code](path-from-the-cove.svg) | ![The Harbour, drawn in code](the-harbour.svg) |

Home screen mock at 375 px, using the same five colours (`palette.json`):

![Home screen mock, drawn in code](home-mock.svg)

## What this approach gives
Exact palette consistency, no key, no cost per image, files of a few KB, and pictures that work offline.

## What it cannot do
Painterly looks. Style A (soft watercolour) and style C (gentle painted light) need soft edges, washes and depth that simple vector shapes do not give. This is style B only, and it will always look like cut paper.

## What a full set would involve
16 place pictures drawn once and checked against the world bible, plus one session picture a week drawn by the pipeline's model step, each checked by the guardrails and the palette test before it is kept.

## Rules these pictures follow
Five colours only (and tints made by opacity); no pure white or black; no people, deep water, storms, caves, darkness or cliff edges; daylight or soft light; a visible way out. Checked by `tests/code-drawn.test.ts`.
