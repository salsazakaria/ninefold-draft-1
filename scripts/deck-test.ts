// Tests a chosen deck against many random decks.
import { ORIGINS, chooseAction, createMatch, createRng, randomDeck, type CardDef } from '../src/engine';
import { resolveRound } from '../src/engine/match';
import { RULES } from '../src/engine/rules';

if (process.env.NF_LD_MULT) RULES.lightDarkVsNature = Number(process.env.NF_LD_MULT);
const N = 10000;
const ld = ORIGINS.filter((c) => c.element === 'light' || c.element === 'dark');
const pool = (pred: (c: CardDef) => boolean) => ORIGINS.filter(pred);

function winRate(deckFor: (i: number) => CardDef[]) {
  let w = 0;
  for (let i = 0; i < N; i++) {
    let s = createMatch([deckFor(i), randomDeck(70000 + i)], 30000 + i);
    const rng = createRng(i + 11);
    while (s.winner === null) s = resolveRound(s, [chooseAction(s, 0, 'smart', rng), chooseAction(s, 1, 'smart', rng)]);
    if (s.winner === 0) w++;
  }
  return ((w / N) * 100).toFixed(1) + '%';
}
const nature = pool((c) => c.element !== 'light' && c.element !== 'dark');
console.log(`Light/Dark x${RULES.lightDarkVsNature} vs nature`);
console.log('  All Light + Dark deck (10 cards) vs random decks:', winRate(() => ld));
console.log('  5 Light/Dark + 5 random nature vs random decks:  ', winRate((i) => [...ld.slice(0, 5), ...randomDeck(i + 5, nature, 5)]));
console.log('  Random deck vs random decks (baseline):         ', winRate((i) => randomDeck(i + 999)));
