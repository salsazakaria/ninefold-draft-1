import {
  BEATS, RULES, attackValue, damageFor, firstStrike, retaliates,
  type Action, type CardDef, type CardInstance, type MatchState, type PlayerIndex,
} from '../engine';
import { ELEMENT_STYLE } from './theme';

export interface ClashSide {
  card: CardDef;
  action: 'play' | 'guard';
  atk: number;
  dealt: number;
  mult: number;
  hpBefore: number;
  hpAfter: number;
  ko: boolean;
  healed: number;
  endure: boolean;
  buff?: { target: CardDef; amount: number };
}

export interface ClashView {
  round: number;
  uids: [string, string];
  sides: [ClashSide, ClashSide];
  lines: string[];
}

const findCard = (s: MatchState, p: PlayerIndex, uid: string): CardInstance | undefined =>
  [...s.players[p].hand, ...s.players[p].discard, ...s.players[p].deck].find((c) => c.uid === uid);

/** Turns a resolved round into what the clash screen shows. */
export function buildClash(prev: MatchState, next: MatchState, actions: [Action, Action]): ClashView {
  const ev = next.log[next.log.length - 1];
  const who = ['You', 'Opponent'];
  const whose = ['Your', "Opponent's"];
  const sides = ([0, 1] as PlayerIndex[]).map((i) => {
    const before = findCard(prev, i, actions[i].uid)!;
    const after = findCard(next, i, actions[i].uid)!;
    // Buff: which of this player's cards gained ATK this round?
    let buff: ClashSide['buff'];
    for (const c of prev.players[i].hand) {
      const n = findCard(next, i, c.uid);
      if (n && n.atkBonus > c.atkBonus) buff = { target: c.def, amount: n.atkBonus - c.atkBonus };
    }
    const ko = ev.knockedOut[i];
    return {
      card: before.def,
      action: actions[i].kind,
      atk: attackValue(prev.players[i], before),
      dealt: ev.damage[i],
      mult: ev.multipliers[i],
      hpBefore: before.hp,
      hpAfter: ko ? 0 : after.hp,
      ko,
      healed: ev.healed[i],
      endure: RULES.typeAbilities && RULES.vanguardAbility === 'endure' && before.def.type === 'vanguard' && actions[i].kind === 'play' && !ko,
      buff,
    } satisfies ClashSide;
  }) as [ClashSide, ClashSide];

  const lines: string[] = [];
  sides.forEach((s, i) => {
    if (s.buff) lines.push(`${who[i]}: Buff gives +${s.buff.amount} ATK to a face-up ${ELEMENT_STYLE[s.buff.target.element].label} card.`);
  });
  const guards = sides.map((s) => s.action === 'guard');
  if (guards[0] || guards[1]) {
    sides.forEach((s, i) => {
      if (s.action === 'guard') lines.push(`${who[i]} guarded: healed +${s.healed}, took half damage.`);
    });
  } else if (ev.firstStriker !== null) {
    const f = ev.firstStriker, o = (f === 0 ? 1 : 0);
    const edge = BEATS[sides[f].card.element].includes(sides[o].card.element);
    lines.push(`${who[f]} struck first (${edge ? 'element edge' : 'First Blood'}).`);
    if (sides[o].ko) {
      lines.push(retaliates(sides[o].card.type)
        ? `${whose[o]} Guardian was knocked out but Retaliated anyway.`
        : `${whose[o]} card was knocked out before it could hit back.`);
    }
  } else {
    lines.push('Both cards struck at the same time.');
  }
  sides.forEach((s, i) => {
    if (s.endure) lines.push(`${whose[i]} Vanguard Endured: +${RULES.endureHeal} HP.`);
  });
  return { round: ev.round, uids: [actions[0].uid, actions[1].uid], sides, lines };
}

/** Quick preview: my card attacking into one of their known cards. */
export function preview(state: MatchState, mine: CardInstance, theirs: CardInstance) {
  const me = state.players[0], opp = state.players[1];
  const hit = damageFor(me, mine, theirs);
  const back = damageFor(opp, theirs, mine);
  const first = firstStrike(
    mine.def.element, theirs.def.element,
    attackValue(me, mine), attackValue(opp, theirs), mine.def.type, theirs.def.type,
  );
  let taken = back.damage;
  if (first === 0 && hit.damage >= theirs.hp && !retaliates(theirs.def.type)) taken = 0;
  let dealt = hit.damage;
  if (first === 1 && back.damage >= mine.hp && !retaliates(mine.def.type)) dealt = 0;
  return { dealt, taken, mult: hit.mult, first, kills: dealt >= theirs.hp, dies: taken >= mine.hp };
}
