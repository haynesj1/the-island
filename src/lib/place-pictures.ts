import data from '../../content/places.json';
import type { PictureData } from './sessions';

interface PlaceWithImage { id: string; image?: { src?: string; alt?: string } }

/** Pictures of the places that have one (`image` in content/places.json, added when Jordan approves them), by place id. */
export function placePictures(places: PlaceWithImage[] = data.places as PlaceWithImage[]): Record<string, PictureData> {
  const out: Record<string, PictureData> = {};
  for (const p of places) if (p.image?.src && p.image.alt) out[p.id] = { src: p.image.src, alt: p.image.alt };
  return out;
}
