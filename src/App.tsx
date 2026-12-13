import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, MotionConfig, motion } from 'motion/react';
import {
  CARD_TYPES, ELEMENTS, RULES, randomDeck, type CardDef, type MatchState,
} from './engine';
import { CORE_ASSETS, ELEMENT_ICON_ASSETS, cardArtUrl, preloadEssentialAssets, type PreloadProgress } from './game/assets';
import { BattleAB } from './game/BattleAB';
import { Card, SafeIcon } from './game/Card';
import { CardDetailModal, type InspectedCard } from './game/CardDetailModal';
import { playSound, vibrate } from './game/feedback';
import { LoadingScreen } from './game/LoadingScreen';
import {
  SettingsContext, loadSettings, setLiveSettings, useSettings, type GameSettings,
} from './game/settings';
import { SettingsModal } from './game/SettingsModal';
import { ELEMENT_STYLE, TYPE_INFO, abilityText, beatsText, cardTitle, randomName } from './game/theme';
import { FONTS } from './game/tokens';

type Screen =
  | { kind: 'home' }
  | { kind: 'matchmaking' }
  | { kind: 'battle'; decks: [CardDef[], CardDef[]]; seed: number; opponent: string }
  | { kind: 'result'; state: MatchState; opponent: string };

const newSeed = () => Math.floor(Math.random() * 2 ** 31);

