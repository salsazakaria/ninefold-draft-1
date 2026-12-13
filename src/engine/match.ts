import type {
  Action, CardDef, CardInstance, MatchState, PlayerIndex, PlayerState, RoundEvent,
} from './types';
import { RULES, abStrikeOrder, elementMultiplier, firstStrike, retaliates, BEATS } from './rules';
import type { GameMode } from './types';
import { createRng, shuffle } from './random';

const other = (p: PlayerIndex): PlayerIndex => (p === 0 ? 1 : 0);

function drawUpTo(player: PlayerState) {
  while (player.hand.length < RULES.handSize && player.deck.length > 0) {
    player.hand.push(player.deck.shift()!);
  }
}

/** Starts a match: shuffle both decks with the seed and draw 5 each. */
export function createMatch(decks: [CardDef[], CardDef[]], seed: number, mode: GameMode = 'classic'): MatchState {
  const rng = createRng(seed);
  const players = decks.map((deck, p) => {
    const cards: CardInstance[] = deck.map((def, i) => ({
      uid: `p${p}-${i}`, def, hp: def.hp, revealed: false, atkBonus: 0, buffUsed: false,
    }));
    const player: PlayerState = {
      deck: shuffle(cards, rng), hand: [], discard: [], lost: 0, guardsUsed: 0,
    };
    drawUpTo(player);
    return player;
  }) as [PlayerState, PlayerState];
  // Attack & Block: a coin flip (from the seed) decides who attacks first.
  const attacker: PlayerIndex = rng() < 0.5 ? 0 : 1;
  return { mode, attacker, tired: [], players, round: 0, winner: null, log: [], seed };
}

/** Attack & Block: cards the defender may block with (not tired, unless nothing else is left). */
export function blockers(state: MatchState, p: PlayerIndex): CardInstance[] {
  const hand = state.players[p].hand;
  const ready = hand.filter((c) => !state.tired.includes(c.uid));
  return ready.length ? ready : hand;
}

/** Attack & Block: what the attacker may do (attack with any card in hand). */
export function attackActions(state: MatchState): Action[] {
  return state.players[state.attacker].hand.map((c) => ({ kind: 'play', uid: c.uid }));
}

/** Attack & Block: what the defender may do (block with a ready card, or Guard with it). */
export function blockActions(state: MatchState): Action[] {
  const p = (state.attacker === 0 ? 1 : 0) as PlayerIndex;
  const cards = blockers(state, p);
  const plays: Action[] = cards.map((c) => ({ kind: 'play', uid: c.uid }));
  const guards: Action[] = state.players[p].guardsUsed >= RULES.guardsPerMatch
    ? [] : cards.map((c) => ({ kind: 'guard', uid: c.uid }));
  return [...plays, ...guards];
}

/** Every action a player may take this round. */
export function legalActions(state: MatchState, p: PlayerIndex): Action[] {
  const player = state.players[p];
  const plays: Action[] = player.hand.map((c) => ({ kind: 'play', uid: c.uid }));
  const guards: Action[] = player.guardsUsed >= RULES.guardsPerMatch
    ? []
    : player.hand.map((c) => ({ kind: 'guard', uid: c.uid }));
  return [...plays, ...guards];
}

/** ATK a card attacks with this round, including synergy and last stand. */
export function attackValue(player: PlayerState, card: CardInstance): number {
  let atk = card.def.atk + (card.atkBonus ?? 0);
  const sameClass = player.hand.filter((c) => c.def.cls === card.def.cls).length;
  if (sameClass >= RULES.synergyMinCards) atk += RULES.synergyBonus;
  if (player.lost >= RULES.lastStandAfterLost) atk += RULES.lastStandBonus;
  return atk;
}

/** Damage `attacker` deals to `defender` (rounded down). */
export function damageFor(attackerOwner: PlayerState, attacker: CardInstance, defender: CardInstance) {
  let mult = elementMultiplier(attacker.def.element, defender.def.element);
  // Resolute: a Vanguard is never resisted.
  if (RULES.typeAbilities && RULES.vanguardAbility === 'resolute'
    && attacker.def.type === 'vanguard' && mult === RULES.resisted) mult = 1;
  const raw = Math.floor(attackValue(attackerOwner, attacker) * mult * RULES.damageScale);
  let block = RULES.armor[defender.def.type];
  // Guardian Shield blocks damage, unless the attacker is a Vanguard (Pierce).
  if (RULES.typeAbilities && defender.def.type === RULES.shieldType && !(attacker.def.type === 'vanguard' && RULES.vanguardAbility === 'pierce')) {
    block += RULES.shieldBlock;
  }
  return { damage: Math.max(0, raw - block), mult };
}

