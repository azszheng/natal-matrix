import type { NatalChart } from './types';

export type AtmosphericTheme =
  | 'night-clear'
  | 'night-fullmoon'
  | 'night-clouds'
  | 'night-rain'
  | 'day-golden'
  | 'day-clear'
  | 'day-clouds'
  | 'day-rain';

export type BirthAtmosphere = {
  isDaytime: boolean;
  sunAltDeg: number;
  moonPhase: number;
  weatherCategory: 'clear' | 'cloudy' | 'rain' | 'snow' | 'unknown';
  theme: AtmosphericTheme;
};

// Simplified but accurate solar position (good to ~1°)
export function sunAltitudeDeg(lat: number, lon: number, utcMs: number): number {
  const n = utcMs / 86400000 - 10957.5; // days from J2000.0
  const L = (280.46 + 0.9856474 * n) % 360;
  const gRad = ((357.528 + 0.9856003 * n) % 360) * (Math.PI / 180);
  const lambdaRad = (L + 1.915 * Math.sin(gRad) + 0.02 * Math.sin(2 * gRad)) * (Math.PI / 180);
  const epsRad = 23.439 * (Math.PI / 180);
  const dec = Math.asin(Math.sin(epsRad) * Math.sin(lambdaRad));
  const GMST = ((280.46061837 + 360.98564736629 * n) % 360 + 360) % 360;
  const LMST = ((GMST + lon) % 360 + 360) % 360;
  const raDeg = Math.atan2(Math.cos(epsRad) * Math.sin(lambdaRad), Math.cos(lambdaRad)) * (180 / Math.PI);
  const HA = ((LMST - raDeg + 360) % 360) * (Math.PI / 180);
  const latRad = lat * (Math.PI / 180);
  const sinAlt = Math.sin(latRad) * Math.sin(dec) + Math.cos(latRad) * Math.cos(dec) * Math.cos(HA);
  return Math.asin(Math.max(-1, Math.min(1, sinAlt))) * (180 / Math.PI);
}

// Temporarily disabled -- some ERA5/station weather readings have been
// inaccurate. Flip back to true once the accuracy issue is resolved;
// nothing else needs to change. BirthAtmosphere.tsx reads this same flag
// to hide the "Weather" readout while it's off.
export const WEATHER_ENABLED = false;

type WeatherCat = BirthAtmosphere['weatherCategory'];

// WMO defines "trace" precipitation as an amount too small to reliably
// measure — below the standard 0.1-0.2mm gauge resolution, not zero but
// not meaningfully "rain" either. Thresholds below this band (this module
// previously used 0.05mm / 0.01cm) misclassify a stray hundredth-of-a-
// millimeter ERA5 grid-cell average as "Rainy"/"Snow" for a place and
// moment that was, in reality, dry — verified against a real
// trace-precipitation false positive (Phoenix, AZ, monsoon-onset day,
// 0.1mm/hr grid average, no actual rain at that specific point).
//
// Precipitation also needs CLOUD-COVER corroboration before it's trusted:
// ERA5's ~28km grid cell can average in a storm cell that passed nearby but
// not overhead, producing a real (non-trace) precip figure at a point that
// was actually clear. Verified against a real case: Wichita, KS, 1975-10-24
// 03:00Z showed 0.3mm precip with only 17% cloud cover in the same hour --
// the actual station METAR at that hour read CLR (clear, 20SM visibility),
// with the remark "OCNL DSNT LTG IN CB E" (occasional distant lightning in
// a cumulonimbus cell to the east) confirming the storm was nearby, not
// local. Genuine rain essentially always co-occurs with substantial cloud
// cover in the same grid average -- confirmed against Hurricane Harvey's
// Houston landfall (2017-08-26), which shows 100% cloud cover at every hour
// alongside 0.8-5.4mm/hr precip. Requiring cloud cover above a real
// "mostly cloudy" bar before trusting precip/snow filters out the
// smeared-nearby-cell case while still catching genuine rain and snow.
const RAIN_CLOUD_COVER_MIN = 40;

export function categorizeWeather(precip: number, snow: number, cloud: number): WeatherCat {
  if (precip < 0 && snow < 0 && cloud < 0) return 'unknown';
  if (snow   >= 0.1 && cloud >= RAIN_CLOUD_COVER_MIN)  return 'snow';
  if (precip >= 0.2 && cloud >= RAIN_CLOUD_COVER_MIN)  return 'rain';
  if (cloud  > 60)    return 'cloudy';
  return 'clear';
}

