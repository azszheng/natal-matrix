import { describe, expect, it } from 'vitest';
import { checkCard, generateDeck, planSlots, sharedFeatures, similar, type DeckCaller, type RawCard, type Slot } from '../personal/generate';
import type { StableChart } from '../personal/types';

const chart = (placements: string[], aspects: string[] = [], patterns: string[] = []): StableChart => ({
  completeness: 'date', placements, aspects, patterns, angles: [], houses: [], excluded: [],
});
const rng = (() => { let s = 7; return () => ((s = (s * 1664525 + 1013904223) % 2 ** 32) / 2 ** 32); })();

const CHARTS = new Map<string, StableChart>([
  ['A', chart(['Sun in Cancer', 'Mars in Leo'], ['Venus square Neptune'], ['Water emphasis (4 of 9 planets)'])],
  ['B', chart(['Sun in Aquarius', 'Mercury in Capricorn (retrograde)'], ['Sun conjunct Saturn'])],
]);
const slotA: Slot = { slot: 1, sources: ['A'], polarity: 'light' };
const good = (over: Partial<RawCard> = {}): RawCard => ({
  slot: 1, prompt: 'Who is most likely to rehearse a phone call out loud before dialing?', trait: 'careful planner',
  polarity: 'light', inspiration: ['Sun in Cancer', 'Venus square Neptune'], explanation: 'Sensitive and imaginative, so they prepare.', sources: ['A'], ...over,
});

describe('slot planning', () => {
  it('writes every card from one chart when there are fewer than 4', () => {
    for (const ids of [['A'], ['A', 'B'], ['A', 'B', 'C']]) {
      expect(planSlots(ids, 48, rng).every(s => s.sources.length === 1)).toBe(true);
    }
  });

  it('represents players about equally and alternates light and shadow', () => {
    const slots = planSlots(['A', 'B', 'C', 'D'], 48, rng);
    const count = (id: string) => slots.filter(s => s.sources.includes(id)).length;
    const counts = ['A', 'B', 'C', 'D'].map(count);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(2);
    expect(slots.filter(s => s.polarity === 'light')).toHaveLength(24);
    expect(slots.filter(s => s.sources.length === 2).length).toBe(8);
  });
});

describe('shared placements', () => {
  const three = new Map<string, StableChart>([
    ['A', chart(['Sun in Leo', 'Moon in Cancer', 'Pluto in Scorpio'], ['Moon trine Venus', 'Uranus sextile Pluto'])],
    ['B', chart(['Sun in Virgo', 'Moon in Cancer', 'Pluto in Scorpio'], ['Moon trine Venus', 'Uranus sextile Pluto'])],
    ['C', chart(['Sun in Leo (retrograde)', 'Moon in Aries', 'Pluto in Scorpio'], ['Uranus sextile Pluto'])],
  ]);

  it('finds personal placements some (not all) players share, signs first', () => {
    const found = sharedFeatures(three, rng);
    expect(found.map(f => f.feature).sort()).toEqual(['Moon in Cancer', 'Moon trine Venus', 'Sun in Leo']);
    expect(found.find(f => f.feature === 'Moon in Cancer')!.ids).toEqual(['A', 'B']);
    expect(found.at(-1)!.feature).toBe('Moon trine Venus');
    // Generational placements (Pluto in Scorpio) and ones everyone shares are left out; two charts are too few.
    expect(sharedFeatures(new Map([...three].slice(0, 2)), rng)).toEqual([]);
  });

  it('plans about one shared card in eight, and checks the card is about that placement', () => {
    const slots = planSlots(['A', 'B', 'C'], 24, rng, sharedFeatures(three, rng));
    const shared = slots.filter(s => s.shared);
    expect(shared).toHaveLength(3);
    expect(new Set(shared.map(s => s.shared)).size).toBe(3);
    const slot: Slot = { slot: 4, sources: ['A', 'B'], polarity: 'light', shared: 'Moon in Cancer' };
    const raw = good({ slot: 4, sources: ['A', 'B'], inspiration: ['Moon in Cancer', 'Moon trine Venus'] });
    expect(checkCard(raw, slot, three, []).card).toMatchObject({ sources: ['A', 'B'], shared: 'Moon in Cancer' });
    expect(checkCard(good({ slot: 4, sources: ['A', 'B'], inspiration: ['Sun in Leo', 'Sun in Virgo'] }), slot, three, []).problem).toBe('shared feature missing');
  });
});

