import type { Action, CardInstance, MatchState, PlayerIndex } from './types';
import { RULES, firstStrike, retaliates } from './rules';
import { attackValue, damageFor, legalActions, visibleHand } from './match';
import { ORIGINS } from './cards';
import type { CardDef } from './types';
import { type Rng, pick } from './random';

export type AiLevel = 'random' | 'smart';

/** How good is playing `mine` into `theirs`? Positive = good for me. */
function clashValue(state: MatchState, me: PlayerIndex, mine: CardInstance, theirs: CardInstance) {
  const opp = (me === 0 ? 1 : 0) as PlayerIndex;
  const mineHit = damageFor(state.players[me], mine, theirs);
  const theirHit = damageFor(state.players[opp], theirs, mine);
  let dealt = mineHit.damage;
  let taken = theirHit.damage;
  const first = firstStrike(
    mine.def.element, theirs.def.element,
    attackValue(state.players[me], mine), attackValue(state.players[opp], theirs),
    mine.def.type, theirs.def.type,
  );
  if (first === 0 && dealt >= theirs.hp && !retaliates(theirs.def.type)) taken = 0;
  if (first === 1 && taken >= mine.hp && !retaliates(mine.def.type)) dealt = 0;
  const gain = dealt >= theirs.hp ? 10 : (dealt / theirs.hp) * 6;
  const loss = taken >= mine.hp ? 10 : (taken / mine.hp) * 6;
  return gain - loss;
}

/** Value of guarding `mine` against `theirs` (no attack, heal, half damage). */
function guardValue(state: MatchState, me: PlayerIndex, mine: CardInstance, theirs: CardInstance) {
  const opp = (me === 0 ? 1 : 0) as PlayerIndex;
  const healedHp = Math.min(mine.def.hp, mine.hp + RULES.guardHeal);
  const taken = Math.floor(damageFor(state.players[opp], theirs, mine).damage * RULES.guardDamageTaken);
  if (taken >= healedHp) return -10;
  return (healedHp - mine.hp) * 0.8 - (taken / healedHp) * 6;
}

/**
 * Picks an action. "smart" averages each option against the opponent's hand
 * (V1 assumption: the AI can see the opponent's hand) and sometimes takes
 * its second-best choice so it isn't fully predictable.
 */
export function chooseAction(state: MatchState, me: PlayerIndex, level: AiLevel, rng: Rng): Action {
  const actions = legalActions(state, me);
  if (level === 'random') return pick(actions, rng);

  const opp = (me === 0 ? 1 : 0) as PlayerIndex;
  const myHand = state.players[me].hand;
  const evalVs = (a: Action, t: CardInstance) => {
    const mine = myHand.find((c) => c.uid === a.uid)!;
    return a.kind === 'play' ? clashValue(state, me, mine, t) : guardValue(state, me, mine, t);
  };

  let scored: { a: Action; score: number }[];
  if (!RULES.hiddenHands) {
    // Older mode: the AI sees the whole opposing hand.
    const theirHand = state.players[opp].hand;
    scored = actions.map((a) => ({
      a, score: theirHand.reduce((s, t) => s + evalVs(a, t), 0) / theirHand.length,
    }));
  } else {
    // Fair mode: known revealed cards, plus a guess for each hidden card
    // (any card the AI has not yet seen from this opponent).
    const view = visibleHand(state, me);
    const unknown: CardInstance[] = ORIGINS
      .filter((d: CardDef) => !view.seenLineages.has(d.lineage))
      .map((d: CardDef) => ({
        uid: `guess-${d.id}`, def: d, hp: d.hp, revealed: false, atkBonus: 0, buffUsed: false,
      }));
    scored = actions.map((a) => {
      const known = view.revealed.reduce((s, t) => s + evalVs(a, t), 0);
      const guess = unknown.length
        ? unknown.reduce((s, t) => s + evalVs(a, t), 0) / unknown.length
        : 0;
      const slots = view.revealed.length + view.hiddenCount;
      return { a, score: (known + guess * view.hiddenCount) / Math.max(1, slots) };
    });
  }
  // Support: value a pending Buff, and aim it at the strongest revealed card.
  for (const x of scored) {
    const mine = myHand.find((c) => c.uid === x.a.uid)!;
    if (mine.def.type !== 'support' || mine.buffUsed) continue;
    const eligible = myHand.filter((h) => h.revealed && h.uid !== mine.uid);
    if (eligible.length === 0) { x.score -= 1; continue; }
    const target = eligible.reduce((b, h) => (h.def.atk + h.atkBonus > b.def.atk + b.atkBonus ? h : b));
    x.a = { ...x.a, buffTarget: target.uid };
    x.score += 2;
  }
  scored.sort((x, y) => y.score - x.score);
  if (scored.length > 1 && rng() < 0.2) return scored[1].a;
  return scored[0].a;
}

/* ---------- Attack & Block AI ---------- */

import { abStrikeOrder } from './rules';
import { attackActions, blockActions, blockers } from './match';

/**
 * Outcome of `atk` (attacking, owned by attacker) into `def` (blocking).
 * Returns the defender's view: positive = good for the defender.
 */