// ERA5 reanalysis: global coverage, every point on Earth, 1940-present.
// Requests physical components (precip, cloud_cover, snowfall) which are
// directly available in ERA5 — more reliable than derived weather codes.
async function fetchFromERA5(lat: number, lon: number, dateISO: string, utcHour: number): Promise<WeatherCat> {
  try {
    const url =
      `https://archive-api.open-meteo.com/v1/archive` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&start_date=${dateISO}&end_date=${dateISO}` +
      `&hourly=precipitation,snowfall,cloud_cover` +
      `&models=era5_seamless&timezone=UTC`;
    const res = await fetch(url, { signal: AbortSignal.timeout(10000) });
    if (!res.ok) return 'unknown';
    const data = await res.json() as {
      hourly?: { precipitation?: number[]; snowfall?: number[]; cloud_cover?: number[] };
    };
    const h = data.hourly;
    if (!h) return 'unknown';
    const precip  = h.precipitation?.[utcHour]  ?? -1;
    const snow    = h.snowfall?.[utcHour]        ?? -1;
    const cloud   = h.cloud_cover?.[utcHour]     ?? -1;
    return categorizeWeather(precip, snow, cloud);
  } catch {
    return 'unknown';
  }
}

// NOT independent station observations, despite the name -- omitting
// `models=` from this endpoint returns Open-Meteo's default "best match"
// blend (ERA5-Land mixed with ERA5), still model/reanalysis data, just a
// different blend at finer land resolution than the explicit era5_seamless
// request above. Kept as a fallback because it's a genuinely different
// blend that can succeed where the primary request returns nothing, not
// because it's ground truth.
async function fetchFromStations(lat: number, lon: number, dateISO: string, utcHour: number): Promise<WeatherCat> {
  try {
    const url =
      `https://archive-api.open-meteo.com/v1/archive` +
      `?latitude=${lat.toFixed(4)}&longitude=${lon.toFixed(4)}` +
      `&start_date=${dateISO}&end_date=${dateISO}` +
      `&hourly=weather_code&timezone=UTC`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return 'unknown';
    const data = await res.json() as { hourly?: { weather_code?: number[] } };
    const code = data.hourly?.weather_code?.[utcHour] ?? -1;
    if (code < 0)   return 'unknown';
    if (code === 0) return 'clear';
    if (code <= 48) return 'cloudy';
    if (code <= 67) return 'rain';
    if (code <= 77) return 'snow';
    if (code <= 82) return 'rain';
    if (code <= 86) return 'snow';
    return 'rain';
  } catch {
    return 'unknown';
  }
}

async function fetchWeatherCategory(lat: number, lon: number, dateISO: string, utcHour: number): Promise<WeatherCat> {
  const birthMs = new Date(dateISO + 'T12:00:00Z').getTime();
  const minMs   = new Date('1940-01-01').getTime();
  const maxMs   = Date.now() - 5 * 86400000; // ERA5 lags ~5 days
  if (birthMs < minMs || birthMs > maxMs) return 'unknown';

  // ERA5 is the primary source — global coverage, no station gaps.
  const era5 = await fetchFromERA5(lat, lon, dateISO, utcHour);
  if (era5 !== 'unknown') return era5;

  // Station observations as fallback (better precision where available).
  return fetchFromStations(lat, lon, dateISO, utcHour);
}

function selectTheme(
  isDaytime: boolean,
  sunAlt: number,
  moonPhase: number,
  weather: BirthAtmosphere['weatherCategory'],
): AtmosphericTheme {
  // Golden hour / twilight zone (sun within 6° of horizon either side)
  if (sunAlt >= -6 && sunAlt <= 6) return 'day-golden';

  if (isDaytime) {
    if (weather === 'rain' || weather === 'snow') return 'day-rain';
    if (weather === 'cloudy') return 'day-clouds';
    return 'day-clear';
  }

  // Nighttime
  if (weather === 'rain' || weather === 'snow') return 'night-rain';
  if (weather === 'cloudy') return 'night-clouds';
  if (moonPhase >= 150 && moonPhase <= 210) return 'night-fullmoon';
  return 'night-clear';
}

export async function computeAtmosphere(chart: NatalChart): Promise<BirthAtmosphere> {
  const { lat, lng, utc } = chart.input;
  const utcMs   = new Date(utc).getTime();
  const utcHour = new Date(utc).getUTCHours();
  // The weather archive is indexed by UTC calendar date + UTC hour, so the
  // date queried must be the UTC date of the birth instant -- NOT
  // chart.input.date, which is the LOCAL birth date. For any birth time
  // where the local date and UTC date fall on different calendar days
  // (anyone born in the hours around local midnight, in effectively any
  // timezone with a nonzero UTC offset -- a large fraction of all births),
  // using the local date here fetched an entirely different day's weather,
  // silently off by one calendar day.
  const utcDateISO = new Date(utc).toISOString().slice(0, 10);

  // No birthplace: a plain midday sky, with no weather to look up.
  const noPlace  = !!chart.input.placeUnknown;
  const sunAlt   = noPlace ? 45 : sunAltitudeDeg(lat, lng, utcMs);
  const isDaytime = sunAlt > -0.833; // standard civil definition

  const sunLon  = chart.western.bodies.sun?.longitude  ?? 0;
  const moonLon = chart.western.bodies.moon?.longitude ?? 0;
  const moonPhase = ((moonLon - sunLon) % 360 + 360) % 360;

  const weatherCategory = WEATHER_ENABLED && !noPlace
    ? await fetchWeatherCategory(lat, lng, utcDateISO, utcHour)
    : 'unknown';

  const theme = selectTheme(isDaytime, sunAlt, moonPhase, weatherCategory);

  return { isDaytime, sunAltDeg: sunAlt, moonPhase, weatherCategory, theme };
}
