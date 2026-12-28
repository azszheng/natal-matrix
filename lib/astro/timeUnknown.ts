import type { BirthInput, BodyId, BodyPosition, NatalChart, ResolvedBirth, SignId } from './types';
import { SIGNS } from './types';

// Charts with an unknown birth time are calculated for noon local time.
// Anything that depends on the exact moment is left out: the angles, houses
// and the points built from them, the Moon's degree, and any sign or aspect
// that changes during the birth day.

/** Points that only exist with a birth time. */
export const TIME_BODIES: BodyId[] = ['asc', 'mc', 'vertex', 'partOfFortune'];

export type TimeUnknownInfo = {
  /** Bodies whose sign changes during the birth day, with the signs they pass through. */
  signRange: Partial<Record<BodyId, SignId[]>>;
};

export const isTimeUnknown = (chart: Pick<NatalChart, 'input'>) => !!chart.input.timeUnknown;
export const isTimeBody = (id: string) => (TIME_BODIES as string[]).includes(id);

/** How far a body can be from its noon position at any moment of the birth day (0 when the time is known). */
export function dayDrift(chart: NatalChart, body: BodyPosition): number {
  if (!isTimeUnknown(chart)) return 0;
  // Noon is at most 13 hours from either end of the local day, clock changes
  // included. With no birthplace, a date somewhere on Earth starts up to 26
  // hours before noon UTC (UTC+14) and ends 24 hours after it (UTC-12).
  return Math.abs(body.speedLongitude) * (chart.input.placeUnknown ? 1.12 : 0.55);
}

/** Birth details for a chart with neither a time nor a place: noon UTC on the birth date. */
export function birthWithoutPlace(input: BirthInput): ResolvedBirth {
  const utc = `${input.date}T12:00:00.000Z`;
  return {
    ...input, time: '12:00', timeUnknown: true, placeUnknown: true,
    city: '', region: '', country: '', lat: 0, lng: 0, timezone: 'UTC', utc,
    julianDayUT: 2451545.0 + (Date.parse(utc) - Date.parse('2000-01-01T12:00:00Z')) / 86400000,
  };
}

/** Birthplace as text, for headers and AI prompts. */
export const placeText = (input: BirthInput) =>
  (input.placeUnknown ? 'birthplace unknown' : [input.city, input.region, input.country].filter(Boolean).join(', '));

/** Sign of a body as text; both signs when it changes during an unknown-time birth day. */
export function signText(chart: NatalChart, id: BodyId): string {
  const signs = chart.western.timeUnknown?.signRange[id] ?? [chart.western.bodies[id].sign];
  return signs.map(cap).join(' or ');
}

/**
 * The chart with everything that needs a birth time taken out: angles, house
 * numbers (set to 0) and bodies whose sign changes that day. Charts with a
 * known time come back unchanged.
 */
export function withoutTimeParts(chart: NatalChart): NatalChart {
  if (!isTimeUnknown(chart)) return chart;
  const range = chart.western.timeUnknown?.signRange ?? {};
  const bodies = Object.fromEntries(
    Object.entries(chart.western.bodies)
      .filter(([id]) => !isTimeBody(id) && !range[id as BodyId])
      .map(([id, b]) => [id, { ...b, house: 0 }]),
  ) as NatalChart['western']['bodies'];
  return { ...chart, western: { ...chart.western, bodies } };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** One line describing what an unknown birth time leaves out. */
export function timeUnknownSummary(chart: NatalChart): string {
  const range = chart.western.timeUnknown?.signRange ?? {};
  const moving = Object.entries(range)
    .filter(([id]) => !isTimeBody(id))
    .map(([id, signs]) => `${id === 'trueNode' ? 'North Node' : cap(id)} is in ${signs!.map(cap).join(' or ')}`);
  return [
    chart.input.placeUnknown
      ? 'Birth time and birthplace unknown, so this chart is set for noon UTC. The rising sign, Midheaven and houses are left out, along with the Moon’s exact degree and any aspect that isn’t certain for that date everywhere in the world. Other positions can be about a degree or two off. Adding a birth city narrows this down, especially for the Moon.'
      : 'Birth time unknown, so this chart is set for noon. The rising sign, Midheaven and houses are left out, along with the Moon’s exact degree and any aspect that changes during the day.',
    moving.length ? `${chart.input.placeUnknown ? 'Not certain from the date alone' : 'The day’s sign changes'}: ${moving.join('; ')}.` : '',
  ].filter(Boolean).join(' ');
}

const TIME_LINE = /\b(asc|ascendant|rising|mc|midheaven|ic|dsc|descendant|imum coeli|house|houses|cusp|cusps|h\d{1,2}|angular|succedent|cadent|part of fortune|partoffortune|vertex|lagna|bhava|sect|day chart|night chart|diurnal|nocturnal)\b/i;

/**
 * Chart text for an AI reading of a chart whose birth time is unknown:
 * drops every line that relies on the time and adds a note saying so.
 */
/** Removes every line of a prompt that refers to houses, angles or anything else needing the time. */
export function stripTimeLines(text: string): string {
  return text.split('\n')
    .map(l => l.replace(/\s*(·\s*)?\bH\d{1,2}\b/g, ''))
    .filter(l => !TIME_LINE.test(l))
    .join('\n');
}

export function timeFreeContext(text: string, chart: NatalChart): string {
  const range = chart.western.timeUnknown?.signRange ?? {};
  const lines = stripTimeLines(text).split('\n')
    .map(l => /^\s*birth:/i.test(l) ? l.replace(/\b12:00\b/, '(time unknown)') : l)
    // The Moon moves about 13° a day: give its sign, not its degree.
    .map(l => /\bmoon\b/i.test(l) ? l.replace(/(\b[a-z]+)\s+\d+(\.\d+)?°/i, (m, sign) => SIGNS.includes(sign.toLowerCase() as SignId) ? sign : m) : l)
    // Signs that change during the day are given as a range.
    .map(l => {
      for (const [id, signs] of Object.entries(range)) {
        if (new RegExp(`^\\s*${id}\\s*:`, 'i').test(l)) return `  ${id}: ${signs!.join(' or ')} (changes sign during the birth day)`;
      }
      return l;
    });
  return [
    `BIRTH TIME UNKNOWN: this chart was calculated for noon ${chart.input.placeUnknown ? 'UTC, because the birthplace is unknown too' : 'local time'}. There is no rising sign, Midheaven, houses, house rulers, Part of Fortune, Vertex or chart sect.`,
    'Do not mention or rely on any of these, or on the Moon’s exact degree, even if the request asks about them; read the chart from planets, signs and aspects only, and say once, briefly, that a birth time would add the rest.',
    '',
    ...lines,
  ].join('\n');
}
