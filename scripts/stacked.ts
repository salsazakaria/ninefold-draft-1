// Tests "stacked" decks (e.g. all Light/Dark) against random decks.
// Run: NF_LD_MULT=1.25 npx tsx scripts/stacked.ts
import {
  ORIGINS, chooseAction, createMatch, createRng, randomDeck, RULES,
  type CardDef, type Element,
} from '../src/engine';
import { resolveRound } from '../src/engine/match';

if (process.env.NF_LD_MULT) RULES.lightDarkVsNature = Number(process.env.NF_LD_MULT);
const N = 4000;

function winRate(deck: CardDef[]) {
  let wins = 0;
  for (let i = 0; i < N; i++) {
    let s = createMatch([deck, randomDeck(70000 + i)], 90000 + i);
    const rng = createRng(i + 3);
    while (s.winner === null) {
      s = resolveRound(s, [chooseAction(s, 0, 'smart', rng), chooseAction(s, 1, 'smart', rng)]);
    }
    if (s.winner === 0) wins++;
  }
  return `${((wins / N) * 100).toFixed(1)}%`;
}

const only = (els: Element[]) => ORIGINS.filter((c) => els.includes(c.element)).slice(0, 10);

console.log(`Light/Dark vs nature multiplier: x${RULES.lightDarkVsNature}`);
console.log('All Light + Dark (10 cards):  ', winRate(only(['light', 'dark'])));
console.log('Fire + Water only (10 cards): ', winRate(only(['fire', 'water'])));
console.log('Earth + Wind only (10 cards): ', winRate(only(['earth', 'wind'])));
console.log('Random deck (baseline):       ', winRate(randomDeck(123)));