describe('card checks', () => {
  it('accepts a valid card, capitalising the trait and keeping canonical features', () => {
    const r = checkCard(good({ inspiration: ['sun in cancer', 'Venus square Neptune'] }), slotA, CHARTS, []);
    expect(r.card?.trait).toBe('Careful planner');
    expect(r.card?.inspiration).toEqual(['Sun in Cancer', 'Venus square Neptune']);
  });

  it('matches patterns and retrograde notes without their parentheses', () => {
    const r = checkCard(good({ inspiration: ['Water emphasis'] }), slotA, CHARTS, []);
    expect(r.card?.inspiration).toEqual(['Water emphasis (4 of 9 planets)']);
    const b = checkCard(good({ sources: ['B'], inspiration: ['Mercury in Capricorn'] }), { ...slotA, sources: ['B'] }, CHARTS, []);
    expect(b.card?.inspiration).toEqual(['Mercury in Capricorn (retrograde)']);
  });

  it('rejects invented placements, and placements from another player', () => {
    expect(checkCard(good({ inspiration: ['Moon in Pisces'] }), slotA, CHARTS, []).problem).toMatch(/invented/);
    expect(checkCard(good({ inspiration: ['Sun in Aquarius'] }), slotA, CHARTS, []).problem).toMatch(/invented/);
  });

  it('rejects prompts that give the astrology away or break the format', () => {
    expect(checkCard(good({ prompt: 'Who is most likely to act like a classic Cancer at parties?' }), slotA, CHARTS, []).problem).toMatch(/astrology/);
    expect(checkCard(good({ prompt: 'Who would rehearse a phone call out loud before dialing?' }), slotA, CHARTS, []).problem).toBe('prompt format');
    expect(checkCard(good({ prompt: 'Who is most likely to rehearse a phone call' }), slotA, CHARTS, []).problem).toBe('prompt format');
  });

  it('rejects explanations that point at a player letter', () => {
    expect(checkCard(good({ explanation: "A's careful nature meets B's drive." }), slotA, CHARTS, []).problem).toMatch(/letter/);
    expect(checkCard(good({ explanation: 'Player A tends to prepare.' }), slotA, CHARTS, []).problem).toMatch(/letter/);
  });

  it('accepts "Player A" style sources but rejects the wrong source or polarity', () => {
    expect(checkCard(good({ sources: ['Player A'] }), slotA, CHARTS, []).card).not.toBeNull();
    expect(checkCard(good({ sources: ['B'] }), slotA, CHARTS, []).problem).toBe('sources');
    expect(checkCard(good({ polarity: 'shadow' }), slotA, CHARTS, []).problem).toBe('polarity');
  });

  it('spots near-duplicate prompts', () => {
    expect(similar('Who is most likely to remember everyone’s weird little comfort rituals and quietly make sure they happen?',
      'Who is most likely to remember everyone’s tiny preferences and quietly make the hangout more comfortable for all?')).toBe(true);
    expect(similar('Who is most likely to rehearse a phone call out loud?', 'Who is most likely to forget their own birthday?')).toBe(false);
    expect(checkCard(good(), slotA, CHARTS, [{ prompt: 'Who is most likely to rehearse every phone call out loud before dialing it?' }]).problem).toBe('duplicate');
  });
});

