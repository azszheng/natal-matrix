import type { Polarity } from '../types';

// Shared types for personalized decks. Safe to import on client and server.

export const PERSONAL_SIZES = [24, 36, 48] as const;
export type PersonalSize = typeof PERSONAL_SIZES[number];

export type DeckMode = 'classic' | 'personal';

/** How much of the birth moment is known, which decides what can be used. */
export type Completeness =
  | 'exact'      // date, time and place: the full chart, including angles and houses
  | 'time'       // date and time, place unknown: time zone uncertain
  | 'place'      // date and place, time unknown: one local day
  | 'date';      // date only: one local day in any time zone

export const COMPLETENESS_LABEL: Record<Completeness, string> = {
  exact: 'date, time and place',
  time: 'date and time',
  place: 'date and place',
  date: 'date only',
};

/**
 * The parts of a player's chart that hold for every moment they could have
 * been born. Each feature is a short canonical phrase ("Moon in Virgo",
 * "Venus square Neptune") so generated cards can be checked against it.
 * No birth date, time or place is kept.
 */
export type StableChart = {
  completeness: Completeness;
  placements: string[];
  aspects: string[];
  patterns: string[];
  /** Only for exact charts. */
  angles: string[];
  houses: string[];
  /** Plain-language notes on what was left out and why. */
  excluded: string[];
};

export function chartFeatures(c: StableChart): string[] {
  return [...c.placements, ...c.aspects, ...c.patterns, ...c.angles, ...c.houses];
}

/** A generated card as stored on the server. */
export type PersonalCard = {
  id: string;            // "ai01" …; never collides with classic three-digit IDs
  prompt: string;
  trait: string;
  polarity: Polarity;
  inspiration: string[]; // features copied from the source charts
  explanation: string;
  sources: string[];     // player IDs (server-side only; the AI saw anonymous letters)
  /** Set when the card is about a placement all its sources share. */
  shared?: string;
};

/** What the reveal shows for a personalized card. */
export type PersonalCardView = {
  kind: 'personal';
  id: string;
  prompt: string;
  trait: string;
  polarity: Polarity;
  inspiration: string[];
  explanation: string;
  /** Source players who agreed to be named; others are only counted. */
  namedSources: string[];
  unnamedSources: number;
  /** Present only in the requesting player's own view: this card came from their chart. */
  fromMyChart?: boolean;
  /** The placement the sources share, for a shared-placement card. */
  shared?: string;
  /** "You and Cal both have Moon in Cancer." Names only players who allowed it. */
  sharedLine?: string;
};

export type GenerationStatus = 'idle' | 'generating' | 'ready' | 'failed';
