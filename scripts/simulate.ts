// Balance simulation: plays many AI-vs-AI matches with random legal decks.
// Run: npx tsx scripts/simulate.ts [matches]
import {
  ORIGINS, chooseAction, createMatch, createRng, randomDeck,
  type AiLevel, type CardDef, type MatchState, type PlayerIndex,
} from '../src/engine';
import { resolveRound } from '../src/engine/match';

import { setTypeSplit, FOUR_TYPES } from '../src/engine/cards';
import { RULES, applyRuleset, type RulesetName } from '../src/engine/rules';

const N = Number(process.argv[2] ?? 20000);
if (process.env.NF_TIEBREAK === 'off') RULES.tiebreakByHp = false;
if (process.env.NF_FIRST_STRIKE === 'off') RULES.advantageStrikesFirst = false;
if (process.env.NF_LIGHTDARK === 'off') RULES.lightDarkStrikeFirst = false;
if (process.env.NF_ATK_FIRST) RULES.higherAtkStrikesFirst = process.env.NF_ATK_FIRST === 'on';
if (process.env.NF_MAX_ROUNDS) RULES.maxRounds = Number(process.env.NF_MAX_ROUNDS);
if (process.env.NF_ARMOR) { const [g, c] = process.env.NF_ARMOR.split(',').map(Number); RULES.armor.guardian = g; RULES.armor.colossus = c; }
if (process.env.NF_BERSERKER) {
  // e.g. "10,3;9,4" replaces the 11/3 and 10/4 Berserker lines
  const [hi, lo] = process.env.NF_BERSERKER.split(';').map((x) => x.split(',').map(Number));
  for (const c of ORIGINS) if (c.type === 'berserker') [c.atk, c.hp] = c.atk === 11 ? hi : lo;
}
if (process.env.NF_ABILITIES === 'on') RULES.typeAbilities = true;
if (process.env.NF_FIRM === 'on') RULES.vanguardStandsFirm = true;
if (process.env.NF_SWAP === 'on') { RULES.shieldType = 'colossus'; RULES.retaliateType = 'guardian'; }
if (process.env.NF_VANGUARD) RULES.vanguardAbility = process.env.NF_VANGUARD as typeof RULES.vanguardAbility;
if (process.env.NF_BLOODLUST) RULES.endureHeal = Number(process.env.NF_BLOODLUST);
if (process.env.NF_BL_TRIGGER) RULES.endureTrigger = process.env.NF_BL_TRIGGER as 'kill' | 'survive';
if (process.env.NF_FB_ALWAYS === 'on') RULES.firstBloodAlways = true;
if (process.env.NF_ENDURE_CAP === 'off') RULES.endureCapped = false;
if (process.env.NF_DECK) (RULES as { deckSize: number }).deckSize = Number(process.env.NF_DECK);
if (process.env.NF_WIN === 'most') RULES.winMode = 'mostKnockouts';
if (process.env.NF_RULESET) applyRuleset(process.env.NF_RULESET as RulesetName);
if (process.env.NF_SAME) (RULES as { sameElement: number }).sameElement = Number(process.env.NF_SAME);
if (process.env.NF_TYPES === '4') setTypeSplit(FOUR_TYPES);
if (process.env.NF_SHIELD) RULES.shieldBlock = Number(process.env.NF_SHIELD);
if (process.env.NF_DMG) RULES.damageScale = Number(process.env.NF_DMG);
if (process.env.NF_VANGUARD_STATS) {
  // e.g. "8,6;7,7" replaces the 9/5 and 8/6 Vanguard lines
  const [hi, lo] = process.env.NF_VANGUARD_STATS.split(';').map((x) => x.split(',').map(Number));
  for (const c of ORIGINS) if (c.type === 'vanguard') [c.atk, c.hp] = c.atk === 9 ? hi : lo;
}
if (process.env.NF_LD_BERSERKER) {
  // e.g. "11,3" forces every Light/Dark Berserker to those stats (to test the design rule)
  const [a, h] = process.env.NF_LD_BERSERKER.split(',').map(Number);
  for (const c of ORIGINS) if (c.type === 'berserker' && (c.element === 'light' || c.element === 'dark')) [c.atk, c.hp] = [a, h];
}
if (process.env.NF_LD_MULT) RULES.lightDarkVsNature = Number(process.env.NF_LD_MULT);

