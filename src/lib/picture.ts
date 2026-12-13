// The shape every picture on a screen has (specs/visual-style.md, "Pictures on screens"): a reserved aspect ratio so the
// page does not jump, lazy loading, alt text, and the "AI-generated" credit. The size matches `image` in scripts/pipeline.config.json.
export const PICTURE_WIDTH = 1024;
export const PICTURE_HEIGHT = 768;
export const PICTURE_CREDIT = 'AI-generated image';

export interface PictureInput { src: string; alt: string }

export function pictureProps({ src, alt }: PictureInput) {
  if (!src.trim()) throw new Error('A picture needs a src.');
  if (!alt.trim()) throw new Error(`The picture ${src} needs alt text.`);
  return {
    src,
    alt: alt.trim(),
    width: PICTURE_WIDTH,
    height: PICTURE_HEIGHT,
    aspectRatio: `${PICTURE_WIDTH} / ${PICTURE_HEIGHT}`,
    loading: 'lazy' as const,
    decoding: 'async' as const,
    credit: PICTURE_CREDIT,
  };
}
