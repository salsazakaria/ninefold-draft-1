import {
  BEATS, RULES, abStrikeOrder, attackValue, damageFor, firstStrike, retaliates,
  type Action, type CardDef, type CardInstance, type MatchState, type PlayerIndex,
} from '../engine';
import { ELEMENT_STYLE, TYPE_INFO } from './theme';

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
  mode: MatchState['mode'];
  attacker?: PlayerIndex;
  strikeReason?: string;
  firstStriker: PlayerIndex | null;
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
  return { round: ev.round, mode: prev.mode, attacker: ev.attacker, strikeReason: ev.strikeReason, firstStriker: ev.firstStriker, uids: [actions[0].uid, actions[1].uid], sides, lines };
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

/* ---------- Step-by-step clash math ---------- */

export interface ClashStep {
  text: string;           // the math line shown on screen
  hp: [number, number];   // HP shown on [your card, their card] after this step
  attacker?: PlayerIndex; // card that lunges
  hit?: { target: PlayerIndex; amount: number; heal?: boolean };
  hit2?: { target: PlayerIndex; amount: number };
  ko?: [boolean, boolean];
  tone?: 'edge' | 'info' | 'ko' | 'heal';
}

const elName = (d: CardDef) => `${ELEMENT_STYLE[d.element].glyph} ${ELEMENT_STYLE[d.element].label}`;

