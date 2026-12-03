import type { BodyId } from './types';

export type PlanetData = {
  name: string;
  tagline: string;
  description: string;
  keywords: string[];
};

// General-astrology descriptions for the bodies shown on the "right now"
// zodiac wheel. description paragraphs are separated by \n\n, same
// convention as SIGN_DATA/HOUSE_DATA.
export const PLANET_DATA: Partial<Record<BodyId, PlanetData>> = {
  sun: {
    name: 'Sun',
    tagline: 'Core identity and vitality',
    description: 'The Sun represents your essential self -- ego, willpower, and the basic sense of who you are. It is the chart\'s source of vitality, the thing everything else orbits, both literally and symbolically: the Moon reflects it, the planets measure their angles from it, and in a birth chart, the house and sign it occupies describe the stage on which your core identity plays out.\n\n"Your sign" in casual conversation almost always means your Sun sign, because the Sun moves through all twelve signs in a year, spending about a month in each -- slow and steady enough that it became the most familiar entry point to astrology. But the Sun isn\'t just a label; it is the part of you that wants to be seen, the direction your sense of purpose naturally points, and the quality of energy you radiate simply by being yourself rather than by trying.',
    keywords: ['identity', 'ego', 'vitality', 'purpose'],
  },
  moon: {
    name: 'Moon',
    tagline: 'Emotions and instinct',
    description: 'The Moon governs feelings, habits, and the instinctive, unguarded side of the personality -- the reactions that happen before you\'ve had time to think. Where the Sun is who you\'re trying to become, the Moon is who you already are underneath that, the part that needs comfort, reacts to stress, and remembers how you were cared for early in life.\n\nIt is the fastest-moving body in astrology, changing signs roughly every two and a half days, which is why the mood of "the sky" shifts noticeably even over a short time -- and why, in a birth chart, the Moon\'s sign is often considered just as important as the Sun\'s for describing someone\'s inner emotional world rather than their outward identity.',
    keywords: ['emotion', 'instinct', 'habit', 'security'],
  },
  mercury: {
    name: 'Mercury',
    tagline: 'Communication and thought',
    description: 'Mercury rules the mind -- how you think, talk, learn, and process information. It describes your cognitive style: whether you reason step by step or in leaps, whether you talk to think or think before you talk, and how you prefer to take in and pass along information.\n\nNamed for the swift messenger god, Mercury never strays far from the Sun in the sky, so it spends only a few weeks in each sign. Several times a year it appears to slow, stop, and briefly move backward from Earth\'s point of view -- an optical illusion caused by orbital mechanics, not actual motion, but the famous "Mercury retrograde" that gets blamed for miscommunications, delays, and technology glitches.',
    keywords: ['communication', 'thought', 'learning', 'logic'],
  },
  venus: {
    name: 'Venus',
    tagline: 'Love and values',
    description: 'Venus governs attraction, relationships, beauty, and what you value -- both aesthetically and emotionally. It describes your taste, what draws you in, how you express affection, and what you\'re willing to spend your time, money, or attention on because it genuinely pleases you.\n\nNamed for the goddess of love and beauty, Venus -- like Mercury -- stays close to the Sun and moves through a sign in a few weeks at a time. In astrology it\'s often read in pairs with Mars: Venus shows what you\'re drawn toward, Mars shows how you go after it, and together they sketch the push and pull of how someone loves and desires.',
    keywords: ['love', 'beauty', 'harmony', 'value'],
  },
  mars: {
    name: 'Mars',
    tagline: 'Drive and action',
    description: 'Mars is the planet of action, assertion, and desire -- how you pursue what you want, assert yourself, and handle conflict when it arises. It\'s the part of the psyche that initiates rather than waits, that gets angry, competes, and fights for what it believes it deserves.\n\nNamed for the god of war, Mars takes roughly two years to orbit the Sun, lingering in each sign for one to two months on average -- though its apparent retrograde periods, which happen roughly every two years, can stretch that considerably. Where Venus describes attraction, Mars describes pursuit; where the Sun describes identity, Mars describes the raw energy spent defending and expressing it.',
    keywords: ['drive', 'action', 'conflict', 'desire'],
  },
  jupiter: {
    name: 'Jupiter',
    tagline: 'Growth and expansion',
    description: 'Jupiter represents growth, optimism, luck, and the search for meaning -- the impulse to expand beyond what is familiar, whether through travel, education, philosophy, or simple risk-taking. It\'s the planet most associated with good fortune, not because it hands out luck directly, but because it describes where you\'re naturally inclined to take the kind of confident leaps that open doors.\n\nNamed for the king of the Roman gods, Jupiter is the largest planet in the solar system, and astrologically it plays an outsized role too: it takes about twelve years to circle the zodiac, spending roughly a year in each sign and marking a loose rhythm of expansion and opportunity that recurs across a person\'s life in twelve-year cycles.',
    keywords: ['growth', 'optimism', 'expansion', 'luck'],
  },
  saturn: {
    name: 'Saturn',
    tagline: 'Structure and discipline',
    description: 'Saturn governs structure, responsibility, boundaries, and the lessons learned through time, patience, and discipline. Where Jupiter expands, Saturn contracts and consolidates -- it\'s the planet of limits, consequences, and the slow, often unglamorous work of building something that lasts.\n\nNamed for the god of time and the harvest, Saturn takes roughly 29 years to orbit the Sun, spending about two and a half years in each sign and marking slow, generational shifts. Its "return" to the sign it occupied at someone\'s birth -- around age 29, and again near 58 -- is one of astrology\'s most talked-about transits, often associated with a reckoning that forces real maturity.',
    keywords: ['discipline', 'responsibility', 'structure', 'time'],
  },
  uranus: {
    name: 'Uranus',
    tagline: 'Change and originality',
    description: 'Uranus rules sudden change, rebellion, innovation, and the drive to break from convention. It\'s the planet of the unexpected -- the sudden insight, the abrupt departure, the refusal to keep doing something just because it\'s always been done that way.\n\nDiscovered in 1781, Uranus was the first planet found that wasn\'t visible to the naked eye, and it entered astrology as a modern addition representing exactly that kind of leap. With an 84-year orbit, it spends about seven years in each sign -- long enough that its position says less about an individual and more about the outlook and upheavals shared by an entire generation.',
    keywords: ['change', 'rebellion', 'originality', 'freedom'],
  },
  neptune: {
    name: 'Neptune',
    tagline: 'Dreams and intuition',
    description: 'Neptune governs imagination, spirituality, dreams, and the dissolving of boundaries between self and other. It\'s the planet most associated with art, mysticism, and compassion, but also with illusion, escapism, and the difficulty of seeing clearly when feeling is involved.\n\nNamed for the god of the sea, Neptune was discovered in 1846 and, fittingly, is associated with everything fluid and boundary-less -- intuition that can\'t quite be explained, and idealism that can shade into denial. Its 165-year orbit means it stays in a single sign for about fourteen years, coloring the spiritual and artistic sensibilities of a whole generation rather than any one person.',
    keywords: ['imagination', 'intuition', 'spirituality', 'illusion'],
  },
  pluto: {
    name: 'Pluto',
    tagline: 'Transformation and power',
    description: 'Pluto represents deep transformation, power, and what lies beneath the surface -- the parts of life that must be faced, often through crisis or loss, before real change can happen. It\'s associated with death and rebirth not literally but psychologically: the breakdown of something that can no longer hold, followed by a more honest version rebuilt in its place.\n\nNamed for the god of the underworld, Pluto was discovered in 1930 and later reclassified as a dwarf planet, though it kept its astrological significance. Its highly elliptical orbit means its time in each sign varies widely, from about twelve to over twenty years, so -- like Uranus and Neptune -- its placement tends to describe generational shifts in power and transformation rather than personal detail.',
    keywords: ['transformation', 'power', 'intensity', 'rebirth'],
  },
  chiron: {
    name: 'Chiron',
    tagline: 'The wounded healer',
    description: 'Chiron is a small body orbiting between Saturn and Uranus, discovered in 1977 and often called "the wounded healer" after the centaur of Greek myth who, despite being a gifted healer himself, carried an incurable wound. In astrology it points to a core area of pain -- often something that feels unfair or never fully resolves -- that, over time, becomes a source of real insight and the capacity to help others going through something similar.\n\nBecause its orbit is irregular, Chiron\'s time in each sign varies considerably, from about eighteen months to over eight years. Astrologers disagree about how to classify it -- not quite a planet, not quite an asteroid -- which feels fitting for a body whose whole symbolism is about living with something that doesn\'t fit neatly into a category.',
    keywords: ['healing', 'woundedness', 'wisdom', 'resilience'],
  },
};
