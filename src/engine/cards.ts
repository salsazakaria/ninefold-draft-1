import { CLASSES, ELEMENTS, type CardDef, type CardType } from './types';
import { RULES, TYPE_STATS } from './rules';
import { createRng, shuffle } from './random';

/**
 * V1 placeholder origins: one lineage per class x element (45 total).
 * Names and art come in V2; stats follow the 8 / 15 / 14 / 8 type split.
 */
const TYPE_POOL: CardType[] = [
  ...Array<CardType>(8).fill('berserker'),
  ...Array<CardType>(15).fill('vanguard'),
  ...Array<CardType>(14).fill('guardian'),
  ...Array<CardType>(8).fill('colossus'),
];

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

function buildPlaceholderOrigins(): CardDef[] {
  const types = shuffle(TYPE_POOL, createRng(9));
  const counters: Record<CardType, number> = { berserker: 0, vanguard: 0, guardian: 0, colossus: 0 };
  const cards: CardDef[] = [];
  let i = 0;
  for (const cls of CLASSES) {
    for (const element of ELEMENTS) {
      const type = types[i++];
      const [atk, hp] = TYPE_STATS[type][counters[type]++ % 2];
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

export const ORIGINS: CardDef[] = buildPlaceholderOrigins();

export const CARD_BY_ID: Record<string, CardDef> = Object.fromEntries(
  ORIGINS.map((c) => [c.id, c]),
);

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