const W = 'apples bridges candles dolphins engines falcons glaciers harbors islands jungles kettles lanterns meadows nebulas orchards pianos quarries rivers saddles tunnels umbrellas volcanoes wagons yachts zeppelins anchors blankets compasses deserts emeralds fountains gardens helmets icebergs jackets kites ladders mirrors needles oceans parrots quilts rockets sandals tigers harps kayaks lemons'.split(' ');

describe('deck generation', () => {
  const players = [
    { id: 'p1', chart: CHARTS.get('A')! },
    { id: 'p2', chart: CHARTS.get('B')! },
  ];
  // A fake model that answers every slot with a valid, distinct card, except
  // that the first attempt invents a placement for one slot.
  function fakeCaller(): { call: DeckCaller; requests: string[] } {
    const requests: string[] = [];
    let first = true;
    const call: DeckCaller = async ({ input }) => {
      requests.push(input);
      const ids = [...input.matchAll(/Slot (\d+): (light|shadow), from players? ([A-Z])(?: and ([A-Z]))?/g)];
      const out = ids.map(m => {
        const slot = Number(m[1]);
        const sources = [m[3], m[4]].filter(Boolean) as string[];
        const feature = (id: string) => (input.includes(`Player ${id}:\n- Sun in Cancer`) ? 'Sun in Cancer' : 'Sun in Aquarius');
        return {
          slot, polarity: m[2], sources, trait: `trait ${slot}`, explanation: 'Symbolically linked.',
          prompt: `Who is most likely to mention ${W[slot - 1]} ${W[slot + 23]} constantly?`,
          inspiration: first && slot === 3 ? ['Moon in Gemini'] : sources.map(feature),
        };
      });
      if (!input.includes('already in the deck')) first = false;
      return out;
    };
    return { call, requests };
  }

  it('writes the deck in parallel chunks, retries rejected slots once, and maps letters back to players', async () => {
    const { call, requests } = fakeCaller();
    const { cards, problems } = await generateDeck({ players, size: 24, rng, call });
    expect(cards).toHaveLength(24);
    expect(requests).toHaveLength(3); // two chunks of 12, then one retry
    expect(problems.some(p => /invented/.test(p))).toBe(true);
    expect(new Set(cards.map(c => c.id)).size).toBe(24);
    for (const c of cards) for (const s of c.sources) expect(['p1', 'p2']).toContain(s);
    // No nicknames or birth details are ever in a request.
    for (const r of requests) expect(r).not.toMatch(/p1|p2|19\d\d|20\d\d/);
  });

  it('fails cleanly when too few cards survive', async () => {
    const call: DeckCaller = async () => [];
    await expect(generateDeck({ players, size: 24, rng, call })).rejects.toThrow(/Only 0 of 24/);
  });
});

describe('daily model tiers', () => {
  it('uses gpt-5.6-sol for the first 10 decks, gpt-5.6-terra for the next 20, then nothing', async () => {
    const { modelForToday } = await import('../personal/generate');
    expect(modelForToday(0)).toBe('gpt-5.6-sol');
    expect(modelForToday(9)).toBe('gpt-5.6-sol');
    expect(modelForToday(10)).toBe('gpt-5.6-terra');
    expect(modelForToday(29)).toBe('gpt-5.6-terra');
    expect(modelForToday(30)).toBeNull();
  });

  it('can be changed in settings, and ignores blank or invalid values', async () => {
    const { modelForToday } = await import('../personal/generate');
    process.env.CC_DECK_DAILY_CAP = '0';
    process.env.CC_DECK_FALLBACK_CAP = '';
    try {
      expect(modelForToday(0)).toBe('gpt-5.6-terra');
      expect(modelForToday(19)).toBe('gpt-5.6-terra');
      expect(modelForToday(20)).toBeNull();
    } finally {
      delete process.env.CC_DECK_DAILY_CAP;
      delete process.env.CC_DECK_FALLBACK_CAP;
    }
  });
});
