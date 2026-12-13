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
