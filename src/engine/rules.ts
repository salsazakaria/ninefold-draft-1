import type { CardType, Element } from './types';

/** All tunable numbers live here, so balance changes never touch logic. */
export const RULES = {
  deckSize: 10,
  maxLightDark: 2 as number, // most Light + Dark cards allowed in one deck
  // Hidden hands: unplayed cards are secret, played cards stay face up with HP.
  // The AI then only sees revealed cards and guesses the rest.
  hiddenHands: true,
  handSize: 5,
  knockoutsToWin: 5,
  // 'firstTo': first to knockoutsToWin wins. 'mostKnockouts': play until a player
  // runs out of cards or maxRounds, then most knockouts wins (HP breaks ties).
  winMode: 'firstTo' as 'firstTo' | 'mostKnockouts',
  maxRounds: 14 as number,
  pickSeconds: 14 as number, // time limit to choose a card each round (used by the UI)
  // --- Attack & Block mode ---
  abMaxTurns: 20 as number,        // turn limit (each turn = one attack)
  abInitiative: true,              // with no element edge, the attacker strikes first
  abChargeBonus: 0 as number,      // (tested) extra ATK for the attacking card
  abBerserkerBlocks: false,        // (tested) a blocking Berserker strikes first in a neutral clash
  abBerserkerCharge: true,         // First Blood: an attacking Berserker strikes first, even against an element edge
  abRetaliateDamage: 0.5 as number, // Retaliate: a knocked-out Guardian hits back for half damage
  abTired: 'attacker' as 'none' | 'attacker' | 'both', // cards that can't block on the next turn
  abTimeBankSeconds: 180 as number, // each player's clock for the whole match (used by the UI)
  abOutOfTimeSeconds: 5 as number,  // once the bank is empty, seconds per move (used by the UI)
  guardHeal: 2,           // Guard: heal this much first...
  guardDamageTaken: 0.5,  // ...then take only this share of the hit (rounded down)
  guardsPerMatch: 1,
  advantageStrikesFirst: true, // the card with the element edge hits first
  lightDarkStrikeFirst: false, // tested: too strong (Light/Dark ~60% win rate)
  higherAtkStrikesFirst: false, // with no element edge, the higher ATK hits first
  lightDarkVsNature: 1, // Light/Dark vs nature is neutral (the old x1.25 bonus is removed)
  damageScale: 1,
  // Type abilities: Berserker First Blood, Vanguard Endure (heal +3 after surviving a clash), Guardian Retaliate, Colossus Armor
  typeAbilities: true,
  shieldBlock: 2,
  buffBonus: 2, // Support: permanent +ATK to one of your revealed cards, once per Support
  vanguardAbility: 'endure' as 'pierce' | 'intercept' | 'endure' | 'resolute',
  endureHeal: 3,
  endureCapped: false, // Endure cannot heal above max HP
  endureTrigger: 'survive' as 'kill' | 'survive', // heal after a knockout, or after any clash it survives
  shieldType: 'colossus' as CardType,    // Armor: this type takes shieldBlock less damage
  retaliateType: 'guardian' as CardType,
  retaliateDamage: 1 as number, // share of damage a knocked-out Guardian still hits back with // Retaliate: this type always hits back
  firstBloodAlways: false, // Berserker strikes first even against elements that beat it
  vanguardStandsFirm: false, // First Blood does not work against Vanguards              // all damage is multiplied by this
  // Damage blocked per hit, by the defending card's type.
  armor: { berserker: 0, vanguard: 0, guardian: 0, colossus: 0, support: 0 } as Record<CardType, number>,     // Light/Dark deal x1.25 to nature elements
  synergyBonus: 1,        // +ATK when 2+ cards of the same class are in hand
  synergyMinCards: 2,
  lastStandAfterLost: 4,  // +ATK once a player has lost this many cards
  lastStandBonus: 1,
  strong: 1.5,
  resisted: 0.5,
  sameElement: 1,      // same element is neutral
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
  if (isLightOrDark(attacker) && !isLightOrDark(defender)) return RULES.lightDarkVsNature;
  return 1;
}

/** ATK / HP options per type (ATK + HP = 14). */
export const TYPE_STATS: Record<CardType, [number, number][]> = {
  berserker: [[11, 3], [10, 4]],
  vanguard: [[9, 5], [8, 6]],
  guardian: [[6, 8], [5, 9]],
  colossus: [[4, 10], [3, 11]],
  support: [[7, 7]],
};

