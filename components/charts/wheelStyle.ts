import type { AspectKind } from '@/lib/astro/types';

// Folio inks for aspect lines: vellum for the easy aspects, vermilion for the
// hard ones, dim vellum for conjunctions, gold for the quincunx. Lapis stays
// in the sky frieze only. Shared by
// WesternWheel and NowZodiacWheel so both wheels draw in one hand.
export const ASPECT_COLOR: Record<AspectKind, string> = {
  trine:       '#e9dcc0',
  sextile:     '#e9dcc0',
  conjunction: '#8f8068',
  opposition:  '#e0745c',
  square:      '#e0745c',
  quincunx:    '#c9a14a',
};

// The sign ring is ink, not a rainbow: alternate signs carry a faint gilt
// wash so the twelve divisions read without colour-coding.
export function signColor(i: number): string {
  return i % 2 === 0 ? '#1b1510' : '#211a13';
}
