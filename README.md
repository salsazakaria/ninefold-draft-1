# Ninefold Legends — V1 prototype

A single-player elemental card battle game for Android (Capacitor), built with Vite + React + TypeScript.

V1 scope: no backend, no art, no accounts. This repo holds the rules engine, the AI, a balance simulation and a playable battle prototype (home, matchmaking, battle, result) against the AI.

## Commands

```bash
npm install
npm run dev        # play in the browser at localhost
npm run build:single  # one self-contained HTML file in dist-single/ (easy to share)
npm test           # run the engine tests
npm run simulate   # run 20,000 AI-vs-AI matches and print balance stats (Classic mode)
npx tsx scripts/simulate-ab.ts 10000   # balance stats for Attack & Block mode
```

## Where things live

- `src/engine/rules.ts` — every tunable number (deck size, multipliers, bonuses) and the element chart
- `src/engine/cards.ts` — the 45 placeholder origin cards and deck rules
- `src/engine/match.ts` — match setup and round resolution
- `src/engine/ai.ts` — AI opponents (random, smart)
- `scripts/simulate.ts` — balance simulation
- `src/game/` — the prototype UI: `BattleAB.tsx` (battle screen: turn and element chart on the left; opponent hand / played row / battle / your played row / your hand in the middle; deck, wins and clocks on the right), `Board.tsx` (shared board pieces), `Card.tsx`, `clash.ts` (round summary, step-by-step clash math and matchup preview), `theme.ts` (element colors, ability text)
- `src/App.tsx` — home, matchmaking, result screens

## Rulesets

- **Rule 1 (reference only):** Endure heals up to max HP; Colossus Armor 1.
- **Rule 2 (default):** Endure can heal above max HP; Colossus Armor 2; at most 2 Light or Dark cards per deck; hidden hands (unplayed cards are secret, played cards stay face up with HP); 14-round limit; 14 seconds per pick. 

## Rules in short (core rules; see Rulesets for Rule 2 settings)

- Deck: 10 cards, one per lineage. Hand: 5, refilled after a knockout.
- Each round both players play a card face down; both hit at once: damage = ATK × element multiplier (×1.5 strong, ×0.5 resisted, otherwise ×1), rounded down.
- Advantage strikes first: the card with the element edge hits first; if it knocks the other out, there is no hit back.
- Light and Dark hit each other for ×1.5 and are neutral (×1) with every nature element.
- Type abilities:
  - Berserker — First Blood: strikes first in neutral clashes
  - Vanguard — Endure: heals +3 whenever it survives a clash
  - Guardian — Retaliate: always hits back, even when struck first or knocked out
  - Colossus — Armor: takes less damage (2 in Rule 2)
  - Support (7/7) — Buff: when played or guarding, +2 ATK permanently to one of your revealed cards (not itself), once per Support
- Guard (once per match, any card): heal +2, take half damage, no attack.
- Class synergy (+1 ATK), Last stand (+1 ATK after losing 4).
- Win by knocking out 5 cards. If both reach 5 in the same round, more HP left wins. After 12 rounds: more knockouts, then more HP.

## Attack & Block (the game's ruleset)

The prototype plays only Attack & Block. The older simultaneous rules (Classic, Rule 1 / Rule 2) stay in the engine for the balance scripts only.

- Players take turns. The attacker picks a card face up; the defender sees it and picks a blocker (or Guards, once per match).
- Strike order: an attacking Berserker always strikes first (First Blood). Otherwise the element edge strikes first. With no edge, the attacker strikes first.
- The card you attacked with is tired: it can't block on your opponent's next turn.
- Guardian Retaliate: a knocked-out Guardian still hits back, at half damage.
- 3-minute clock per player for the whole match (runs only on your moves); after that, 5 seconds per move.
- Win at 5 knockouts; 20-turn limit (then most knockouts, then HP).
- Balance (10,000 AI matches): types 48.6–51.0%, elements 49.4–51.9%, classes 49.0–51.3%, first attacker wins 48.3%, attacker and blocker each knocked out about 35% of the time, about 11 turns per match. Outlier: Light/Dark Vanguards (up to 64%).
