import { describe, expect, it } from 'vitest';
import { elementMultiplier, RULES } from './rules';
import { createMatch, resolveRound } from './match';
import { ORIGINS, randomDeck, validateDeck } from './cards';
import { chooseAction } from './ai';
import { createRng } from './random';

describe('elements', () => {
  it('applies strong, resisted, same and neutral multipliers', () => {
    expect(elementMultiplier('fire', 'grass')).toBe(1.5);
    expect(elementMultiplier('grass', 'fire')).toBe(0.5);
    expect(elementMultiplier('fire', 'fire')).toBe(0.75);
    expect(elementMultiplier('fire', 'earth')).toBe(1);
    expect(elementMultiplier('light', 'dark')).toBe(1.5);
    expect(elementMultiplier('dark', 'light')).toBe(1.5);
    expect(elementMultiplier('light', 'light')).toBe(1);
    expect(elementMultiplier('light', 'fire')).toBe(1);
  });

  it('gives every nature element 2 strengths and 2 weaknesses', () => {
    const nature = ['fire', 'water', 'grass', 'earth', 'lightning', 'ice', 'wind'] as const;
    for (const a of nature) {
      const strong = nature.filter((d) => elementMultiplier(a, d) === 1.5).length;
      const weak = nature.filter((d) => elementMultiplier(a, d) === 0.5).length;
      expect([strong, weak]).toEqual([2, 2]);
    }
  });
});

describe('cards and decks', () => {
  it('has 45 origins, all with ATK + HP = 14', () => {
    expect(ORIGINS).toHaveLength(45);
    for (const c of ORIGINS) expect(c.atk + c.hp).toBe(14);
  });

  it('builds legal random decks', () => {
    expect(validateDeck(randomDeck(1))).toBeNull();
    const dupe = [...randomDeck(1).slice(0, 9), randomDeck(1)[0]];
    expect(validateDeck(dupe)).toBe('Only one card per lineage');
  });
});

describe('match', () => {
  it('starts with 5 cards in hand and 5 in the deck', () => {
    const s = createMatch([randomDeck(1), randomDeck(2)], 42);
    for (const p of s.players) {
      expect(p.hand).toHaveLength(RULES.handSize);
      expect(p.deck).toHaveLength(5);
    }
  });

  it('always finishes within the round limit', () => {
    for (let seed = 1; seed <= 200; seed++) {
      let s = createMatch([randomDeck(seed), randomDeck(seed + 1000)], seed);
      const rng = createRng(seed);
      while (s.winner === null) {
        s = resolveRound(s, [chooseAction(s, 0, 'smart', rng), chooseAction(s, 1, 'smart', rng)]);
      }
      expect(s.round).toBeLessThanOrEqual(RULES.maxRounds);
    }
  });

  it('is replayable from the same seed', () => {
    const decks = [randomDeck(3), randomDeck(4)] as const;
    const a = createMatch([...decks] as never, 7);
    const b = createMatch([...decks] as never, 7);
    expect(a.players[0].hand.map((c) => c.uid)).toEqual(b.players[0].hand.map((c) => c.uid));
  });
});