function play(decks: [CardDef[], CardDef[]], seed: number, levels: [AiLevel, AiLevel]): MatchState {
  let state = createMatch(decks, seed);
  const rng = createRng(seed * 7 + 1);
  while (state.winner === null) {
    const a0 = chooseAction(state, 0, levels[0], rng);
    const a1 = chooseAction(state, 1, levels[1], rng);
    state = resolveRound(state, [a0, a1]);
  }
  return state;
}

type Tally = Record<string, { games: number; wins: number }>;
const add = (t: Tally, key: string, won: boolean) => {
  t[key] ??= { games: 0, wins: 0 };
  t[key].games++;
  if (won) t[key].wins++;
};
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

const byType: Tally = {}, byElement: Tally = {}, byClass: Tally = {}, byCard: Tally = {};
let rounds = 0, timeouts = 0, draws = 0, doubleKos = 0, guards = 0, firstStrikes = 0, clashes = 0;
const roundHist: Record<number, number> = {};

for (let i = 0; i < N; i++) {
  const decks: [CardDef[], CardDef[]] = [randomDeck(i * 2 + 1), randomDeck(i * 2 + 2)];
  const s = play(decks, i + 1, ['smart', 'smart']);
  rounds += s.round;
  roundHist[s.round] = (roundHist[s.round] ?? 0) + 1;
  if (s.winner === 'draw') draws++;
  if (s.players[0].lost < 5 && s.players[1].lost < 5) timeouts++;
  for (const e of s.log) {
    clashes++;
    if (e.knockedOut[0] && e.knockedOut[1]) doubleKos++;
    guards += e.actions.filter((a) => a.kind === 'guard').length;
    if (e.firstStriker !== null) firstStrikes++;
  }
  ([0, 1] as PlayerIndex[]).forEach((p) => {
    const won = s.winner === p;
    for (const c of decks[p]) {
      add(byType, c.type, won);
      add(byElement, c.element, won);
      add(byClass, c.cls, won);
      add(byCard, `${c.name} (${c.type} ${c.atk}/${c.hp})`, won);
    }
  });
}

// AI sanity check: smart should beat random clearly.
let smartWins = 0;
const M = Math.min(N, 5000);
for (let i = 0; i < M; i++) {
  const decks: [CardDef[], CardDef[]] = [randomDeck(900000 + i), randomDeck(800000 + i)];
  if (play(decks, 500000 + i, ['smart', 'random']).winner === 0) smartWins++;
}

const show = (title: string, t: Tally) => {
  console.log(`\n${title}`);
  Object.entries(t)
    .sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games)
    .forEach(([k, v]) => console.log(`  ${k.padEnd(34)} ${pct(v.wins / v.games)}`));
};

console.log(`Matches: ${N} (smart AI vs smart AI, random decks of 10 from ${ORIGINS.length} origins)`);
console.log(`Avg rounds: ${(rounds / N).toFixed(2)} | ended by round limit: ${pct(timeouts / N)} | draws: ${pct(draws / N)}`);
console.log(`Double knockouts: ${pct(doubleKos / clashes)} of rounds | guards used per match: ${(guards / N).toFixed(2)} | rounds with a first strike: ${pct(firstStrikes / clashes)}`);
console.log('Rounds per match:', Object.entries(roundHist).map(([r, n]) => `${r}:${pct(n / N)}`).join(' '));
console.log(`Smart AI vs random AI win rate: ${pct(smartWins / M)}`);
show('Win rate of decks containing a card of each TYPE', byType);
show('Win rate by ELEMENT', byElement);
show('Win rate by CLASS', byClass);
const cards = Object.entries(byCard).sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games);
console.log('\nStrongest 5 cards:');
cards.slice(0, 5).forEach(([k, v]) => console.log(`  ${k.padEnd(34)} ${pct(v.wins / v.games)}`));
console.log('Weakest 5 cards:');
cards.slice(-5).forEach(([k, v]) => console.log(`  ${k.padEnd(34)} ${pct(v.wins / v.games)}`));
