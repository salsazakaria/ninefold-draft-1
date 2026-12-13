import { CLASSES, ELEMENTS, type CardDef, type CardType } from './types';
import { RULES, TYPE_STATS } from './rules';
import { createRng, shuffle } from './random';

/**
 * V1 placeholder origins: one lineage per class x element (45 total).
 * Names and art come in V2; stats follow the 8 / 15 / 14 / 8 type split.
 */
export type TypeSplit = Record<CardType, number>;
export const FOUR_TYPES: TypeSplit = { berserker: 8, vanguard: 15, guardian: 14, colossus: 8, support: 0 };
export const FIVE_TYPES: TypeSplit = { berserker: 9, vanguard: 9, guardian: 9, colossus: 9, support: 9 };

const poolFor = (split: TypeSplit): CardType[] =>
  (Object.keys(split) as CardType[]).flatMap((t) => Array<CardType>(split[t]).fill(t));

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function buildPlaceholderOrigins(split: TypeSplit): CardDef[] {
  const types = shuffle(poolFor(split), createRng(9));
  const counters: Record<CardType, number> = { berserker: 0, vanguard: 0, guardian: 0, colossus: 0, support: 0 };
  const cards: CardDef[] = [];
  let i = 0;
  for (const cls of CLASSES) {
    for (const element of ELEMENTS) {
      const type = types[i++];
      const options = TYPE_STATS[type];
      let [atk, hp] = options[counters[type]++ % options.length];
      // Design rule: Light and Dark Berserkers are always 10/4, never 11/3.
      if (type === 'berserker' && (element === 'light' || element === 'dark')) [atk, hp] = [10, 4];
      const lineage = `${element}-${cls}`;
      cards.push({
        id: `${lineage}-origin`,
        lineage,
        name: `${cap(element)} ${cap(cls)}`,
        cls,
        element,
        type,
        atk,
        hp,
      });
    }
  }
  return cards;
}

export const ORIGINS: CardDef[] = buildPlaceholderOrigins(FOUR_TYPES);

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  ORIGINS.map((c) => [c.id, c]),
);

/** Rebuilds the placeholder origins with another type split (for testing). */
export function setTypeSplit(split: TypeSplit) {
  ORIGINS.splice(0, ORIGINS.length, ...buildPlaceholderOrigins(split));
  for (const k of Object.keys(CARD_BY_ID)) delete CARD_BY_ID[k];
  for (const c of ORIGINS) CARD_BY_ID[c.id] = c;
}

const isLD = (c: CardDef) => c.element === 'light' || c.element === 'dark';

/** A random legal deck: one per lineage, within the Light/Dark limit. */
export function randomDeck(seed: number, pool: CardDef[] = ORIGINS, size: number = RULES.deckSize): CardDef[] {
  const deck: CardDef[] = [];
  let ld = 0;
  for (const c of shuffle(pool, createRng(seed))) {
    if (deck.length === size) break;
    if (isLD(c)) {
      if (ld >= RULES.maxLightDark) continue;
      ld++;
    }
    deck.push(c);
  }
  return deck;
}

/** Checks the deck rules: exact size, one card per lineage. */
export function validateDeck(deck: CardDef[], size: number = RULES.deckSize): string | null {
  if (deck.length !== size) return `Deck must have ${size} cards`;
  const lineages = new Set(deck.map((c) => c.lineage));
  if (lineages.size !== deck.length) return 'Only one card per lineage';
  if (deck.filter(isLD).length > RULES.maxLightDark) {
    return `At most ${RULES.maxLightDark} Light or Dark cards per deck`;
  }
  return null;
}