function HowToPlay({ onClose }: { onClose: () => void }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12 }}
      transition={{ duration: 0.2 }}
      className="absolute inset-0 z-40 flex flex-col bg-[#09090f]/98 backdrop-blur-md"
    >
      <header className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <h2 className="text-base font-bold tracking-wide text-amber-200" style={{ fontFamily: FONTS.display }}>
          How to Play
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200 active:bg-white/20"
        >
          Close
        </button>
      </header>
      <div className="flex-1 overflow-y-auto px-4 py-4 text-sm leading-relaxed text-zinc-300">
        <ol className="list-decimal space-y-2 pl-4">
          <li>Players take turns. On your turn you <b className="text-white">attack</b>: pick a card and it&apos;s shown face up.</li>
          <li>Your opponent sees the attacker and picks one of their cards to <b className="text-white">block</b> (or Guard). On their turn, you block.</li>
          <li>Damage = ATK × element: <b className="text-emerald-300">×{RULES.strong}</b> if strong, <b className="text-red-300">×{RULES.resisted}</b> if resisted, otherwise ×1 (rounded down, minus Armor).</li>
          <li>Who strikes first: an attacking <b className="text-white">Berserker</b> always does (First Blood). Otherwise the card with the element edge does. With no edge, the <b className="text-white">attacker</b> does. A card knocked out first can&apos;t hit back.</li>
          <li>The card you attacked with is <b className="text-white">tired</b> and can&apos;t block on your opponent&apos;s next turn.</li>
          <li>A <b className="text-white">Guardian</b> still hits back when knocked out, at half damage (Retaliate).</li>
          <li><b className="text-white">Guard</b> once per match, only when blocking: heal +{RULES.guardHeal}, take half damage, no hit back.</li>
          <li>Each player has a {Math.round(RULES.abTimeBankSeconds / 60)}-minute clock for the whole match. It only runs on your moves. When it&apos;s empty you get {RULES.abOutOfTimeSeconds} seconds per move.</li>
          <li>Knock out {RULES.knockoutsToWin} cards to win. After {RULES.abMaxTurns} turns, more knockouts wins, then more HP left.</li>
          <li>+{RULES.synergyBonus} ATK with 2+ cards of the same class in hand. +{RULES.lastStandBonus} ATK after you lose {RULES.lastStandAfterLost} cards.</li>
        </ol>
        <h3 className="mb-2 mt-5 font-bold text-amber-200" style={{ fontFamily: FONTS.display }}>
          Card Types
        </h3>
        <ul className="space-y-2">
          {CARD_TYPES.map((t) => (
            <li key={t}>
              <b className="text-white">{TYPE_INFO[t].label} · {TYPE_INFO[t].ability}:</b>{' '}
              {abilityText(t, 'attackBlock')}
            </li>
          ))}
        </ul>
        <h3 className="mb-2 mt-5 font-bold text-amber-200" style={{ fontFamily: FONTS.display }}>
          Elements
        </h3>
        <ul className="space-y-1.5">
          {ELEMENTS.map((e) => (
            <li key={e} className="flex items-center gap-2">
              <SafeIcon
                src={ELEMENT_ICON_ASSETS[e]}
                alt={ELEMENT_STYLE[e].label}
                fallback={ELEMENT_STYLE[e].glyph}
                className="h-4 w-4 shrink-0"
              />
              <span>
                <b className="text-white">{ELEMENT_STYLE[e].label}</b> beats {beatsText(e)}
              </span>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs text-zinc-400">
          Light and Dark beat each other and are neutral against every nature element. Max {RULES.maxLightDark} Light/Dark cards per deck. Hold any card anywhere to inspect it full size.
        </p>
      </div>
    </motion.div>
  );
}

function Home({
  deck,
  onShuffle,
  onPlay,
  onOpenSettings,
}: {
  deck: CardDef[];
  onShuffle: () => void;
  onPlay: () => void;
  onOpenSettings: () => void;
}) {
  const { settings } = useSettings();
  const [help, setHelp] = useState(false);
  const [inspected, setInspected] = useState<InspectedCard | null>(null);

  return (
    <motion.div
      key="home"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: settings.reducedMotion ? 0.12 : 0.25 }}
      className="relative flex h-full flex-col overflow-hidden px-5 py-5"
    >
      {/* Subtle atmospheric stone background */}
      <div className="pointer-events-none absolute inset-0 z-0" aria-hidden="true">
        <img
          src={CORE_ASSETS.tableBg}
          alt=""
          className="h-full w-full object-cover opacity-25"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse at 50% 25%, rgba(212,160,23,0.16) 0%, rgba(9,9,15,0.88) 55%, rgba(7,7,12,0.98) 100%)',
          }}
        />
      </div>

      {/* Top utility row */}
      <div className="relative z-10 flex items-center justify-between">
        <span className="rounded-full border border-amber-400/30 bg-amber-400/10 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-amber-300">
          Attack &amp; Block
        </span>
        <button
          type="button"
          onClick={() => {
            playSound('tap');
            onOpenSettings();
          }}
          aria-label="Settings"
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-black/50 text-base text-zinc-200 backdrop-blur-sm active:scale-95 active:bg-white/15"
        >
          ⚙
        </button>
      </div>

      {/* Title Emblem */}
      <div className="relative z-10 mt-3 text-center">
        <h1
          className="bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-[34px] font-black leading-none tracking-[0.12em] text-transparent drop-shadow-[0_4px_14px_rgba(212,160,23,0.35)]"
          style={{ fontFamily: FONTS.display }}
        >
          NINEFOLD
        </h1>
        <div
          className="mt-1 text-xs font-bold tracking-[0.42em] text-zinc-300"
          style={{ fontFamily: FONTS.display }}
        >
          LEGENDS
        </div>
      </div>

      {/* Your Deck */}
      <div className="relative z-10 mt-6 rounded-2xl border border-white/12 bg-black/45 p-3.5 backdrop-blur-md">
        <div className="mb-2.5 flex items-center justify-between">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-zinc-200">
              Your Deck · 10 Cards
            </span>
            <p className="text-[11px] text-zinc-400">Tap or hold any card to inspect</p>
          </div>
          <button
            type="button"
            onClick={() => {
              playSound('deal');
              vibrate('tap');
              onShuffle();
            }}
            className="rounded-lg border border-amber-400/35 bg-amber-400/10 px-2.5 py-1.5 text-xs font-bold text-amber-300 active:scale-95 active:bg-amber-400/20"
          >
            New deck
          </button>
        </div>
        <div className="grid grid-cols-5 justify-items-center gap-2">
          {deck.map((c, idx) => (
            <motion.div
              key={c.id}
              initial={settings.reducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: settings.reducedMotion ? 0 : idx * 0.025, duration: 0.22 }}
            >
              <Card
                def={c}
                size="mini"
                onClick={() => setInspected({ def: c })}
                onInspect={(def) => setInspected({ def })}
              />
            </motion.div>
          ))}
        </div>
      </div>

      {/* Primary CTA Actions */}
      <div className="relative z-10 mt-auto flex flex-col gap-2.5 pt-4">
        <button
          type="button"
          onClick={() => {
            playSound('attack');
            vibrate('attack');
            onPlay();
          }}
          className="rounded-2xl bg-gradient-to-b from-amber-300 via-amber-400 to-amber-500 py-4 text-base font-black tracking-[0.14em] text-black shadow-[0_8px_24px_rgba(245,184,46,0.35)] transition-transform active:scale-[0.98]"
          style={{ fontFamily: FONTS.display }}
        >
          PLAY MATCH
        </button>
        <button
          type="button"
          onClick={() => {
            playSound('tap');
            setHelp(true);
          }}
          className="rounded-2xl border border-white/15 bg-white/[0.04] py-3 text-sm font-semibold text-zinc-200 backdrop-blur-sm active:bg-white/10"
        >
          How to play
        </button>
      </div>

      <AnimatePresence>{help && <HowToPlay onClose={() => setHelp(false)} />}</AnimatePresence>
      <AnimatePresence>
        {inspected && <CardDetailModal card={inspected} onClose={() => setInspected(null)} />}
      </AnimatePresence>
    </motion.div>
  );
}

