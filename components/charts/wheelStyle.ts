import type { AspectKind } from '@/lib/astro/types';

// Deliberately bold, saturated hues independent of the app's usual muted
// parchment theme vars -- shared by WesternWheel (the real birth chart) and
// NowZodiacWheel (the "right now" widget) so both wheels use an identical
// visual language.
export const ASPECT_COLOR: Record<AspectKind, string> = {
  trine:       '#5fae7a',
  sextile:     '#5fae7a',
  conjunction: '#9a9a9a',
  opposition:  '#d6554a',
  square:      '#d6554a',
  quincunx:    '#c9a44c',
};

// One vivid hue per zodiac sign, evenly spaced around the color wheel.
export function signColor(i: number): string {
  return `hsl(${i * 30}, 62%, 38%)`;
}