function blockValue(state: MatchState, atkCard: CardInstance, def: CardInstance, guard: boolean): number {
  const a = state.attacker, d = (a === 0 ? 1 : 0) as PlayerIndex;
  const atk = { ...atkCard, atkBonus: atkCard.atkBonus + RULES.abChargeBonus };
  const toDef = damageFor(state.players[a], atk, def).damage;
  const toAtk = guard ? 0 : damageFor(state.players[d], def, atk).damage;
  if (guard) {
    const healed = Math.min(def.def.hp, def.hp + RULES.guardHeal);
    const taken = Math.floor(toDef * RULES.guardDamageTaken);
    return taken >= healed ? -10 : (healed - def.hp) * 0.8 - (taken / healed) * 6;
  }
  let dealt = toAtk, taken = toDef;
  const o = abStrikeOrder(a, atk.def.element, def.def.element, atk.def.type, def.def.type);
  if (o.first === a && taken >= def.hp) dealt = retaliates(def.def.type) ? Math.floor(dealt * RULES.abRetaliateDamage) : 0;
  if (o.first === d && dealt >= atk.hp) taken = retaliates(atk.def.type) ? Math.floor(taken * RULES.abRetaliateDamage) : 0;
  const gain = dealt >= atk.hp ? 10 : (dealt / atk.hp) * 6;
  const loss = taken >= def.hp ? 10 : (taken / def.hp) * 6;
  return gain - loss;
}

const withBuff = (state: MatchState, me: PlayerIndex, a: Action): Action => {
  const hand = state.players[me].hand;
  const card = hand.find((c) => c.uid === a.uid)!;
  if (card.def.type !== 'support' || card.buffUsed) return a;
  const eligible = hand.filter((h) => h.revealed && h.uid !== card.uid);
  if (!eligible.length) return a;
  const t = eligible.reduce((b, h) => (h.def.atk + h.atkBonus > b.def.atk + b.atkBonus ? h : b));
  return { ...a, buffTarget: t.uid };
};

/** Defender: sees the attacking card and picks the best block (or Guard). */
export function chooseBlock(state: MatchState, attack: Action, level: AiLevel, rng: Rng): Action {
  const options = blockActions(state);
  const d = (state.attacker === 0 ? 1 : 0) as PlayerIndex;
  if (level === 'random') return pick(options, rng);
  const atk = state.players[state.attacker].hand.find((c) => c.uid === attack.uid)!;
  const scored = options.map((o) => {
    const mine = state.players[d].hand.find((c) => c.uid === o.uid)!;
    let score = blockValue(state, atk, mine, o.kind === 'guard');
    if (mine.def.type === 'support' && !mine.buffUsed) score += state.players[d].hand.some((h) => h.revealed && h.uid !== mine.uid) ? 1.5 : -1;
    return { a: o, score };
  }).sort((x, y) => y.score - x.score);
  const choice = scored.length > 1 && rng() < 0.1 ? scored[1].a : scored[0].a;
  return withBuff(state, d, choice);
}

/** Attacker: guesses how the defender will block (known cards + guesses for hidden ones). */
export function chooseAttack(state: MatchState, level: AiLevel, rng: Rng): Action {
  const options = attackActions(state);
  const a = state.attacker, d = (a === 0 ? 1 : 0) as PlayerIndex;
  if (level === 'random') return pick(options, rng);
  const ready = blockers(state, d);
  const known = ready.filter((c) => c.revealed);
  const hiddenCount = ready.length - known.length;
  const view = visibleHand(state, a);
  const pool: CardDef[] = ORIGINS.filter((c) => !view.seenLineages.has(c.lineage));
  const SAMPLES = hiddenCount ? 6 : 1;
  const guardLeft = state.players[d].guardsUsed < RULES.guardsPerMatch;
  const scored = options.map((o) => {
    const atk = state.players[a].hand.find((c) => c.uid === o.uid)!;
    let total = 0;
    for (let s = 0; s < SAMPLES; s++) {
      const guesses: CardInstance[] = [];
      for (let k = 0; k < hiddenCount && pool.length; k++) {
        const g = pool[Math.floor(rng() * pool.length)];
        guesses.push({ uid: `g${k}`, def: g, hp: g.hp, revealed: false, atkBonus: 0, buffUsed: false });
      }
      let best = -Infinity;
      for (const b of [...known, ...guesses]) {
        best = Math.max(best, blockValue(state, atk, b, false));
        if (guardLeft) best = Math.max(best, blockValue(state, atk, b, true));
      }
      total += best === -Infinity ? 0 : -best;
    }
    let score = total / SAMPLES;
    if (atk.def.type === 'support' && !atk.buffUsed) score += state.players[a].hand.some((h) => h.revealed && h.uid !== atk.uid) ? 1.5 : -1;
    return { a: o, score };
  }).sort((x, y) => y.score - x.score);
  const choice = scored.length > 1 && rng() < 0.15 ? scored[1].a : scored[0].a;
  return withBuff(state, a, choice);
}
