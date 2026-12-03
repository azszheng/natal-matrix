import type { BodyId } from './types';

export type PlanetData = {
  name: string;
  tagline: string;
  description: string;
  keywords: string[];
};

// Short, general-astrology descriptions for the bodies shown on the "right
// now" zodiac wheel -- intentionally brief, since this is a glance-and-learn
// glossary rather than the deeper per-sign/per-house panels used for a real
// chart.
export const PLANET_DATA: Partial<Record<BodyId, PlanetData>> = {
  sun: {
    name: 'Sun',
    tagline: 'Core identity and vitality',
    description: 'The Sun represents your essential self -- ego, willpower, and the basic sense of who you are. It moves through all twelve signs in a year, spending about a month in each, which is why "your sign" in casual conversation almost always means your Sun sign.',
    keywords: ['identity', 'ego', 'vitality', 'purpose'],
  },
  moon: {
    name: 'Moon',
    tagline: 'Emotions and instinct',
    description: 'The Moon governs feelings, habits, and the instinctive, unguarded side of the personality. It is the fastest-moving body in astrology, changing signs roughly every two and a half days, which is why the mood of "the sky" shifts noticeably even over a short time.',
    keywords: ['emotion', 'instinct', 'habit', 'security'],
  },
  mercury: {
    name: 'Mercury',
    tagline: 'Communication and thought',
    description: 'Mercury rules the mind -- how you think, talk, learn, and process information. Because it never strays far from the Sun, it spends only a few weeks in each sign, and its occasional apparent backward motion is the famous "Mercury retrograde."',
    keywords: ['communication', 'thought', 'learning', 'logic'],
  },
  venus: {
    name: 'Venus',
    tagline: 'Love and values',
    description: 'Venus governs attraction, relationships, beauty, and what you value -- both aesthetically and emotionally. Like Mercury, it stays close to the Sun and moves through a sign in a few weeks at a time.',
    keywords: ['love', 'beauty', 'harmony', 'value'],
  },
  mars: {
    name: 'Mars',
    tagline: 'Drive and action',
    description: 'Mars is the planet of action, assertion, and desire -- how you pursue what you want and handle conflict. It takes roughly two years to orbit the Sun, so it lingers in each sign for one to two months on average.',
    keywords: ['drive', 'action', 'conflict', 'desire'],
  },
  jupiter: {
    name: 'Jupiter',
    tagline: 'Growth and expansion',
    description: 'Jupiter represents growth, optimism, luck, and the search for meaning -- the impulse to expand beyond what is familiar. It takes about twelve years to circle the zodiac, spending roughly a year in each sign.',
    keywords: ['growth', 'optimism', 'expansion', 'luck'],
  },
  saturn: {
    name: 'Saturn',
    tagline: 'Structure and discipline',
    description: 'Saturn governs structure, responsibility, boundaries, and the lessons learned through time and discipline. Its roughly 29-year orbit means it spends about two and a half years in each sign, marking slow, generational shifts.',
    keywords: ['discipline', 'responsibility', 'structure', 'time'],
  },
  uranus: {
    name: 'Uranus',
    tagline: 'Change and originality',
    description: 'Uranus rules sudden change, rebellion, innovation, and the drive to break from convention. With an 84-year orbit, it spends about seven years in each sign, coloring the outlook of entire generations.',
    keywords: ['change', 'rebellion', 'originality', 'freedom'],
  },
  neptune: {
    name: 'Neptune',
    tagline: 'Dreams and intuition',
    description: 'Neptune governs imagination, spirituality, dreams, and the dissolving of boundaries between self and other. Its 165-year orbit means it stays in a single sign for about fourteen years.',
    keywords: ['imagination', 'intuition', 'spirituality', 'illusion'],
  },
  pluto: {
    name: 'Pluto',
    tagline: 'Transformation and power',
    description: 'Pluto represents deep transformation, power, and what lies beneath the surface -- the parts of life that must be faced before real change can happen. Its highly elliptical orbit means its time in each sign varies widely, from about twelve to over twenty years.',
    keywords: ['transformation', 'power', 'intensity', 'rebirth'],
  },
  chiron: {
    name: 'Chiron',
    tagline: 'The wounded healer',
    description: 'Chiron is a small body orbiting between Saturn and Uranus, often called "the wounded healer." It points to a core area of pain that, over time, becomes a source of insight and the capacity to help others.',
    keywords: ['healing', 'woundedness', 'wisdom', 'resilience'],
  },
};
