import { useEffect, useState } from 'react';
import {
  RULES, randomDeck, type CardDef, type GameMode, type MatchState,
} from './engine';
import { Battle } from './game/Battle';
import { BattleAB } from './game/BattleAB';
import { Card } from './game/Card';
import { ELEMENT_STYLE, TYPE_INFO, abilityText, beatsText, randomName } from './game/theme';
import { ELEMENTS, CARD_TYPES } from './engine';

type Screen =
  | { kind: 'home' }
  | { kind: 'matchmaking' }
  | { kind: 'battle'; decks: [CardDef[], CardDef[]]; seed: number; opponent: string; mode: GameMode }
  | { kind: 'result'; state: MatchState; opponent: string };

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function HowToPlay({ onClose, mode }: { onClose: () => void; mode: GameMode }) {
  return (
    <div className="absolute inset-0 z-30 flex flex-col bg-[#0b0b10]">
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <h2 className="text-base font-bold">How to play</h2>
        <button type="button" onClick={onClose} className="rounded-lg px-2 py-1 text-sm text-zinc-400 active:bg-white/10">Close</button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-4 text-sm leading-relaxed text-zinc-300">
        {mode === 'attackBlock' ? (
          <ol className="list-decimal space-y-2 pl-4">
            <li>Players take turns. On your turn you <b>attack</b>: pick a card and it's shown face up.</li>
            <li>Your opponent sees the attacker and picks one of their cards to <b>block</b> (or Guard). On their turn, you block.</li>
            <li>Damage = ATK × element: ×{RULES.strong} if strong, ×{RULES.resisted} if resisted, otherwise ×1.</li>
            <li>Who strikes first: an attacking <b>Berserker</b> always does (First Blood). Otherwise the card with the element edge does. With no edge, the <b>attacker</b> does. A card knocked out first can't hit back.</li>
            <li>The card you attacked with is <b>tired</b> and can't block on your opponent's next turn.</li>
            <li>A <b>Guardian</b> still hits back when knocked out, at half damage (Retaliate).</li>
            <li><b>Guard</b> once per match, only when blocking: heal +{RULES.guardHeal}, take half damage, no hit back.</li>
            <li>Each player has a {Math.round(RULES.abTimeBankSeconds / 60)}-minute clock for the whole match. It only runs on your moves. When it's empty you get {RULES.abOutOfTimeSeconds} seconds per move.</li>
            <li>Knock out {RULES.knockoutsToWin} cards to win. After {RULES.abMaxTurns} turns, more knockouts wins, then more HP left.</li>
            <li>+{RULES.synergyBonus} ATK with 2+ cards of the same class in hand. +{RULES.lastStandBonus} ATK after you lose {RULES.lastStandAfterLost} cards.</li>
          </ol>
        ) : (
          <ol className="list-decimal space-y-2 pl-4">
            <li>Each round you and your opponent pick a card from your hand of {RULES.handSize} at the same time, within {RULES.pickSeconds} seconds.</li>
            <li>The cards clash. Damage = ATK × element: ×{RULES.strong} if strong, ×{RULES.resisted} if resisted, otherwise ×1.</li>
            <li>The card with the element edge strikes first. If it knocks the other card out, that card never hits back.</li>
            <li>A card at 0 HP is knocked out. Damaged cards go back to your hand and stay face up, so your opponent can see them.</li>
            <li>First to knock out {RULES.knockoutsToWin} cards wins. After {RULES.maxRounds} rounds, more knockouts wins, then more HP left.</li>
            <li><b>Guard</b> once per match: heal +{RULES.guardHeal}, take half damage, but don't attack.</li>
            <li>+{RULES.synergyBonus} ATK with 2+ cards of the same class in hand. +{RULES.lastStandBonus} ATK after you lose {RULES.lastStandAfterLost} cards.</li>
          </ol>
        )}
        <h3 className="mb-2 mt-5 font-bold text-white">Types</h3>
        <ul className="space-y-2">
          {CARD_TYPES.map((t) => (
            <li key={t}><b className="text-white">{TYPE_INFO[t].label} · {TYPE_INFO[t].ability}:</b> {abilityText(t, mode)}</li>
          ))}
        </ul>
        <h3 className="mb-2 mt-5 font-bold text-white">Elements</h3>
        <ul className="space-y-1">
          {ELEMENTS.map((e) => (
            <li key={e}>{ELEMENT_STYLE[e].glyph} <b className="text-white">{ELEMENT_STYLE[e].label}</b> beats {beatsText(e)}</li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-500">Light and Dark are neutral against every nature element. Max {RULES.maxLightDark} Light/Dark cards per deck.</p>
      </div>
    </div>
  );
}

function Home({ deck, mode, onMode, onShuffle, onPlay }: {
  deck: CardDef[]; mode: GameMode; onMode: (m: GameMode) => void; onShuffle: () => void; onPlay: () => void;
}) {
  const [help, setHelp] = useState(false);
  return (
    <div className="relative flex h-full flex-col px-5 py-6">
      <div className="mt-6 text-center">
        <div className="text-[11px] font-bold uppercase tracking-[0.4em] text-amber-400">Prototype V1</div>
        <h1 className="mt-1 text-3xl font-black tracking-tight">NINEFOLD</h1>
        <div className="text-sm font-semibold tracking-[0.3em] text-zinc-400">LEGENDS</div>
      </div>

      <div className="mt-8">
        <div className="mb-2 flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wide text-zinc-400">Your deck · 10 cards</span>
          <button type="button" onClick={onShuffle} className="rounded-lg px-2 py-1 text-xs text-amber-300 active:bg-white/10">New random deck</button>
        </div>
        <div className="grid grid-cols-5 justify-items-center gap-2">
          {deck.map((c) => <Card key={c.id} def={c} size="mini" />)}
        </div>
      </div>

      <div className="mt-6">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">Mode</div>
        <div className="grid grid-cols-2 gap-2">
          {([['attackBlock', 'Attack & Block', 'Take turns. 3-min clock each.'], ['classic', 'Classic', 'Both pick at once. 14s per pick.']] as const).map(([m, name, desc]) => (
            <button key={m} type="button" onClick={() => onMode(m)}
              className={`rounded-xl border px-3 py-2 text-left ${mode === m ? 'border-amber-400 bg-amber-400/10' : 'border-white/15'}`}>
              <div className="text-sm font-bold">{name}{m === 'attackBlock' && <span className="ml-1 text-[10px] text-amber-300">new</span>}</div>
              <div className="text-[10px] leading-snug text-zinc-400">{desc}</div>
            </button>
          ))}
        </div>
      </div>

      <div className="mt-auto flex flex-col gap-2">
        <button type="button" onClick={onPlay} className="rounded-2xl bg-amber-400 py-4 text-base font-extrabold text-black active:bg-amber-300">
          Play
        </button>
        <button type="button" onClick={() => setHelp(true)} className="rounded-2xl border border-white/15 py-3 text-sm font-semibold active:bg-white/10">
          How to play
        </button>
      </div>
      {help && <HowToPlay mode={mode} onClose={() => setHelp(false)} />}
    </div>
  );
}

function Matchmaking({ mode, onFound, onCancel }: { mode: GameMode; onFound: (name: string) => void; onCancel: () => void }) {
  const [name, setName] = useState<string | null>(null);
  useEffect(() => {
    const t1 = window.setTimeout(() => setName(randomName()), 1500 + Math.random() * 2000);
    return () => window.clearTimeout(t1);
  }, []);
  useEffect(() => {
    if (!name) return;
    const t2 = window.setTimeout(() => onFound(name), 1300);
    return () => window.clearTimeout(t2);
  }, [name, onFound]);
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      {!name ? (
        <>
          <div className="h-12 w-12 animate-spin rounded-full border-4 border-zinc-700 border-t-amber-400" />
          <div className="text-base font-bold">Finding an opponent…</div>
          <button type="button" onClick={onCancel} className="mt-4 rounded-xl border border-white/15 px-5 py-2 text-sm">Cancel</button>
        </>
      ) : (
        <>
          <div className="text-xs uppercase tracking-widest text-emerald-400">Opponent found</div>
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-zinc-700 text-2xl font-bold">{name[0].toUpperCase()}</div>
          <div className="text-lg font-bold">{name}</div>
          <div className="text-xs text-zinc-500">{mode === 'attackBlock' ? `Attack & Block · ${Math.round(RULES.abTimeBankSeconds / 60)} min each` : `${RULES.maxRounds} rounds · ${RULES.pickSeconds}s per pick`}</div>
        </>
      )}
    </div>
  );
}

function Result({ state, opponent, onAgain, onHome }: { state: MatchState; opponent: string; onAgain: () => void; onHome: () => void }) {
  const [me, opp] = state.players;
  const title = state.winner === 0 ? 'Victory' : state.winner === 1 ? 'Defeat' : 'Draw';
  const color = state.winner === 0 ? 'text-amber-300' : state.winner === 1 ? 'text-red-400' : 'text-zinc-300';
  return (
    <div className="flex h-full flex-col px-5 py-6">
      <div className="mt-8 text-center">
        <div className={`text-4xl font-black ${color}`}>{title}</div>
        <div className="mt-2 text-sm text-zinc-400">vs {opponent} · {state.round} rounds</div>
        <div className="mt-4 flex justify-center gap-8">
          <div><div className="text-3xl font-black">{opp.lost}</div><div className="text-[11px] uppercase text-zinc-500">Your KOs</div></div>
          <div><div className="text-3xl font-black">{me.lost}</div><div className="text-[11px] uppercase text-zinc-500">Their KOs</div></div>
        </div>
      </div>
      <div className="mt-6 min-h-0 flex-1 overflow-y-auto rounded-xl bg-white/5 p-3">
        <div className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">Match log</div>
        <ul className="space-y-1.5 text-xs">
          {state.log.map((e) => (
            <li key={e.round} className="flex items-center gap-2">
              <span className="w-6 text-zinc-500">R{e.round}</span>
              <span>{ELEMENT_STYLE[e.cards[0].element].glyph} {TYPE_INFO[e.cards[0].type].letter}{e.actions[0].kind === 'guard' && '🛡'}</span>
              <span className={e.knockedOut[1] ? 'font-bold text-emerald-400' : 'text-zinc-300'}>{e.damage[0]}</span>
              <span className="text-zinc-600">vs</span>
              <span className={e.knockedOut[0] ? 'font-bold text-red-400' : 'text-zinc-300'}>{e.damage[1]}</span>
              <span>{ELEMENT_STYLE[e.cards[1].element].glyph} {TYPE_INFO[e.cards[1].type].letter}{e.actions[1].kind === 'guard' && '🛡'}</span>
            </li>
          ))}
        </ul>
      </div>
      <div className="mt-4 flex gap-2">
        <button type="button" onClick={onHome} className="flex-1 rounded-2xl border border-white/15 py-3 text-sm font-semibold">Home</button>
        <button type="button" onClick={onAgain} className="flex-[1.4] rounded-2xl bg-amber-400 py-3 text-sm font-extrabold text-black">Play again</button>
      </div>
    </div>
  );
}

export default function App() {
  const [deck, setDeck] = useState<CardDef[]>(() => randomDeck(newSeed()));
  const [mode, setMode] = useState<GameMode>('attackBlock');
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });

  const startBattle = (opponent: string) => {
    setScreen({ kind: 'battle', decks: [deck, randomDeck(newSeed())], seed: newSeed(), opponent, mode });
  };

  return (
    <div className="mx-auto h-[100dvh] max-w-[430px] overflow-hidden bg-[#0b0b10] text-white">
      {screen.kind === 'home' && (
        <Home deck={deck} mode={mode} onMode={setMode}
          onShuffle={() => setDeck(randomDeck(newSeed()))} onPlay={() => setScreen({ kind: 'matchmaking' })} />
      )}
      {screen.kind === 'matchmaking' && (
        <Matchmaking mode={mode} onFound={startBattle} onCancel={() => setScreen({ kind: 'home' })} />
      )}
      {screen.kind === 'battle' && (
        screen.mode === 'attackBlock' ? (
          <BattleAB key={screen.seed} decks={screen.decks} seed={screen.seed} opponent={screen.opponent}
            onEnd={(state) => setScreen({ kind: 'result', state, opponent: screen.opponent })}
            onQuit={() => setScreen({ kind: 'home' })} />
        ) : <Battle key={screen.seed} decks={screen.decks} seed={screen.seed} opponent={screen.opponent}
          onEnd={(state) => setScreen({ kind: 'result', state, opponent: screen.opponent })}
          onQuit={() => setScreen({ kind: 'home' })} />
      )}
      {screen.kind === 'result' && (
        <Result state={screen.state} opponent={screen.opponent}
          onAgain={() => setScreen({ kind: 'matchmaking' })} onHome={() => setScreen({ kind: 'home' })} />
      )}
    </div>
  );
}
