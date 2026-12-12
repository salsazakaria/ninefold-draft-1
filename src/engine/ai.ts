import type { Action, CardInstance, MatchState, PlayerIndex } from './types';
import { RULES, firstStrike, retaliates } from './rules';
import { attackValue, damageFor, legalActions } from './match';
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
  const theirHand = state.players[opp].hand;
  const myHand = state.players[me].hand;

  const scored = actions.map((a) => {
    const mine = myHand.find((c) => c.uid === a.uid)!;
    const values = theirHand.map((t) =>
      a.kind === 'play' ? clashValue(state, me, mine, t) : guardValue(state, me, mine, t),
    );
    const avg = values.reduce((s, v) => s + v, 0) / values.length;
    return { a, score: avg };
  });
  scored.sort((x, y) => y.score - x.score);
  if (scored.length > 1 && rng() < 0.2) return scored[1].a;
  return scored[0].a;
}