function Matchmaking({
  onFound,
  onCancel,
}: {
  onFound: (name: string) => void;
  onCancel: () => void;
}) {
  const { settings } = useSettings();
  const [name, setName] = useState<string | null>(null);

  useEffect(() => {
    const t1 = window.setTimeout(() => {
      playSound('deal');
      vibrate('tap');
      setName(randomName());
    }, 1400 + Math.random() * 1400);
    return () => window.clearTimeout(t1);
  }, []);

  useEffect(() => {
    if (!name) return;
    const t2 = window.setTimeout(() => onFound(name), 1200);
    return () => window.clearTimeout(t2);
  }, [name, onFound]);

  return (
    <motion.div
      key="matchmaking"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: settings.reducedMotion ? 0.12 : 0.25 }}
      className="relative flex h-full flex-col items-center justify-center gap-4 overflow-hidden px-6 text-center"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-80 w-80 rounded-full opacity-20 blur-3xl"
        style={{
          background: name
            ? 'radial-gradient(circle, #34D399 0%, transparent 70%)'
            : 'radial-gradient(circle, #D4A017 0%, transparent 70%)',
        }}
      />

      {!name ? (
        <>
          <motion.div
            animate={settings.reducedMotion ? undefined : { rotate: 360 }}
            transition={{ repeat: Infinity, duration: 4, ease: 'linear' }}
            className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-400/25 border-t-amber-400 shadow-[0_0_24px_rgba(245,184,46,0.25)]"
          >
            <div className="h-3 w-3 rounded-full bg-amber-300" />
          </motion.div>
          <div
            className="text-lg font-bold tracking-wide text-amber-100"
            style={{ fontFamily: FONTS.display }}
          >
            Finding an opponent…
          </div>
          <p className="text-xs text-zinc-400">Matching decks &amp; preparing the table</p>
          <button
            type="button"
            onClick={onCancel}
            className="mt-4 rounded-xl border border-white/15 bg-white/5 px-6 py-2.5 text-sm font-semibold text-zinc-200 active:bg-white/15"
          >
            Cancel
          </button>
        </>
      ) : (
        <motion.div
          initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex flex-col items-center gap-3"
        >
          <div className="text-xs font-bold uppercase tracking-[0.26em] text-emerald-400">
            Opponent Found
          </div>
          <div
            className="flex h-20 w-20 items-center justify-center rounded-full border-2 border-amber-400/60 bg-gradient-to-b from-zinc-700 to-zinc-900 text-3xl font-black text-amber-200 shadow-[0_0_30px_rgba(245,184,46,0.3)]"
            style={{ fontFamily: FONTS.display }}
          >
            {name[0].toUpperCase()}
          </div>
          <div className="text-xl font-bold text-white">{name}</div>
          <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-zinc-300">
            {`${Math.round(RULES.abTimeBankSeconds / 60)}-minute clock each`}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
}

function Result({
  state,
  opponent,
  onAgain,
  onHome,
}: {
  state: MatchState;
  opponent: string;
  onAgain: () => void;
  onHome: () => void;
}) {
  const { settings } = useSettings();
  const [me, opp] = state.players;
  const isWin = state.winner === 0;
  const isLoss = state.winner === 1;
  const title = isWin ? 'VICTORY' : isLoss ? 'DEFEAT' : 'DRAW';
  const color = isWin
    ? 'bg-gradient-to-b from-amber-100 via-amber-300 to-amber-500 bg-clip-text text-transparent'
    : isLoss
      ? 'text-red-400'
      : 'text-zinc-200';

  return (
    <motion.div
      key="result"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: settings.reducedMotion ? 0.14 : isLoss ? 0.45 : 0.28 }}
      className="relative flex h-full flex-col overflow-hidden px-5 py-6"
    >
      {/* Victory golden celebration burst / Defeat calm shadow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-72 opacity-35 blur-3xl"
        style={{
          background: isWin
            ? 'radial-gradient(circle at 50% 25%, #F5B82E 0%, transparent 70%)'
            : isLoss
              ? 'radial-gradient(circle at 50% 25%, #991B1B 0%, transparent 70%)'
              : 'radial-gradient(circle at 50% 25%, #64748B 0%, transparent 70%)',
        }}
      />

      <motion.div
        initial={settings.reducedMotion ? false : isWin ? { scale: 0.85, y: -12 } : { opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        transition={{ duration: settings.reducedMotion ? 0.12 : 0.38 }}
        className="relative z-10 mt-6 text-center"
      >
        <div
          className={`text-4xl font-black tracking-[0.14em] ${color}`}
          style={{ fontFamily: FONTS.display }}
        >
          {title}
        </div>
        <div className="mt-1.5 text-sm text-zinc-300">
          vs <b className="text-white">{opponent}</b> · {state.round} turns
        </div>

        <div className="mt-5 flex justify-center gap-10">
          <div className="rounded-2xl border border-amber-400/25 bg-white/[0.04] px-6 py-3">
            <div className="text-3xl font-black text-amber-300" style={{ fontFamily: FONTS.display }}>
              {opp.lost}
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Your KOs</div>
          </div>
          <div className="rounded-2xl border border-red-400/20 bg-white/[0.04] px-6 py-3">
            <div className="text-3xl font-black text-red-400" style={{ fontFamily: FONTS.display }}>
              {me.lost}
            </div>
            <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Their KOs</div>
          </div>
        </div>
      </motion.div>

      <div className="relative z-10 mt-5 min-h-0 flex-1 overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.04] p-3.5">
        <div className="mb-2.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          Round Log
        </div>
        <ul className="space-y-2 text-xs">
          {state.log.map((e) => (
            <li
              key={e.round}
              className="flex items-center justify-between gap-2 rounded-lg bg-black/35 px-2.5 py-1.5"
            >
              <span className="w-6 font-bold text-zinc-500">R{e.round}</span>
              <span className="flex min-w-0 flex-1 items-center gap-1 truncate text-zinc-200">
                <SafeIcon
                  src={ELEMENT_ICON_ASSETS[e.cards[0].element]}
                  alt={ELEMENT_STYLE[e.cards[0].element].label}
                  fallback={ELEMENT_STYLE[e.cards[0].element].glyph}
                  className="h-3.5 w-3.5 shrink-0"
                />
                <span className="truncate">{cardTitle(e.cards[0])}</span>
                {e.actions[0].kind === 'guard' && <span aria-label="Guard">🛡</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1.5 tabular-nums">
                <span className={e.knockedOut[1] ? 'font-extrabold text-emerald-400' : 'text-zinc-300'}>
                  {e.damage[0]}
                </span>
                <span className="text-zinc-600">:</span>
                <span className={e.knockedOut[0] ? 'font-extrabold text-red-400' : 'text-zinc-300'}>
                  {e.damage[1]}
                </span>
              </span>
              <span className="flex min-w-0 flex-1 items-center justify-end gap-1 truncate text-zinc-200">
                {e.actions[1].kind === 'guard' && <span aria-label="Guard">🛡</span>}
                <span className="truncate">{cardTitle(e.cards[1])}</span>
                <SafeIcon
                  src={ELEMENT_ICON_ASSETS[e.cards[1].element]}
                  alt={ELEMENT_STYLE[e.cards[1].element].label}
                  fallback={ELEMENT_STYLE[e.cards[1].element].glyph}
                  className="h-3.5 w-3.5 shrink-0"
                />
              </span>
            </li>
          ))}
        </ul>
      </div>

      <div className="relative z-10 mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={() => {
            playSound('tap');
            onHome();
          }}
          className="flex-1 rounded-2xl border border-white/15 bg-white/5 py-3.5 text-sm font-semibold text-white active:bg-white/15"
        >
          Home
        </button>
        <button
          type="button"
          onClick={() => {
            playSound('attack');
            vibrate('attack');
            onAgain();
          }}
          className="flex-[1.4] rounded-2xl bg-gradient-to-b from-amber-300 to-amber-500 py-3.5 text-sm font-black tracking-wider text-black shadow-lg active:scale-[0.98]"
          style={{ fontFamily: FONTS.display }}
        >
          PLAY AGAIN
        </button>
      </div>
    </motion.div>
  );
}

export default function App() {
  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const [deck, setDeck] = useState<CardDef[]>(() => randomDeck(newSeed()));
  const [screen, setScreen] = useState<Screen>({ kind: 'home' });
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState<PreloadProgress>({
    loaded: 0,
    total: 1,
    ratio: 0,
    failed: 0,
  });

  const updateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      setLiveSettings(next);
      return next;
    });
  }, []);

  // Preload first-match essential assets once on launch.
  useEffect(() => {
    let active = true;
    const priority = deck.map((c) => cardArtUrl(c)).filter((u): u is string => Boolean(u));
    const minHold = new Promise((r) => window.setTimeout(r, 320));
    Promise.all([
      preloadEssentialAssets((p) => {
        if (active) setProgress(p);
      }, priority),
      minHold,
    ]).then(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startBattle = useCallback(
    (opponent: string) => {
      setScreen({ kind: 'battle', decks: [deck, randomDeck(newSeed())], seed: newSeed(), opponent });
    },
    [deck],
  );

  return (
    <SettingsContext.Provider value={{ settings, updateSettings }}>
      <MotionConfig reducedMotion={settings.reducedMotion ? 'always' : 'user'}>
        <div
          data-reduced-motion={settings.reducedMotion ? 'true' : 'false'}
          className="relative mx-auto h-[100dvh] max-w-[430px] overflow-hidden bg-[#07070c] text-white shadow-[0_0_80px_rgba(0,0,0,0.9)]"
        >
          {!ready ? (
            <LoadingScreen progress={progress} reducedMotion={settings.reducedMotion} />
          ) : (
            <AnimatePresence mode="wait">
              {screen.kind === 'home' && (
                <Home
                  key="home"
                  deck={deck}
                  onShuffle={() => setDeck(randomDeck(newSeed()))}
                  onPlay={() => setScreen({ kind: 'matchmaking' })}
                  onOpenSettings={() => setSettingsOpen(true)}
                />
              )}
              {screen.kind === 'matchmaking' && (
                <Matchmaking
                  key="matchmaking"
                  onFound={startBattle}
                  onCancel={() => setScreen({ kind: 'home' })}
                />
              )}
              {screen.kind === 'battle' && (
                <motion.div
                  key={`battle-${screen.seed}`}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: settings.reducedMotion ? 0.12 : 0.22 }}
                  className="h-full"
                >
                  <BattleAB
                    decks={screen.decks}
                    seed={screen.seed}
                    opponent={screen.opponent}
                    onEnd={(state) => setScreen({ kind: 'result', state, opponent: screen.opponent })}
                    onQuit={() => setScreen({ kind: 'home' })}
                    onOpenSettings={() => setSettingsOpen(true)}
                  />
                </motion.div>
              )}
              {screen.kind === 'result' && (
                <Result
                  key="result"
                  state={screen.state}
                  opponent={screen.opponent}
                  onAgain={() => setScreen({ kind: 'matchmaking' })}
                  onHome={() => setScreen({ kind: 'home' })}
                />
              )}
            </AnimatePresence>
          )}

          <AnimatePresence>
            {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
          </AnimatePresence>
        </div>
      </MotionConfig>
    </SettingsContext.Provider>
  );
}
