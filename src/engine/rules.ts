import type { CardType, Element } from './types';

/** All tunable numbers live here, so balance changes never touch logic. */
export const RULES = {
  deckSize: 10,
  handSize: 5,
  knockoutsToWin: 5,
  maxRounds: 12,
  guardHeal: 2,           // Guard: heal this much first...
  guardDamageTaken: 0.5,  // ...then take only this share of the hit (rounded down)
  guardsPerMatch: 1,
  advantageStrikesFirst: true, // the card with the element edge hits first
  synergyBonus: 1,        // +ATK when 2+ cards of the same class are in hand
  synergyMinCards: 2,
  lastStandAfterLost: 4,  // +ATK once a player has lost this many cards
  lastStandBonus: 1,
  strong: 1.5,
  resisted: 0.5,
  sameElement: 0.75,
  // If both players reach 5 knockouts in the same round, the one with more
  // HP left (hand + deck) wins instead of a draw.
  tiebreakByHp: true,
};

/** Each nature element beats exactly two others. */
export const BEATS: Record<Element, Element[]> = {
  fire: ['grass', 'ice'],
  water: ['fire', 'earth'],
  grass: ['water', 'earth'],
  earth: ['lightning', 'wind'],
  lightning: ['water', 'wind'],
  ice: ['grass', 'lightning'],
  wind: ['fire', 'ice'],
  light: ['dark'],
  dark: ['light'],
};

const isLightOrDark = (e: Element) => e === 'light' || e === 'dark';

/** Damage multiplier when `attacker` hits `defender`. */
export function elementMultiplier(attacker: Element, defender: Element): number {
  if (attacker === defender) {
    return isLightOrDark(attacker) ? 1 : RULES.sameElement;
  }
  if (BEATS[attacker].includes(defender)) return RULES.strong;
  if (BEATS[defender].includes(attacker)) return RULES.resisted;
  return 1;
}

/** ATK / HP options per type (ATK + HP = 14). */
export const TYPE_STATS: Record<CardType, [number, number][]> = {
  berserker: [[11, 3], [10, 4]],
  vanguard: [[9, 5], [8, 6]],
  guardian: [[6, 8], [5, 9]],
  colossus: [[4, 10], [3, 11]],
};
