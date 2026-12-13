// Balance simulation for Attack & Block mode.
// Run: npx tsx scripts/simulate-ab.ts [matches]
// Switches: NF_TIRED=none|attacker|both  NF_INIT=on|off  NF_BB=on|off  NF_TURNS=20
import {
  ORIGINS, chooseAttack, chooseBlock, createMatch, createRng, randomDeck, resolveRound,
  RULES, type AiLevel, type CardDef, type MatchState, type PlayerIndex, type Action,
} from '../src/engine';

const N = Number(process.argv[2] ?? 10000);
if (process.env.NF_TIRED) RULES.abTired = process.env.NF_TIRED as typeof RULES.abTired;
if (process.env.NF_INIT) RULES.abInitiative = process.env.NF_INIT === 'on';
if (process.env.NF_BB) RULES.abBerserkerBlocks = process.env.NF_BB === 'on';
if (process.env.NF_TURNS) RULES.abMaxTurns = Number(process.env.NF_TURNS);
if (process.env.NF_CHARGE) RULES.abChargeBonus = Number(process.env.NF_CHARGE);
// NF_SET="endureHeal=4,guardHeal=3" sets any number in RULES
for (const kv of (process.env.NF_SET ?? '').split(',').filter(Boolean)) {
  const [k, v] = kv.split('=');
  (RULES as unknown as Record<string, number>)[k] = Number(v);
}
if (process.env.NF_BC) RULES.abBerserkerCharge = process.env.NF_BC === 'on';
if (process.env.NF_EDGE) RULES.advantageStrikesFirst = process.env.NF_EDGE === 'on';

function play(decks: [CardDef[], CardDef[]], seed: number, levels: [AiLevel, AiLevel]) {
  let s: MatchState = createMatch(decks, seed, 'attackBlock');
  const first = s.attacker;
  const rng = createRng(seed * 7 + 1);
  while (s.winner === null) {
    const a = s.attacker, d = (a === 0 ? 1 : 0) as PlayerIndex;
    const atk = chooseAttack(s, levels[a], rng);
    const blk = chooseBlock(s, atk, levels[d], rng);
    const acts = (a === 0 ? [atk, blk] : [blk, atk]) as [Action, Action];
    s = resolveRound(s, acts);
  }
  return { s, first };
}

type Tally = Record<string, { games: number; wins: number }>;
const add = (t: Tally, k: string, w: boolean) => { t[k] ??= { games: 0, wins: 0 }; t[k].games++; if (w) t[k].wins++; };
const pct = (x: number) => `${(x * 100).toFixed(1)}%`;
const byType: Tally = {}, byEl: Tally = {}, byCls: Tally = {}, byCard: Tally = {};
let turns = 0, limit = 0, draws = 0, firstWins = 0, clashes = 0, atkKo = 0, defKo = 0, guards = 0;
const reasons: Record<string, number> = {};
const typeAtk: Tally = {}, typeDef: Tally = {}; // clash wins as attacker / blocker

for (let i = 0; i < N; i++) {
  const decks: [CardDef[], CardDef[]] = [randomDeck(i * 2 + 1), randomDeck(i * 2 + 2)];
  const { s, first } = play(decks, i + 1, ['smart', 'smart']);
  turns += s.round;
  if (s.players[0].lost < 5 && s.players[1].lost < 5) limit++;
  if (s.winner === 'draw') draws++;
  if (s.winner === first) firstWins++;
  for (const e of s.log) {
    clashes++;
    const a = e.attacker!, d = a === 0 ? 1 : 0;
    if (e.knockedOut[a]) atkKo++;
    if (e.knockedOut[d]) defKo++;
    guards += e.actions.filter((x) => x.kind === 'guard').length;
    reasons[e.strikeReason ?? '?'] = (reasons[e.strikeReason ?? '?'] ?? 0) + 1;
    add(typeAtk, e.cards[a].type, e.knockedOut[d] && !e.knockedOut[a]);
    add(typeDef, e.cards[d].type, e.knockedOut[a] && !e.knockedOut[d]);
  }
  ([0, 1] as PlayerIndex[]).forEach((p) => {
    const won = s.winner === p;
    for (const c of decks[p]) { add(byType, c.type, won); add(byEl, c.element, won); add(byCls, c.cls, won); add(byCard, `${c.name} (${c.atk}/${c.hp})`, won); }
  });
}
let smart = 0; const M = Math.min(N, 3000);
for (let i = 0; i < M; i++) {
  if (play([randomDeck(900000 + i), randomDeck(800000 + i)], 500000 + i, ['smart', 'random']).s.winner === 0) smart++;
}
const show = (t: string, x: Tally) => {
  console.log(`\n${t}`);
  Object.entries(x).sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games)
    .forEach(([k, v]) => console.log(`  ${k.padEnd(30)} ${pct(v.wins / v.games)}`));
};
console.log(`Attack & Block | edgeFirst=${RULES.advantageStrikesFirst} charge=${RULES.abChargeBonus} tired=${RULES.abTired} initiative=${RULES.abInitiative} berserkerBlocks=${RULES.abBerserkerBlocks} turns=${RULES.abMaxTurns}`);
console.log(`Matches ${N} | avg turns ${(turns / N).toFixed(1)} | hit turn limit ${pct(limit / N)} | draws ${pct(draws / N)}`);
console.log(`First attacker wins ${pct(firstWins / N)} | smart vs random ${pct(smart / M)}`);
console.log(`Per attack: attacker card KO'd ${pct(atkKo / clashes)}, blocker KO'd ${pct(defKo / clashes)} | guards/match ${(guards / N).toFixed(2)}`);
console.log('Who struck first because:', Object.entries(reasons).map(([k, v]) => `${k} ${pct(v / clashes)}`).join(', '));
show('Deck win rate by TYPE', byType);
show('By ELEMENT', byEl);
show('By CLASS', byCls);
show('Clean clash wins when ATTACKING, by type', typeAtk);
show('Clean clash wins when BLOCKING, by type', typeDef);
const cards = Object.entries(byCard).sort((a, b) => b[1].wins / b[1].games - a[1].wins / a[1].games);
console.log('\nStrongest 3:'); cards.slice(0, 3).forEach(([k, v]) => console.log(`  ${k.padEnd(30)} ${pct(v.wins / v.games)}`));
console.log('Weakest 3:'); cards.slice(-3).forEach(([k, v]) => console.log(`  ${k.padEnd(30)} ${pct(v.wins / v.games)}`));
