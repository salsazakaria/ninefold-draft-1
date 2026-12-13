// Tests a chosen deck against many random decks.
import { ORIGINS, chooseAction, createMatch, createRng, randomDeck, type CardDef } from '../src/engine';
import { resolveRound } from '../src/engine/match';
import { setTypeSplit, FOUR_TYPES } from '../src/engine/cards';
import { RULES, applyRuleset, type RulesetName } from '../src/engine/rules';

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
console.log('  All Light + Dark deck (10 cards) vs random decks:', winRate(() => ld.slice(0, RULES.deckSize)));
console.log('  5 Light/Dark + 5 random nature vs random decks:  ', winRate((i) => [...ld.slice(0, Math.floor(RULES.deckSize / 2)), ...randomDeck(i + 5, nature, Math.ceil(RULES.deckSize / 2))]));
const lights = ld.filter((c) => c.element === 'light').sort((a, b) => b.atk - a.atk);
console.log(`  Best-case ${Math.min(RULES.maxLightDark, 10)} strongest Light + rest nature:`, winRate((i) => [...lights.slice(0, Math.min(RULES.maxLightDark, 5)), ...randomDeck(i + 77, nature, RULES.deckSize - Math.min(RULES.maxLightDark, 5))]));
console.log('  Random deck vs random decks (baseline):         ', winRate((i) => randomDeck(i + 999)));
