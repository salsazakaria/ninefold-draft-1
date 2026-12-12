# Ninefold Legends — V1 prototype

A single-player elemental card battle game for Android (Capacitor), built with Vite + React + TypeScript.

V1 scope: no backend, no art, no accounts. This repo currently holds the rules engine, a simple AI and a balance simulation.

## Commands

```bash
npm install
npm run dev        # play in the browser at localhost
npm test           # run the engine tests
npm run simulate   # run 20,000 AI-vs-AI matches and print balance stats
```

## Where things live

- `src/engine/rules.ts` — every tunable number (deck size, multipliers, bonuses) and the element chart
- `src/engine/cards.ts` — the 45 placeholder origin cards and deck rules
- `src/engine/match.ts` — match setup and round resolution
- `src/engine/ai.ts` — AI opponents (random, smart)
- `scripts/simulate.ts` — balance simulation

## Rules in short

- Deck: 10 cards, one per lineage. Hand: 5, refilled after a knockout.
- Each round both players play a card face down; both hit at once: damage = ATK × element multiplier (×1.5 strong, ×0.5 resisted, ×0.75 same element), rounded down.
- Class synergy (+1 ATK), Rest (once, heal +3), Last stand (+1 ATK after losing 4).
- Win by knocking out 5 cards. If both reach 5 in the same round, more HP left wins. After 12 rounds: more knockouts, then more HP.
