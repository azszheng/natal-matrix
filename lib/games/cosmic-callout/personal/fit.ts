import { chartFeatures, type StableChart } from './types';

// How well a card's astrological inspiration fits a given player's real chart.
//
// Each feature a card cites ("Venus in Leo", "Moon square Saturn",
// "Fire emphasis (5 of 10 planets)") is compared with the player's own stable
// chart:
//   strong   the player has the same placement, aspect or pattern
//   partial  something close: the same planet in a sign of the same element,
//            the same two planets in an aspect of the same family, a pattern
//            of the same kind
//   none     neither
//   (skipped) the feature can't fairly be compared: generational placements
//            that people of the same age share, or something the player's
//            chart doesn't include (e.g. their Moon sign is uncertain)
// A card fits strongly when at least half its comparable features match
// strongly, partly when any feature matches at all.

export type Fit = 'strong' | 'partial' | 'none';

const SIGNS = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
const ELEMENT = (sign: string) => ['Fire', 'Earth', 'Air', 'Water'][SIGNS.indexOf(sign) % 4];
/** Slow planets whose signs (and mutual aspects) are shared by everyone born within years of each other. */
const GENERATIONAL = new Set(['Uranus', 'Neptune', 'Pluto']);
const FAMILY: Record<string, string> = { conjunct: 'conjunction', opposite: 'hard', square: 'hard', trine: 'soft', sextile: 'soft' };

const strip = (f: string) => f.replace(/\s*\(.*\)$/, '').trim();

type Parsed =
  | { kind: 'sign'; body: string; sign: string }
  | { kind: 'house'; body: string; house: string }
  | { kind: 'aspect'; a: string; b: string; type: string }
  | { kind: 'emphasis'; what: string }
  | { kind: 'stellium'; sign: string }
  | { kind: 'shape'; shape: string; text: string }
  | { kind: 'other'; text: string };

export function parseFeature(feature: string): Parsed {
  const f = strip(feature);
  let m = f.match(/^(\w+) in the (\d+)\w\w house$/);
  if (m) return { kind: 'house', body: m[1], house: m[2] };
  m = f.match(/^(\w+) in (\w+)$/);
  if (m && SIGNS.includes(m[2])) return { kind: 'sign', body: m[1], sign: m[2] };
  m = f.match(/^(\w+) (conjunct|opposite|square|trine|sextile) (\w+)$/);
  if (m) { const [a, b] = [m[1], m[3]].sort(); return { kind: 'aspect', a, b, type: m[2] }; }
  m = f.match(/^(\w+) stellium$/);
  if (m) return { kind: 'stellium', sign: m[1] };
  m = f.match(/^(\w+) emphasis$/);
  if (m) return { kind: 'emphasis', what: m[1] };
  m = f.match(/^(T-square|Grand trine)/);
  if (m) return { kind: 'shape', shape: m[1], text: feature.trim() };
  return { kind: 'other', text: f };
}

/** Compares one feature with a chart; null when it can't fairly be compared. */
export function featureFit(feature: string, chart: StableChart): Fit | null {
  const p = parseFeature(feature);
  const mine = chartFeatures(chart).map(parseFeature);
  switch (p.kind) {
    case 'sign': {
      if (GENERATIONAL.has(p.body)) return null;
      const same = mine.find(x => x.kind === 'sign' && x.body === p.body) as { sign: string } | undefined;
      if (!same) return null; // the player's chart doesn't settle this body's sign
      if (same.sign === p.sign) return 'strong';
      return ELEMENT(same.sign) === ELEMENT(p.sign) ? 'partial' : 'none';
    }
    case 'house': {
      if (!chart.houses.length) return null;
      return mine.some(x => x.kind === 'house' && x.body === p.body && x.house === p.house) ? 'strong' : 'none';
    }
    case 'aspect': {
      if (GENERATIONAL.has(p.a) && GENERATIONAL.has(p.b)) return null;
      const pair = mine.filter(x => x.kind === 'aspect' && x.a === p.a && x.b === p.b) as { type: string }[];
      if (pair.some(x => x.type === p.type)) return 'strong';
      return pair.some(x => FAMILY[x.type] === FAMILY[p.type]) ? 'partial' : 'none';
    }
    case 'stellium': {
      if (mine.some(x => x.kind === 'stellium' && x.sign === p.sign)) return 'strong';
      const inSign = mine.filter(x => x.kind === 'sign' && x.sign === p.sign && !GENERATIONAL.has(x.body)).length;
      return inSign >= 2 ? 'partial' : 'none';
    }
    case 'emphasis':
      return mine.some(x => x.kind === 'emphasis' && x.what === p.what) ? 'strong' : 'none';
    case 'shape': {
      if (mine.some(x => x.kind === 'shape' && x.text === p.text)) return 'strong';
      return mine.some(x => x.kind === 'shape' && x.shape === p.shape) ? 'partial' : 'none';
    }
    default:
      return mine.some(x => x.kind === 'other' && x.text === p.text) ? 'strong' : null;
  }
}

/** A card's overall fit to a chart; null when none of its features can be compared. */
export function cardFit(inspiration: string[], chart: StableChart): Fit | null {
  const fits = inspiration.map(f => featureFit(f, chart)).filter((x): x is Fit => x !== null);
  if (!fits.length) return null;
  const strong = fits.filter(f => f === 'strong').length;
  if (strong * 2 >= fits.length) return 'strong';
  return fits.some(f => f !== 'none') ? 'partial' : 'none';
}