const totalHp = (pl: PlayerState) =>
  [...pl.hand, ...pl.deck].reduce((sum, c) => sum + c.hp, 0);

/** Resolves one round. Returns a new state; the input is not changed. */
export function resolveRound(prev: MatchState, actions: [Action, Action]): MatchState {
  if (prev.winner !== null) throw new Error('Match is over');
  const state: MatchState = structuredClone(prev);
  const [p0, p1] = state.players;

  const cards = actions.map((a, i) => {
    const card = state.players[i].hand.find((c) => c.uid === a.uid);
    if (!card) throw new Error(`Player ${i}: card ${a.uid} not in hand`);
    if (a.kind === 'guard' && state.players[i].guardsUsed >= RULES.guardsPerMatch) throw new Error(`Player ${i}: no guards left`);
    return card;
  }) as [CardInstance, CardInstance];

  // Support Buff: before the clash, +ATK to one of your already revealed cards
  // (not itself). Used once per Support; wasted if there is no revealed card.
  ([0, 1] as PlayerIndex[]).forEach((i) => {
    const c = cards[i];
    if (c.def.type !== 'support' || c.buffUsed) return;
    c.buffUsed = true;
    const eligible = state.players[i].hand.filter((h) => h.revealed && h.uid !== c.uid);
    if (eligible.length === 0) return;
    const chosen = eligible.find((h) => h.uid === actions[i].buffTarget)
      ?? eligible.reduce((best, h) => (h.def.atk + h.atkBonus > best.def.atk + best.atkBonus ? h : best));
    chosen.atkBonus += RULES.buffBonus;
  });

  // Both chosen cards are now face up for the rest of the match.
  cards.forEach((c) => { c.revealed = true; });

  // Damage is worked out from the start-of-round hands (synergy, last stand).
  const charging = state.mode === 'attackBlock' ? state.attacker : null;
  const results = ([0, 1] as PlayerIndex[]).map((i) => {
    if (actions[i].kind === 'guard') return { damage: 0, mult: 1 };
    const c = i === charging ? { ...cards[i], atkBonus: cards[i].atkBonus + RULES.abChargeBonus } : cards[i];
    return damageFor(state.players[i], c, cards[other(i)]);
  });

  // Guard: heal first, then take only part of the incoming hit.
  const healed: [number, number] = [0, 0];
  ([0, 1] as PlayerIndex[]).forEach((i) => {
    if (actions[i].kind !== 'guard') return;
    const c = cards[i];
    const before = c.hp;
    c.hp = Math.min(c.def.hp, c.hp + RULES.guardHeal);
    healed[i] = c.hp - before;
    state.players[i].guardsUsed += 1;
    const attacker = other(i);
    results[attacker] = {
      ...results[attacker],
      damage: Math.floor(results[attacker].damage * RULES.guardDamageTaken),
    };
  });

  // Strike order: the card with the element edge hits first; if it knocks
  // the other card out, that card never hits back.
  let firstStriker: PlayerIndex | null = null;
  let strikeReason: RoundEvent['strikeReason'] = 'simultaneous';
  const bothAttack = actions[0].kind === 'play' && actions[1].kind === 'play';
  const ab = state.mode === 'attackBlock';
  if (bothAttack && ab) {
    const a = state.attacker, d = other(a);
    const o = abStrikeOrder(a, cards[a].def.element, cards[d].def.element, cards[a].def.type, cards[d].def.type);
    firstStriker = o.first;
    strikeReason = o.reason;
  } else if (bothAttack) {
    firstStriker = firstStrike(
      cards[0].def.element, cards[1].def.element,
      attackValue(state.players[0], cards[0]), attackValue(state.players[1], cards[1]),
      cards[0].def.type, cards[1].def.type,
    );
    if (firstStriker !== null) {
      strikeReason = BEATS[cards[firstStriker].def.element].includes(cards[other(firstStriker)].def.element) ? 'edge' : 'firstBlood';
    }
  }
  if (firstStriker !== null) {
    const second = other(firstStriker);
    cards[second].hp -= results[firstStriker].damage;
    if (cards[second].hp <= 0 && !retaliates(cards[second].def.type)) {
      results[second] = { ...results[second], damage: 0 };
    } else {
      // Retaliate from a knocked-out Guardian can be weakened (RULES.retaliateDamage).
      const share = ab ? RULES.abRetaliateDamage : RULES.retaliateDamage;
      if (cards[second].hp <= 0 && share !== 1) {
        results[second] = { ...results[second], damage: Math.floor(results[second].damage * share) };
      }
      cards[firstStriker].hp -= results[second].damage;
    }
  } else {
    cards[1].hp -= results[0].damage;
    cards[0].hp -= results[1].damage;
  }

  // Endure: a Vanguard that knocks out its target and survives heals.
  if (RULES.typeAbilities && RULES.vanguardAbility === 'endure') {
    ([0, 1] as PlayerIndex[]).forEach((i) => {
      const c = cards[i], foe = cards[other(i)];
      const triggered = RULES.endureTrigger === 'survive' || foe.hp <= 0;
      if (actions[i].kind === 'play' && c.def.type === 'vanguard' && c.hp > 0 && triggered) {
        c.hp = RULES.endureCapped ? Math.min(c.def.hp, c.hp + RULES.endureHeal) : c.hp + RULES.endureHeal;
      }
    });
  }

  const knockedOut: [boolean, boolean] = [false, false];
  ([0, 1] as PlayerIndex[]).forEach((i) => {
    const pl = state.players[i];
    const c = cards[i];
    if (c.hp <= 0) {
      c.hp = 0;
      knockedOut[i] = true;
      pl.hand = pl.hand.filter((h) => h.uid !== c.uid);
      pl.discard.push(c);
      pl.lost += 1;
    }
    drawUpTo(pl);
  });

  state.round += 1;
  const event: RoundEvent = {
    round: state.round,
    actions,
    cards: [cards[0].def, cards[1].def],
    damage: [results[0].damage, results[1].damage],
    multipliers: [results[0].mult, results[1].mult],
    healed,
    knockedOut,
    firstStriker,
    strikeReason,
    ...(ab ? { attacker: state.attacker } : {}),
  };
  state.log.push(event);

  // Attack & Block: the attacking card (and the blocker, if set) can't block next turn; roles swap.
  if (ab) {
    const a = state.attacker;
    state.tired = [];
    if (RULES.abTired !== 'none' && !knockedOut[a]) state.tired.push(cards[a].uid);
    if (RULES.abTired === 'both' && !knockedOut[other(a)]) state.tired.push(cards[other(a)].uid);
    state.attacker = other(a);
  }

  // Win checks
  const byHp = (): MatchState['winner'] => {
    const hp0 = totalHp(p0), hp1 = totalHp(p1);
    return hp0 === hp1 ? 'draw' : hp0 > hp1 ? 0 : 1;
  };
  if (RULES.winMode === 'mostKnockouts') {
    const outOfCards = p0.hand.length === 0 || p1.hand.length === 0;
    if (outOfCards || state.round >= RULES.maxRounds) {
      state.winner = p0.lost !== p1.lost ? (p0.lost < p1.lost ? 0 : 1) : byHp();
    }
  } else {
    const lost0 = p0.lost >= RULES.knockoutsToWin;
    const lost1 = p1.lost >= RULES.knockoutsToWin;
    if (lost0 && lost1) state.winner = RULES.tiebreakByHp ? byHp() : 'draw';
    else if (lost1) state.winner = 0;
    else if (lost0) state.winner = 1;
    else if (state.round >= (ab ? RULES.abMaxTurns : RULES.maxRounds)) {
      state.winner = p0.lost !== p1.lost ? (p0.lost < p1.lost ? 0 : 1) : byHp();
    }
  }
  return state;
}

/** What a player can see of the opponent: revealed cards, plus how many are hidden. */
export function visibleHand(state: MatchState, viewer: PlayerIndex) {
  const opp = state.players[viewer === 0 ? 1 : 0];
  return {
    revealed: opp.hand.filter((c) => c.revealed),
    hiddenCount: opp.hand.filter((c) => !c.revealed).length,
    seenLineages: new Set([...opp.hand.filter((c) => c.revealed), ...opp.discard].map((c) => c.def.lineage)),
  };
}
