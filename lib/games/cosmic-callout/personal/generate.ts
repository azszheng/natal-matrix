import type { Polarity } from '../types';
import { shuffle, type Rng } from '../rules';
import { chartFeatures, type PersonalCard, type StableChart } from './types';

// Writes a personalized deck from the stable parts of consenting players'
// charts. Server-only.
//
// Privacy: the AI sees anonymous letters (A, B, C…, freshly shuffled for each
// generation so they don't follow join order) and chart features. It never
// sees nicknames, birth dates, times or places.
//
// Balance is planned here rather than left to the model: every card is a
// "slot" with a fixed source (one player, or occasionally two) and a fixed
// polarity. Slots go round-robin across players and alternate light/shadow,
// so each player is represented about equally and the deck is half light,
// half shadow. The deck is written in parallel chunks, each with its own
// theme, so a 48-card deck takes about as long as a 12-card one and themes
// don't repeat; failed slots get one retry.

export type DeckPlayer = { id: string; chart: StableChart };

export type Slot = { slot: number; sources: string[]; polarity: Polarity };

export type RawCard = {
  slot: number;
  prompt: string;
  trait: string;
  polarity: string;
  inspiration: string[];
  explanation: string;
  sources: string[];
};

/** Sends one request; returns the model's cards. Injected so tests needn't call the network. */
export type DeckCaller = (req: { instructions: string; input: string }) => Promise<RawCard[]>;

export const CHUNK = 12;
/** Fewest charts before some cards are written from two charts together. */
export const BLEND_MIN_CHARTS = 4;
export const THEMES = [
  'friendship, group chats and social life',
  'love, crushes, dating and family',
  'work, school, money and ambition',
  'home life, habits, travel and everyday quirks',
];

export class DeckError extends Error {
  constructor(message: string, public problems: string[] = []) { super(message); }
}

/** Plans who each card is about and whether it is light or shadow. */
export function planSlots(anonIds: string[], size: number, rng: Rng): Slot[] {
  if (anonIds.length === 0) throw new DeckError('No charts to write from.');
  const ids = shuffle(anonIds, rng);
  const slots: Slot[] = [];
  let next = 0;
  const startLight = rng() < 0.5;
  for (let i = 0; i < size; i++) {
    const polarity: Polarity = (i % 2 === 0) === startLight ? 'light' : 'shadow';
    // With 4+ charts, about one card in six blends two people's charts. In
    // smaller groups a shared card leaves the vote little to decide.
    if (ids.length >= BLEND_MIN_CHARTS && i % 6 === 5) {
      const a = ids[next % ids.length], b = ids[(next + 1) % ids.length];
      slots.push({ slot: i + 1, sources: [a, b], polarity });
      next += 2;
    } else {
      slots.push({ slot: i + 1, sources: [ids[next % ids.length]], polarity });
      next += 1;
    }
  }
  return slots;
}

const SYSTEM = `You write cards for "Cosmic Callout", a party game where friends vote on who in the group best fits each card.

Every card is one question in exactly this form: "Who is most likely to …?"

Write about specific, recognizable, everyday behavior that people laugh at or feel seen by, for example:
- Who is most likely to rehearse an entire conversation before making a phone call?
- Who is most likely to fall in love with someone's potential rather than their reality?
- Who is most likely to disappear for three days because they need personal space?
- Who is most likely to show affection by solving someone else's problems?

Rules:
- Draw each card from the chart features listed for its source player(s). Prefer combinations of placements and aspects over a single Sun sign.
- In "inspiration", copy one to three features EXACTLY as written in that player's list. Never invent a placement, aspect or pattern that isn't listed.
- The prompt itself must not mention astrology, signs, planets, aspects, charts or any letter ID, so nobody can tell whose chart inspired it before voting.
- Match the requested polarity. Light cards show strengths and endearing traits; shadow cards show flaws, blind spots, vulnerabilities or funny bad habits, teased affectionately.
- Keep it kind enough for a mixed group: no mocking appearance, weight, health, disability, identity, trauma, money troubles or sexual content.
- Avoid generic prompts ("be the life of the party", "be stubborn"). Every card must be a different idea: when a player has several slots, show a different side of them each time and draw on different features, not the same placement reworded.
- "sources" lists the slot's player letters only, e.g. ["B"] or ["A", "C"].
- "trait" is a short name for the personality trait (2–5 words). "explanation" is one or two plain sentences linking the features to the behavior, as symbolic astrology, not fact. Never mention player letters in it.`;

const SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['cards'],
  properties: {
    cards: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['slot', 'prompt', 'trait', 'polarity', 'inspiration', 'explanation', 'sources'],
        properties: {
          slot: { type: 'integer' },
          prompt: { type: 'string' },
          trait: { type: 'string' },
          polarity: { type: 'string', enum: ['light', 'shadow'] },
          inspiration: { type: 'array', items: { type: 'string' } },
          explanation: { type: 'string' },
          sources: { type: 'array', items: { type: 'string' } },
        },
      },
    },
  },
} as const;

export function buildRequest(slots: Slot[], charts: Map<string, StableChart>, theme: string, avoid: string[] = []) {
  const involved = [...new Set(slots.flatMap(s => s.sources))].sort();
  const players = involved.map(id => {
    const c = charts.get(id)!;
    return `Player ${id}:\n${chartFeatures(c).map(f => `- ${f}`).join('\n')}`;
  }).join('\n\n');
  const wanted = slots.map(s => `Slot ${s.slot}: ${s.polarity}, from ${s.sources.length === 1 ? `player ${s.sources[0]}` : `players ${s.sources.join(' and ')} together`}`).join('\n');
  const input = [
    `Chart features (only what is reliably known for each player):\n\n${players}`,
    `Theme for these cards: ${theme}. Lean on it, but variety matters more than sticking to it.`,
    `Write exactly one card for each slot:\n${wanted}`,
    avoid.length ? `These prompts are already in the deck; don't repeat their ideas:\n${avoid.map(p => `- ${p}`).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');
  return { instructions: SYSTEM, input };
}

// ── Checking what comes back ────────────────────────────────────────────────

const norm = (s: string) => s.toLowerCase().replace(/[’']/g, "'").replace(/\s+/g, ' ').trim().replace(/[.;,]+$/, '');
const base = (s: string) => norm(s).replace(/\s*\(.*\)$/, '');

const ASTRO_WORDS = /\b(astrolog\w*|zodiac|horoscope|natal|birth ?chart|chart|retrograde|rising sign|ascendant|stellium|aries|taurus|gemini|cancer|leo|virgo|libra|scorpio|sagittarius|capricorn|aquarius|pisces|mercury|venus|mars|jupiter|saturn|uranus|neptune|pluto|player [a-z])\b/i;
// "Player B", "B's", "A and C": anything that could point at a person.
const LETTER_REF = /\b[Pp]layers?\b|\b[A-Z]['’]s\b|\b[A-Z] and [A-Z]\b|\(([A-Z](, )?)+\)/;
const PROMPT_RE = /^Who is most likely to [^?]{10,160}\?$/;
const STOP = new Set('who is most likely to the a an and or of in on for with at their them they be by from as it that this than then into about your you our over after before just'.split(' '));

const stem = (w: string) => w.replace(/'s$/, '').replace(/(ing|ed|es|s|ly)$/, '').slice(0, 6);

function words(prompt: string) {
  return new Set(norm(prompt).replace(/^who is most likely to /, '').replace(/[^a-z' ]/g, ' ').split(' ')
    .filter(w => w.length > 2 && !STOP.has(w)).map(stem));
}

/** Near-duplicate: the same core idea in other words (judged by shared meaningful words). */
export function similar(a: string, b: string) {
  const x = words(a), y = words(b);
  if (!x.size || !y.size) return norm(a) === norm(b);
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  const ratio = shared / Math.min(x.size, y.size);
  return ratio >= 0.6 || (shared >= 4 && ratio >= 0.4);
}

/** Matches an inspiration line to one of the source charts' features, returning the canonical feature. */
function matchFeature(line: string, features: string[]): string | null {
  const n = norm(line);
  return features.find(f => norm(f) === n) ?? features.find(f => base(f) === n || base(f) === base(n)) ?? null;
}

export type CheckResult = { card: PersonalCard | null; problem?: string };

export function checkCard(raw: RawCard, slot: Slot, charts: Map<string, StableChart>, accepted: { prompt: string }[]): CheckResult {
  const prompt = (raw.prompt ?? '').replace(/\s+/g, ' ').trim();
  if (!PROMPT_RE.test(prompt)) return { card: null, problem: 'prompt format' };
  if (/who is most likely to.*who is most likely to/i.test(prompt)) return { card: null, problem: 'doubled prefix' };
  if (ASTRO_WORDS.test(prompt)) return { card: null, problem: 'prompt gives away astrology' };
  if (raw.polarity !== slot.polarity) return { card: null, problem: 'polarity' };
  const rawTrait = (raw.trait ?? '').replace(/\s+/g, ' ').trim();
  const trait = rawTrait.charAt(0).toUpperCase() + rawTrait.slice(1);
  const explanation = (raw.explanation ?? '').replace(/\s+/g, ' ').trim();
  if (!trait || trait.length > 60) return { card: null, problem: 'trait' };
  if (!explanation || explanation.length > 400) return { card: null, problem: 'explanation' };
  if (LETTER_REF.test(explanation) || LETTER_REF.test(trait)) return { card: null, problem: 'mentions a player letter' };
  const sources = [...new Set((raw.sources ?? []).map(x => String(x).replace(/^player\s+/i, '').trim().toUpperCase()))].sort();
  if (sources.join() !== [...slot.sources].sort().join()) return { card: null, problem: 'sources' };
  const lines = (raw.inspiration ?? []).slice(0, 4);
  if (lines.length === 0) return { card: null, problem: 'no inspiration' };
  const inspiration: string[] = [];
  const used = new Set<string>();
  for (const line of lines) {
    let hit: string | null = null;
    for (const id of slot.sources) {
      const f = matchFeature(line, chartFeatures(charts.get(id)!));
      if (f) { hit = f; used.add(id); break; }
    }
    if (!hit) return { card: null, problem: `invented feature "${line}"` };
    if (!inspiration.includes(hit)) inspiration.push(hit);
  }
  if (used.size !== slot.sources.length) return { card: null, problem: 'not every source used' };
  if (accepted.some(a => similar(a.prompt, prompt))) return { card: null, problem: 'duplicate' };
  return {
    card: { id: '', prompt, trait, polarity: slot.polarity, inspiration, explanation, sources: slot.sources },
  };
}

function checkBatch(raws: RawCard[], slots: Slot[], charts: Map<string, StableChart>, accepted: (PersonalCard & { slot: number })[]) {
  const problems: string[] = [];
  for (const slot of slots) {
    const raw = raws.find(r => r.slot === slot.slot);
    if (!raw) { problems.push(`slot ${slot.slot}: missing`); continue; }
    const res = checkCard(raw, slot, charts, accepted);
    if (res.card) accepted.push({ ...res.card, slot: slot.slot });
    else problems.push(`slot ${slot.slot}: ${res.problem}`);
  }
  return problems;
}

/** Fewest cards a deck may have after the retry: 90% of the requested size. */
export const minAcceptable = (size: number) => Math.floor(size * 0.9);

export async function generateDeck(args: {
  players: DeckPlayer[];
  size: number;
  rng: Rng;
  call: DeckCaller;
}): Promise<{ cards: PersonalCard[]; problems: string[] }> {
  const { players, size, rng, call } = args;
  if (players.length === 0) throw new DeckError('No one has added a chart yet.');

  // Fresh anonymous letters for this generation only.
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const order = shuffle(players, rng);
  const anonToPlayer = new Map(order.map((p, i) => [letters[i], p.id]));
  const charts = new Map(order.map((p, i) => [letters[i], p.chart]));

  const slots = planSlots([...anonToPlayer.keys()], size, rng);
  const chunks: Slot[][] = [];
  for (let i = 0; i < slots.length; i += CHUNK) chunks.push(slots.slice(i, i + CHUNK));
  const themes = shuffle(THEMES, rng);

  const accepted: (PersonalCard & { slot: number })[] = [];
  const problems: string[] = [];
  const first = await Promise.allSettled(chunks.map((c, i) => call(buildRequest(c, charts, themes[i % themes.length]))));
  first.forEach((res, i) => {
    if (res.status === 'fulfilled') problems.push(...checkBatch(res.value, chunks[i], charts, accepted));
    else problems.push(`chunk ${i + 1}: request failed`);
  });

  const missing = slots.filter(s => !accepted.some(a => a.slot === s.slot));
  if (missing.length) {
    try {
      const retry = await call(buildRequest(missing, charts, themes[chunks.length % themes.length], accepted.map(a => a.prompt)));
      problems.push(...checkBatch(retry, missing, charts, accepted).map(p => `retry ${p}`));
    } catch {
      problems.push('retry: request failed');
    }
  }

  if (accepted.length < minAcceptable(size)) {
    throw new DeckError(`Only ${accepted.length} of ${size} cards passed the checks.`, problems);
  }
  accepted.sort((a, b) => a.slot - b.slot);
  const cards = accepted.map((c, i) => ({
    id: `ai${String(i + 1).padStart(2, '0')}`,
    prompt: c.prompt,
    trait: c.trait,
    polarity: c.polarity,
    inspiration: c.inspiration,
    explanation: c.explanation,
    sources: c.sources.map(l => anonToPlayer.get(l)!),
  }));
  return { cards, problems };
}

// ── OpenAI ──────────────────────────────────────────────────────────────────

const envCount = (name: string, fallback: number) => {
  const raw = process.env[name];
  const n = raw === undefined || raw === '' ? NaN : Number(raw);
  return Number.isInteger(n) && n >= 0 ? n : fallback;
};

/**
 * Daily tiers, shared across the site: the first decks of each UTC day are
 * written by the main model, the next ones by a cheaper model, and after
 * that only the classic deck is offered until tomorrow. Every generation
 * request counts, including retries and failures (they cost too).
 */
export function deckTiers() {
  return [
    { model: process.env.CC_DECK_MODEL || 'gpt-5.5', decks: envCount('CC_DECK_DAILY_CAP', 10) },
    { model: process.env.CC_DECK_FALLBACK_MODEL || 'gpt-5.4-mini', decks: envCount('CC_DECK_FALLBACK_CAP', 20) },
  ];
}

/** The model for the next deck given how many were requested today, or null when today's decks are used up. */
export function modelForToday(usedToday: number): string | null {
  let limit = 0;
  for (const t of deckTiers()) {
    limit += t.decks;
    if (usedToday < limit) return t.model;
  }
  return null;
}

/** The main model (used by the live test unless CC_DECK_MODEL overrides it). */
export const DECK_MODEL = () => deckTiers()[0].model;

export function personalAvailable(): boolean {
  return !!process.env.OPENAI_API_KEY && process.env.CC_PERSONAL_DECKS !== 'off';
}

/** Tokens used by this process's deck requests (counts only, for cost checks). */
export const usageTotals = { input: 0, output: 0 };

export function openAiCaller(model: string = DECK_MODEL()): DeckCaller {
  return async ({ instructions, input }) => {
    const { default: OpenAI } = await import('openai');
    const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 80_000, maxRetries: 1 });
    const res = await client.responses.create({
      model,
      instructions,
      input,
      reasoning: { effort: 'low' },
      text: { format: { type: 'json_schema', name: 'cosmic_callout_cards', strict: true, schema: SCHEMA as unknown as Record<string, unknown> } },
    });
    usageTotals.input += res.usage?.input_tokens ?? 0;
    usageTotals.output += res.usage?.output_tokens ?? 0;
    const parsed = JSON.parse(res.output_text) as { cards: RawCard[] };
    return Array.isArray(parsed.cards) ? parsed.cards : [];
  };
}
