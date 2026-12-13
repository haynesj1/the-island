export const TAGLINE = 'Short guided escapes to a calm island. Relaxation practice, not therapy.';
export const SITE_NAME = 'The Island';

/** The not-while-driving notice. It belongs to the app's description only, never to session audio or session pages. */
export const ATTENTION_NOTICE = 'Not for use while driving or doing anything that needs your full attention.';
/** The app's description: tagline plus the notice. Used by the home page and the web manifest. */
export const APP_DESCRIPTION = `${TAGLINE} ${ATTENTION_NOTICE}`;

/** Words the claims rules forbid in public copy (docs/script-guardrails.md § Claims). */
export const FORBIDDEN_CLAIMS = [
  'treat',
  'cure',
  'reduce anxiety',
  'cbt',
  'clinically proven',
];
