import data from '../../content/places.json';
import { assertSameOriginPicture, type PictureData } from './sessions';

interface PlaceWithImage { id: string; image?: { src?: string; alt?: string } }

/** Pictures of the places that have one (`image` in content/places.json, added when Jordan approves them), by place id. Each file must be a same-origin path. */
export function placePictures(places: PlaceWithImage[] = data.places as PlaceWithImage[]): Record<string, PictureData> {
  const out: Record<string, PictureData> = {};
  for (const p of places) {
    if (!p.image?.src || !p.image.alt) continue;
    assertSameOriginPicture(p.image.src, `place ${p.id} in content/places.json`);
    out[p.id] = { src: p.image.src, alt: p.image.alt };
  }
  return out;
}
