import type { BodyId } from '@/lib/astro/types';

// Only bodies with a real photographic image in public/assets/planets are
// covered here -- no nodes, no lilith/part-of-fortune (not photographable
// points, just calculated positions). Shared by NowZodiacWheel (the pre-cast
// "right now" wheel) and SkyBand (the post-cast birth-time sky), so both
// render the same photos at the same relative sizes.
export const PLANET_IMAGE: Partial<Record<BodyId, string>> = {
  sun:     '/assets/planets/sun.png',
  moon:    '/assets/planets/moon.png',
  mercury: '/assets/planets/mercury.png',
  venus:   '/assets/planets/venus.png',
  mars:    '/assets/planets/mars.png',
  jupiter: '/assets/planets/jupiter.png',
  saturn:  '/assets/planets/saturn.png',
  uranus:  '/assets/planets/uranus.png',
  neptune: '/assets/planets/neptune.png',
  pluto:   '/assets/planets/pluto.png',
  chiron:  '/assets/planets/chiron.png',
};

// Each source photo crops its planet disc to a different size within its own
// frame (Sun and Moon fill theirs edge-to-edge, most others leave a visible
// margin) -- this scales each image up around its own center so the disc
// itself reads as the same size across bodies, independent of how tightly
// each photo happened to be cropped. 1 = used at native crop; Saturn is
// deliberately left smaller so enlarging it doesn't crop the rings off.
export const PLANET_SCALE: Partial<Record<BodyId, number>> = {
  sun:     1,
  moon:    1.02,
  mercury: 1.2,
  venus:   1.2,
  mars:    1.2,
  jupiter: 1.15,
  saturn:  1.3,
  uranus:  1.2,
  neptune: 1.2,
  pluto:   1.0,
  chiron:  1.05,
};
