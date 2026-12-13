import { describe, expect, it } from 'vitest';
import { elementMultiplier, RULES } from './rules';
import { createMatch, legalActions, resolveRound } from './match';
import { ORIGINS, randomDeck, validateDeck } from './cards';
import { chooseAction } from './ai';
import { createRng } from './random';

describe('elements', () => {
  it('applies strong, resisted, same and neutral multipliers', () => {
    expect(elementMultiplier('fire', 'grass')).toBe(1.5);
    expect(elementMultiplier('grass', 'fire')).toBe(0.5);
    expect(elementMultiplier('fire', 'fire')).toBe(1);
    expect(elementMultiplier('fire', 'earth')).toBe(1);
    expect(elementMultiplier('light', 'dark')).toBe(1.5);
    expect(elementMultiplier('dark', 'light')).toBe(1.5);
    expect(elementMultiplier('light', 'light')).toBe(1);
    expect(elementMultiplier('light', 'fire')).toBe(1);
    expect(elementMultiplier('fire', 'light')).toBe(1);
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

  it('lets the card with the element edge strike first', () => {
    const fire = ORIGINS.find((c) => c.element === 'fire' && c.atk >= 8)!;
    const grass = ORIGINS.find((c) => c.element === 'grass' && c.hp <= 8)!;
    const s0 = createMatch([[fire, ...randomDeck(5).slice(0, 9)], [grass, ...randomDeck(6).slice(0, 9)]], 1);
    const mine = s0.players[0].hand.concat(s0.players[0].deck).find((c) => c.def.id === fire.id)!;
    const theirs = s0.players[1].hand.concat(s0.players[1].deck).find((c) => c.def.id === grass.id)!;
    s0.players[0].hand = [mine]; s0.players[1].hand = [theirs];
    const s1 = resolveRound(s0, [{ kind: 'play', uid: mine.uid }, { kind: 'play', uid: theirs.uid }]);
    expect(s1.log[0].firstStriker).toBe(0);
    expect(s1.log[0].knockedOut).toEqual([false, true]);
    expect(s1.log[0].damage[1]).toBe(0);
  });

  it('guard heals, halves the hit and can be used once', () => {
    const s0 = createMatch([randomDeck(8), randomDeck(9)], 3);
    const g = s0.players[0].hand[0], a = s0.players[1].hand[0];
    const s1 = resolveRound(s0, [{ kind: 'guard', uid: g.uid }, { kind: 'play', uid: a.uid }]);
    expect(s1.players[0].guardsUsed).toBe(1);
    expect(s1.log[0].damage[0]).toBe(0);
    if (s1.winner === null) {
      expect(legalActions(s1, 0).some((x) => x.kind === 'guard')).toBe(false);
    }
  });

  it('is replayable from the same seed', () => {
    const decks = [randomDeck(3), randomDeck(4)] as const;
    const a = createMatch([...decks] as never, 7);
    const b = createMatch([...decks] as never, 7);
    expect(a.players[0].hand.map((c) => c.uid)).toEqual(b.players[0].hand.map((c) => c.uid));
  });
});

describe('type abilities', () => {
  const duel = (a: typeof ORIGINS[number], b: typeof ORIGINS[number]) => {
    const s0 = createMatch([[a, ...randomDeck(5).filter((c) => c.lineage !== a.lineage).slice(0, 9)], [b, ...randomDeck(6).filter((c) => c.lineage !== b.lineage).slice(0, 9)]], 1);
    const x = [...s0.players[0].hand, ...s0.players[0].deck].find((c) => c.def.id === a.id)!;
    const y = [...s0.players[1].hand, ...s0.players[1].deck].find((c) => c.def.id === b.id)!;
    s0.players[0].hand = [x]; s0.players[1].hand = [y];
    return resolveRound(s0, [{ kind: 'play', uid: x.uid }, { kind: 'play', uid: y.uid }]).log[0];
  };

  it('Colossus armor blocks damage', () => {
    const col = ORIGINS.find((c) => c.type === 'colossus' && c.element === 'earth') ?? ORIGINS.find((c) => c.type === 'colossus')!;
    const atk = ORIGINS.find((c) => c.type === 'vanguard' && elementMultiplier(c.element, col.element) === 1 && elementMultiplier(col.element, c.element) === 1)!;
    const e = duel(atk, col);
    expect(e.damage[0]).toBe(Math.max(0, atk.atk - RULES.shieldBlock));
  });

  it('Berserker strikes first in a neutral clash', () => {
    const b = ORIGINS.find((c) => c.type === 'berserker')!;
    const v = ORIGINS.find((c) => c.type === 'vanguard' && elementMultiplier(b.element, c.element) === 1 && elementMultiplier(c.element, b.element) === 1)!;
    expect(duel(b, v).firstStriker).toBe(0);
  });
});

describe('rulesets', () => {
  it('switches between Rule 1 and Rule 2', async () => {
    const { RULES, applyRuleset } = await import('./rules');
    applyRuleset('rule2');
    expect([RULES.endureCapped, RULES.shieldBlock]).toEqual([false, 2]);
    applyRuleset('rule1');
    expect([RULES.endureCapped, RULES.shieldBlock]).toEqual([true, 1]);
    applyRuleset('rule2');
  });
});

describe('hidden hands', () => {
  it('reveals both played cards and keeps the rest hidden', () => {
    const s0 = createMatch([randomDeck(21), randomDeck(22)], 5);
    const a = s0.players[0].hand[0], b = s0.players[1].hand[0];
    expect(s0.players[0].hand.every((c) => !c.revealed)).toBe(true);
    const s1 = resolveRound(s0, [{ kind: 'play', uid: a.uid }, { kind: 'guard', uid: b.uid }]);
    const stillA = s1.players[0].hand.find((c) => c.uid === a.uid);
    const stillB = s1.players[1].hand.find((c) => c.uid === b.uid);
    if (stillA) expect(stillA.revealed).toBe(true);
    if (stillB) expect(stillB.revealed).toBe(true);
    expect(s1.players[0].hand.filter((c) => c.uid !== a.uid).every((c) => !c.revealed)).toBe(true);
  });
});

describe('support', () => {
  it('splits the 45 origins into 9 of each of the 5 types', () => {
    const counts: Record<string, number> = {};
    for (const c of ORIGINS) counts[c.type] = (counts[c.type] ?? 0) + 1;
    expect(counts).toEqual({ berserker: 9, vanguard: 9, guardian: 9, colossus: 9, support: 9 });
  });

  it('Buff gives +2 ATK to a revealed card once', () => {
    const sup = ORIGINS.find((c) => c.type === 'support')!;
    const others = ORIGINS.filter((c) => c.type !== 'support' && c.lineage !== sup.lineage);
    const s0 = createMatch([[sup, ...others.slice(0, 9)], others.slice(10, 20)], 2);
    const p0 = s0.players[0];
    const all = [...p0.hand, ...p0.deck];
    const s = all.find((c) => c.def.id === sup.id)!;
    const target = all.find((c) => c.uid !== s.uid)!;
    target.revealed = true;
    p0.hand = [s, target];
    const opp = s0.players[1].hand[0];
    const s1 = resolveRound(s0, [{ kind: 'guard', uid: s.uid, buffTarget: target.uid }, { kind: 'play', uid: opp.uid }]);
    const t1 = s1.players[0].hand.find((c) => c.uid === target.uid)!;
    expect(t1.atkBonus).toBe(2);
  });
});