/**
 * Who hits first when both cards attack: 0 = the first card, 1 = the second,
 * null = both at the same time.
 */
export function firstStrike(
  a: Element, b: Element, atkA = 0, atkB = 0, typeA?: CardType, typeB?: CardType,
): 0 | 1 | null {
  if (RULES.typeAbilities && RULES.firstBloodAlways) {
    if (typeA === 'berserker' && typeB !== 'berserker') return 0;
    if (typeB === 'berserker' && typeA !== 'berserker') return 1;
  }
  if (RULES.advantageStrikesFirst) {
    const aBeats = BEATS[a].includes(b), bBeats = BEATS[b].includes(a);
    if (aBeats && !bBeats) return 0;
    if (bBeats && !aBeats) return 1;
  }
  if (RULES.lightDarkStrikeFirst) {
    const la = isLightOrDark(a), lb = isLightOrDark(b);
    if (la && !lb) return 0;
    if (lb && !la) return 1;
  }
  // Intercept: a Vanguard strikes first against a Berserker.
  if (RULES.typeAbilities && RULES.vanguardAbility === 'intercept') {
    if (typeA === 'vanguard' && typeB === 'berserker') return 0;
    if (typeB === 'vanguard' && typeA === 'berserker') return 1;
  }
  // First Blood: a Berserker strikes first when there is no element edge.
  if (RULES.typeAbilities) {
    const ba = typeA === 'berserker', bb = typeB === 'berserker';
    const firm = (t?: CardType) => RULES.vanguardStandsFirm && t === 'vanguard';
    if (ba && !bb && !firm(typeB)) return 0;
    if (bb && !ba && !firm(typeA)) return 1;
  }
  if (RULES.higherAtkStrikesFirst && atkA !== atkB) return atkA > atkB ? 0 : 1;
  return null;
}

/** Colossus Retaliate: hits back even when struck first or knocked out. */
export const retaliates = (type: CardType) => RULES.typeAbilities && type === RULES.retaliateType;

/**
 * Named rulesets to compare in playtesting.
 * Rule 2 (default): Endure can go above max HP, Colossus Armor 2, max 2 Light/Dark,
 *   hidden hands, 14 rounds, 14 seconds per pick.
 * Rule 1 (kept for reference): Endure capped, Armor 1, no Light/Dark limit, open hands, 12 rounds, 10 seconds.
 */
export const RULESETS = {
  rule1: { endureCapped: true, shieldBlock: 1, maxLightDark: 99, hiddenHands: false, maxRounds: 12, pickSeconds: 10 },
  rule2: { endureCapped: false, shieldBlock: 2, maxLightDark: 2, hiddenHands: true, maxRounds: 14, pickSeconds: 14 },
} as const;
export type RulesetName = keyof typeof RULESETS;

export function applyRuleset(name: RulesetName) {
  Object.assign(RULES, RULESETS[name]);
}

/**
 * Attack & Block strike order. The element edge strikes first; otherwise a
 * blocking Berserker (First Blood), otherwise the attacker (initiative).
 */
export function abStrikeOrder(
  attacker: 0 | 1, atkEl: Element, defEl: Element, atkType: CardType, defType: CardType,
): { first: 0 | 1 | null; reason: 'edge' | 'firstBlood' | 'initiative' | 'simultaneous' } {
  const defender = (attacker === 0 ? 1 : 0) as 0 | 1;
  // First Blood (Attack & Block): an attacking Berserker strikes first even against an element edge.
  if (RULES.typeAbilities && RULES.abBerserkerCharge && atkType === 'berserker') return { first: attacker, reason: 'firstBlood' };
  if (RULES.advantageStrikesFirst) {
    const a = BEATS[atkEl].includes(defEl), d = BEATS[defEl].includes(atkEl);
    if (a && !d) return { first: attacker, reason: 'edge' };
    if (d && !a) return { first: defender, reason: 'edge' };
  }
  if (RULES.typeAbilities && RULES.abBerserkerBlocks && defType === 'berserker' && atkType !== 'berserker') {
    return { first: defender, reason: 'firstBlood' };
  }
  if (RULES.abInitiative) return { first: attacker, reason: 'initiative' };
  if (RULES.typeAbilities && atkType === 'berserker' && defType !== 'berserker') return { first: attacker, reason: 'firstBlood' };
  return { first: null, reason: 'simultaneous' };
}
