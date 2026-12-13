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

/**
 * The 10 named Hero Origins for the high-fidelity prototype.
 * Stats (ATK + HP = 14) and element/type slots stay identical; one non-hero
 * placeholder swaps beast -> human so the 45-card class split stays 12/11/11/11.
 */
const HERO_OVERRIDES: Record<string, { name: string; cls: CardDef['cls'] }> = {
  'fire:berserker': { name: 'Dragon Knight Ekrim', cls: 'human' },
  'water:guardian': { name: 'Tidewarden', cls: 'mythic' },
  'grass:colossus': { name: 'Thornback', cls: 'beast' },
  'earth:colossus': { name: 'Quarry Golem', cls: 'construct' },
  'lightning:vanguard': { name: 'Stormcaller', cls: 'human' },
  'ice:berserker': { name: 'Frost Lynx', cls: 'beast' },
  'wind:support': { name: 'Gale Dancer', cls: 'mythic' },
  'light:guardian': { name: 'Dawn Sentinel', cls: 'construct' },
  'dark:support': { name: 'Night Herald', cls: 'human' },
  'water:vanguard': { name: 'Mire Witch', cls: 'mythic' },
};

/**
 * Placeholder origins. With 9 of each type, every element gets exactly one card
 * of each type (9 elements x 5 types = 45). Classes are spread evenly on top
 * (11-12 each), since class is a design choice, not a slot.
 */
function buildPlaceholderOrigins(split: TypeSplit): CardDef[] {
  const grid = (Object.values(split) as number[]).every((n) => n === 0 || n === ELEMENTS.length);
  const typeSlots: CardType[] = grid
    ? ELEMENTS.flatMap(() => (Object.keys(split) as CardType[]).filter((t) => split[t] > 0))
    : shuffle(poolFor(split), createRng(9));
  const classSlots = shuffle(
    Array.from({ length: typeSlots.length }, (_, i) => CLASSES[i % CLASSES.length]),
    createRng(13),
  );
  const counters: Record<CardType, number> = { berserker: 0, vanguard: 0, guardian: 0, colossus: 0, support: 0 };
  const perElement = typeSlots.length / ELEMENTS.length;
  return typeSlots.map((type, i) => {
    const element = ELEMENTS[Math.floor(i / perElement)];
    let cls = classSlots[i];
    const options = TYPE_STATS[type];
    const [atk, hp] = options[counters[type]++ % options.length];
    const lineage = `${element}-${type}-${i}`;
    let name = `${cap(element)} ${cap(cls)} ${cap(type)}`;
    if (grid) {
      const hero = HERO_OVERRIDES[`${element}:${type}`];
      if (hero) {
        name = hero.name;
        cls = hero.cls;
      } else if (i === 2 && cls === 'beast') {
        // Keeps the 45-card class distribution identical (12 human / 11 mythic / 11 beast / 11 construct).
        cls = 'human';
        name = `${cap(element)} ${cap(cls)} ${cap(type)}`;
      }
    }
    return { id: `${lineage}-origin`, lineage, name, cls, element, type, atk, hp };
  });
}

export const ORIGINS: CardDef[] = buildPlaceholderOrigins(FIVE_TYPES);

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