/** Breaks a resolved round into steps: matchup, buff, guard, first hit, hit back, Endure. */
export function buildSteps(view: ClashView): ClashStep[] {
  const firstStriker = view.firstStriker;
  const [a, b] = view.sides;
  const S = view.sides;
  const owner = ['Your', 'Their'];
  const hp: [number, number] = [a.hpBefore, b.hpBefore];
  const ko: [boolean, boolean] = [false, false];
  const steps: ClashStep[] = [];
  const push = (s: Omit<ClashStep, 'hp' | 'ko'>) => steps.push({ ...s, hp: [...hp] as [number, number], ko: [...ko] as [boolean, boolean] });

  // 0. Attack & Block: who attacks, who blocks
  if (view.mode === 'attackBlock' && view.attacker !== undefined) {
    const at = view.attacker, df = (at === 0 ? 1 : 0) as PlayerIndex;
    const verb = S[df].action === 'guard' ? 'Guards with' : 'blocks with';
    push({ text: `${owner[at]} ${elName(S[at].card)} ${TYPE_INFO[S[at].card.type].label} attacks. ${owner[df] === 'Your' ? 'You' : 'They'} ${verb} ${elName(S[df].card)} ${TYPE_INFO[S[df].card.type].label}.`, tone: 'info' });
  }

  // 1. Matchup
  const aBeats = BEATS[a.card.element].includes(b.card.element);
  const bBeats = BEATS[b.card.element].includes(a.card.element);
  if (aBeats || bBeats) {
    const w = aBeats ? a : b, l = aBeats ? b : a;
    const firstToo = w.action === 'play' && l.action === 'play' && !(view.strikeReason === 'firstBlood' && view.mode === 'attackBlock');
    push({ text: `${elName(w.card)} beats ${elName(l.card)} → ×${RULES.strong} damage${firstToo ? ' and strikes first' : ''}. ${elName(l.card)} hits at ×${RULES.resisted}.`, tone: 'edge' });
  } else {
    push({ text: `${elName(a.card)} vs ${elName(b.card)}: no element edge, both ×1.`, tone: 'info' });
  }

  // 2. Buff (happens before the clash)
  S.forEach((s, i) => {
    if (s.buff) push({ text: `${owner[i]} Support Buffs a face-up ${ELEMENT_STYLE[s.buff.target.element].label} ${TYPE_INFO[s.buff.target.type].label}: +${s.buff.amount} ATK for the rest of the match.`, tone: 'info' });
  });

  // 3. Guard heals first
  S.forEach((s, i) => {
    if (s.action !== 'guard') return;
    hp[i] += s.healed;
    push({ text: `${owner[i]} card Guards: heals +${s.healed} (HP ${hp[i] - s.healed} → ${hp[i]}), won't attack, and takes half damage.`, hit: { target: i as PlayerIndex, amount: s.healed, heal: true }, tone: 'heal' });
  });

  // Damage formula for one hit, written out.
  const hitText = (i: PlayerIndex) => {
    const s = S[i], o = S[i === 0 ? 1 : 0];
    const raw = Math.floor(s.atk * s.mult * RULES.damageScale);
    let block = RULES.armor[o.card.type];
    if (RULES.typeAbilities && o.card.type === RULES.shieldType) block += RULES.shieldBlock;
    let dmg = Math.max(0, raw - block);
    let t = `${s.atk} ATK`;
    if (s.mult !== 1) t += ` ×${s.mult} = ${raw}`;
    if (block > 0) t += ` − ${block} Armor = ${dmg}`;
    if (o.action === 'guard') { dmg = Math.floor(dmg * RULES.guardDamageTaken); t += ` → ½ Guard = ${dmg}`; }
    return { t, dmg: s.dealt };
  };
  const strike = (i: PlayerIndex, prefix: string) => {
    const o = (i === 0 ? 1 : 0) as PlayerIndex;
    const { t, dmg } = hitText(i);
    const before = hp[o];
    hp[o] = Math.max(0, hp[o] - dmg);
    if (hp[o] === 0) ko[o] = true;
    push({
      text: `${prefix}${owner[i]} ${TYPE_INFO[S[i].card.type].label} hits: ${t}. ${owner[o]} HP ${before} − ${dmg} = ${hp[o]}${hp[o] === 0 ? ' → KO!' : ''}`,
      attacker: i, hit: { target: o, amount: dmg }, tone: hp[o] === 0 ? 'ko' : undefined,
    });
  };

  // 4. Hits
  const attacking = S.map((s) => s.action === 'play');
  if (attacking[0] && attacking[1] && firstStriker !== null) {
    const f = firstStriker, o = (f === 0 ? 1 : 0) as PlayerIndex;
    const why = view.strikeReason === 'initiative' ? 'Attacker strikes first'
      : view.strikeReason === 'firstBlood' ? 'First Blood'
      : BEATS[S[f].card.element].includes(S[o].card.element) ? 'Element edge' : 'First Blood';
    strike(f, `${why}: `);
    if (!ko[o] || retaliates(S[o].card.type)) {
      const back = ko[o]
        ? (view.mode === 'attackBlock' ? `Retaliate! Knocked out, but hits back at ½: ` : 'Retaliate! Knocked out, but hits back anyway: ')
        : 'Survived, hits back: ';
      strike(o, back);
    } else {
      push({ text: `${owner[o]} card is knocked out before it can hit back.`, tone: 'ko' });
    }
  } else if (attacking[0] && attacking[1]) {
    const t0 = hitText(0), t1 = hitText(1);
    const b0 = hp[0], b1 = hp[1];
    hp[1] = Math.max(0, hp[1] - t0.dmg); hp[0] = Math.max(0, hp[0] - t1.dmg);
    ko[0] = hp[0] === 0; ko[1] = hp[1] === 0;
    push({
      text: `Both strike at once. You: ${t0.t} → their HP ${b1} − ${t0.dmg} = ${hp[1]}. They: ${t1.t} → your HP ${b0} − ${t1.dmg} = ${hp[0]}.`,
      hit: { target: 1, amount: t0.dmg }, hit2: { target: 0, amount: t1.dmg }, tone: ko[0] || ko[1] ? 'ko' : undefined,
    });
  } else {
    ([0, 1] as PlayerIndex[]).forEach((i) => { if (attacking[i]) strike(i, ''); });
    if (!attacking[0] && !attacking[1]) push({ text: 'Both cards Guard. No damage.', tone: 'info' });
  }

  // 5. Endure
  S.forEach((s, i) => {
    if (!s.endure) return;
    const before = hp[i];
    hp[i] = s.hpAfter;
    push({ text: `${owner[i]} Vanguard Endures: survived the clash, heals +${hp[i] - before} (HP ${before} → ${hp[i]}).`, hit: { target: i as PlayerIndex, amount: hp[i] - before, heal: true }, tone: 'heal' });
  });

  // Always end on the engine's real numbers.
  hp[0] = a.hpAfter; hp[1] = b.hpAfter; ko[0] = a.ko; ko[1] = b.ko;
  const result = a.ko && b.ko ? 'Both cards are knocked out.'
    : b.ko ? 'You win the clash!' : a.ko ? 'You lose this card.' : 'Both cards survive and stay face up.';
  push({ text: result, tone: a.ko || b.ko ? 'ko' : 'info' });
  return steps;
}

/** Attack & Block preview: `atk` attacking (owned by attackerP) into blocker `def`. */
export function abPreview(state: MatchState, attackerP: PlayerIndex, atk: CardInstance, def: CardInstance) {
  const d = (attackerP === 0 ? 1 : 0) as PlayerIndex;
  const toDef = damageFor(state.players[attackerP], atk, def).damage;
  const toAtk = damageFor(state.players[d], def, atk).damage;
  const o = abStrikeOrder(attackerP, atk.def.element, def.def.element, atk.def.type, def.def.type);
  let a2d = toDef, d2a = toAtk;
  if (o.first === attackerP && a2d >= def.hp) d2a = retaliates(def.def.type) ? Math.floor(d2a * RULES.abRetaliateDamage) : 0;
  if (o.first === d && d2a >= atk.hp) a2d = retaliates(atk.def.type) ? Math.floor(a2d * RULES.abRetaliateDamage) : 0;
  return { toDef: a2d, toAtk: d2a, defDies: a2d >= def.hp, atkDies: d2a >= atk.hp, first: o.first };
}
