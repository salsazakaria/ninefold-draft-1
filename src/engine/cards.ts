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

/** A random legal deck: 10 cards, one per lineage. */
export function randomDeck(seed: number, pool: CardDef[] = ORIGINS, size: number = RULES.deckSize): CardDef[] {
  return shuffle(pool, createRng(seed)).slice(0, size);
}

/** Checks the deck rules: exact size, one card per lineage. */
export function validateDeck(deck: CardDef[], size: number = RULES.deckSize): string | null {
  if (deck.length !== size) return `Deck must have ${size} cards`;
  const lineages = new Set(deck.map((c) => c.lineage));
  if (lineages.size !== deck.length) return 'Only one card per lineage';
  return null;
}
