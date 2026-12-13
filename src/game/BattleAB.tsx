// Attack & Block battle screen with 2.5D painted table, PixiJS element particles,
// animated clash presentation, sound/vibration hooks, and card detail inspection.
// Core game flow (phases, clocks, turn order, engine calls) is preserved verbatim.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RULES, attackValue, blockers, chooseAttack, chooseBlock, createMatch, createRng, resolveRound,
  type Action, type CardDef, type CardInstance, type MatchState, type PlayerState,
} from '../engine';
import { CORE_ASSETS, isAssetFailed, markAssetFailed } from './assets';
import {
  BattleSlot, Bubble, DeckPile, ElementChartButton, ElementChartSheet, Empty, Label, Row, Won,
} from './Board';
import { Card, CardBack } from './Card';
import { CardDetailModal, type InspectedCard } from './CardDetailModal';
import { abPreview, buildClash, buildSteps, type ClashView } from './clash';
import { playSound, vibrate } from './feedback';
import { ParticlesOverlay, type ParticlesHandle } from './ParticlesOverlay';
import { useSettings } from './settings';
import { ELEMENT_STYLE, EMOTES, TYPE_INFO, abilityText, beatsText, cardTitle, weakToText } from './theme';
import { FONTS, MOTION } from './tokens';

interface Props {
  decks: [CardDef[], CardDef[]];
  seed: number;
  opponent: string;
  onEnd: (state: MatchState) => void;
  onQuit: () => void;
  onOpenSettings: () => void;
}

const TICK = 250;

const fmt = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function Clock({
  seconds,
  grace,
  active,
  label,
}: {
  seconds: number;
  grace: number;
  active: boolean;
  label: string;
}) {
  const out = seconds <= 0;
  const low = active && (out || seconds <= 20);
  return (
    <div className="flex flex-col items-center">
      <Label>{label}</Label>
      <span
        className={`rounded-md px-1.5 py-0.5 text-[13px] font-extrabold tabular-nums transition-colors ${
          active ? 'bg-black/65 ring-1 ring-amber-400/40' : 'bg-black/30'
        } ${low ? 'text-red-400 animate-pulse' : active ? 'text-white' : 'text-zinc-400'}`}
      >
        {out ? `${Math.max(0, Math.ceil(grace))}s` : fmt(seconds)}
      </span>
    </div>
  );
}

function Badges({
  top,
  bottom,
}: {
  top: { text: string; strong: boolean };
  bottom: { text: string; strong: boolean };
}) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[20px] z-20 flex flex-col items-center gap-0.5">
      <span
        className={`whitespace-nowrap rounded px-1 py-px text-[9px] font-extrabold shadow ${
          top.strong ? 'bg-emerald-400 text-black' : 'bg-black/85 text-emerald-300 ring-1 ring-emerald-400/40'
        }`}
      >
        {top.text}
      </span>
      <span
        className={`whitespace-nowrap rounded px-1 py-px text-[9px] font-extrabold shadow ${
          bottom.strong ? 'bg-red-500 text-white' : 'bg-black/85 text-red-300 ring-1 ring-red-400/40'
        }`}
      >
        {bottom.text}
      </span>
    </div>
  );
}

export function BattleAB({ decks, seed, opponent, onEnd, onQuit, onOpenSettings }: Props) {
  const { settings } = useSettings();
  const [state, setState] = useState<MatchState>(() => createMatch(decks, seed, 'attackBlock'));
  const [selected, setSelected] = useState<string | null>(null);
  const [buffTarget, setBuffTarget] = useState<string | null>(null);
  const [incoming, setIncoming] = useState<Action | null>(null); // the AI's attack, waiting for my block
  const [myAttack, setMyAttack] = useState<Action | null>(null); // my attack, waiting for the AI's block
  const [clash, setClash] = useState<ClashView | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [banks, setBanks] = useState<[number, number]>([RULES.abTimeBankSeconds, RULES.abTimeBankSeconds]);
  const [grace, setGrace] = useState<number>(RULES.abOutOfTimeSeconds);
  const [myEmote, setMyEmote] = useState<string | null>(null);
  const [oppEmote, setOppEmote] = useState<string | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const [inspected, setInspected] = useState<InspectedCard | null>(null);
  const [tableBroken, setTableBroken] = useState(() => isAssetFailed(CORE_ASSETS.tableBg));
  const [flashColor, setFlashColor] = useState<string | null>(null);

  const particlesRef = useRef<ParticlesHandle | null>(null);
  const rng = useRef(createRng(seed ^ 0x2f6b3a11));
  const bankRef = useRef(banks[0]);
  bankRef.current = banks[0];

  // Opening deal sound
  useEffect(() => {
    playSound('deal');
  }, [seed]);

  const me = state.players[0];
  const opp = state.players[1];
  const iAttack = state.attacker === 0;
  // Phases: my attack pick, AI picking its block, AI picking its attack, my block pick, clash.
  const phase: 'attack' | 'aiBlock' | 'aiAttack' | 'block' | 'clash' | 'over' =
    clash ? 'clash' : state.winner !== null ? 'over'
      : iAttack ? (myAttack ? 'aiBlock' : 'attack')
        : (incoming ? 'block' : 'aiAttack');
  const myMove = phase === 'attack' || phase === 'block';

  const attackerCard = incoming ? opp.hand.find((c) => c.uid === incoming.uid) ?? null : null;
  const myBlockers = useMemo(() => new Set(blockers(state, 0).map((c) => c.uid)), [state]);
  const sel = myMove ? me.hand.find((c) => c.uid === selected) ?? null : null;
  const guardsLeft = RULES.guardsPerMatch - me.guardsUsed;

  const steps = useMemo(() => (clash ? buildSteps(clash) : []), [clash]);
  const step = clash ? steps[Math.min(stepIdx, steps.length - 1)] : undefined;
  const lastStep = stepIdx >= steps.length - 1;

  const buffChoices = useMemo(() => (
    sel && sel.def.type === 'support' && !sel.buffUsed
      ? me.hand.filter((c) => c.revealed && c.uid !== sel.uid)
      : []
  ), [sel, me.hand]);

  useEffect(() => {
    if (buffChoices.length === 0) { setBuffTarget(null); return; }
    setBuffTarget((cur) => (cur && buffChoices.some((c) => c.uid === cur)
      ? cur
      : buffChoices.reduce((b, c) => (c.def.atk + c.atkBonus > b.def.atk + b.atkBonus ? c : b)).uid));
  }, [buffChoices]);

  const showOppEmote = useCallback((text: string, delay = 0) => {
    window.setTimeout(() => {
      setOppEmote(text);
      window.setTimeout(() => setOppEmote(null), 2200);
    }, delay);
  }, []);

  /** Resolve the turn with both actions and start the clash steps. */
  const resolve = useCallback((mine: Action, theirs: Action) => {
    const acts: [Action, Action] = [mine, theirs];
    const next = resolveRound(state, acts);
    const view = buildClash(state, next, acts);
    setStepIdx(0);
    setClash(view);
    setState(next);
    setIncoming(null);
    setMyAttack(null);
    setSelected(null);
    if (Math.random() < 0.22) {
      const [m, t] = view.sides;
      showOppEmote(t.ko && !m.ko ? 'Oops' : m.ko && !t.ko ? 'Wow!' : EMOTES[Math.floor(Math.random() * 4)], 3500);
    }
  }, [state, showOppEmote]);

  const withBuff = useCallback((a: Action): Action => {
    const card = me.hand.find((c) => c.uid === a.uid);
    return card?.def.type === 'support' && buffTarget ? { ...a, buffTarget } : a;
  }, [me.hand, buffTarget]);

  /** My move: attack (my turn) or block / guard (their turn). Falls back to a random legal card. */
  const act = useCallback((kind: 'play' | 'guard', uid: string | null) => {
    if (phase === 'attack') {
      const card = me.hand.find((c) => c.uid === uid) ?? me.hand[Math.floor(Math.random() * me.hand.length)];
      playSound('attack');
      vibrate('attack');
      setMyAttack(withBuff({ kind: 'play', uid: card.uid }));
    } else if (phase === 'block' && incoming) {
      const ok = me.hand.filter((c) => myBlockers.has(c.uid));
      const card = ok.find((c) => c.uid === uid) ?? ok[Math.floor(Math.random() * ok.length)];
      const chosenKind = guardsLeft > 0 ? kind : 'play';
      playSound(chosenKind === 'guard' ? 'guard' : 'attack');
      vibrate(chosenKind === 'guard' ? 'guard' : 'attack');
      resolve(withBuff({ kind: chosenKind, uid: card.uid }), incoming);
    }
    setGrace(RULES.abOutOfTimeSeconds);
  }, [phase, me.hand, myBlockers, incoming, resolve, withBuff, guardsLeft]);

  // The AI "thinks" for a moment (using its own clock), then picks its attack or block.
  useEffect(() => {
    if (phase !== 'aiAttack' && phase !== 'aiBlock') return;
    const think = 1.2 + Math.random() * (phase === 'aiBlock' ? 3 : 2.5);
    const t = window.setTimeout(() => {
      setBanks(([m, o]) => [m, Math.max(0, o - think)]);
      if (phase === 'aiAttack') {
        playSound('attack');
        setIncoming(chooseAttack(state, 'smart', rng.current));
      } else if (myAttack) {
        resolve(myAttack, chooseBlock(state, myAttack, 'smart', rng.current));
      }
    }, think * 1000);
    return () => window.clearTimeout(t);
  }, [phase, state, myAttack, resolve]);

  // My clock runs only while it's my move. Once the bank is empty, each move gets a few seconds.
  useEffect(() => {
    if (!myMove) return;
    const t = window.setInterval(() => {
      if (bankRef.current > 0) setBanks(([m, o]) => [Math.max(0, m - TICK / 1000), o]);
      else setGrace((g) => g - TICK / 1000);
    }, TICK);
    return () => window.clearInterval(t);
  }, [myMove]);

  const actRef = useRef(act);
  actRef.current = act;
  useEffect(() => {
    if (myMove && banks[0] <= 0 && grace <= 0) actRef.current('play', selected);
  }, [myMove, banks, grace, selected]);

  const finishClash = useCallback(() => {
    setClash(null);
    setStepIdx(0);
    setGrace(RULES.abOutOfTimeSeconds);
    if (state.winner !== null) {
      playSound(state.winner === 0 ? 'win' : 'lose');
      vibrate(state.winner === 0 ? 'win' : 'lose');
      onEnd(state);
    }
  }, [state, onEnd]);

  // Sync PixiJS elemental particles, sound hooks, haptics, and impact flash with each clash step.
  useEffect(() => {
    if (!clash || !step) return;
    const targetNx = (target: 0 | 1) => (target === 1 ? 0.34 : 0.66);
    const targetNy = 0.45;

    const triggerHit = (hit: { target: 0 | 1; amount: number; heal?: boolean }, attackerIdx?: 0 | 1) => {
      const target = hit.target;
      const attacker = attackerIdx ?? (target === 0 ? 1 : 0);
      const atkSide = clash.sides[attacker];
      const tgtSide = clash.sides[target];

      if (hit.heal) {
        playSound(tgtSide.action === 'guard' ? 'guard' : 'endure');
        vibrate('guard');
        particlesRef.current?.burst({
          element: tgtSide.card.element,
          mult: 1,
          nx: targetNx(target),
          ny: targetNy,
          kind: 'heal',
        });
        return;
      }

      const isKo = Boolean(step.ko?.[target]);
      const mult = atkSide.mult;
      const isStrong = mult >= 1.45;

      // Delay impact slightly to align with the peak of the lunge animation.
      const delayMs = settings.reducedMotion ? 0 : 150;
      const timer = window.setTimeout(() => {
        if (isKo) {
          playSound('ko');
          vibrate('ko');
        } else if (isStrong) {
          playSound('strong-hit');
          vibrate('strong-hit');
        } else {
          playSound('hit');
          vibrate('hit');
        }

        particlesRef.current?.burst({
          element: atkSide.card.element,
          mult,
          nx: targetNx(target),
          ny: targetNy,
          kind: isKo ? 'ko' : 'hit',
        });

        if (!settings.reducedMotion && (isStrong || isKo)) {
          setFlashColor(ELEMENT_STYLE[atkSide.card.element].color);
          window.setTimeout(() => setFlashColor(null), 220);
        }
      }, delayMs);

      return () => window.clearTimeout(timer);
    };

    const cleanups: (() => void)[] = [];
    if (step.hit) {
      const c = triggerHit(step.hit, step.attacker);
      if (c) cleanups.push(c);
    }
    if (step.hit2) {
      const c = triggerHit(step.hit2);
      if (c) cleanups.push(c);
    }
    if (!step.hit && step.text.includes('Buffs')) {
      playSound('buff');
      const sideIdx = step.text.startsWith('Your') ? 0 : 1;
      particlesRef.current?.burst({
        element: clash.sides[sideIdx].card.element,
        mult: 1,
        nx: targetNx(sideIdx),
        ny: targetNy,
        kind: 'buff',
      });
    }

    return () => {
      cleanups.forEach((fn) => fn());
    };
  }, [clash, stepIdx, step, settings.reducedMotion]);

  // Auto-advance timer respects user's clash speed setting ('normal' | 'fast' | 'step').
  useEffect(() => {
    if (!clash) return;
    if (settings.clashSpeed === 'step') return;
    const stepMs = settings.clashSpeed === 'fast' ? MOTION.clashStepFastMs : MOTION.clashStepNormalMs;
    const endMs = settings.clashSpeed === 'fast' ? MOTION.clashEndFastMs : MOTION.clashEndNormalMs;
    const t = window.setTimeout(
      () => (lastStep ? finishClash() : setStepIdx((i) => i + 1)),
      lastStep ? endMs : stepMs,
    );
    return () => window.clearTimeout(t);
  }, [clash, stepIdx, lastStep, finishClash, settings.clashSpeed]);

  const tapClash = () => {
    playSound('tap');
    if (lastStep) {
      finishClash();
    } else if (settings.clashSpeed === 'step') {
      setStepIdx((i) => i + 1);
    } else {
      setStepIdx(steps.length - 1);
    }
  };

  const skipClash = () => {
    playSound('tap');
    if (lastStep) finishClash();
    else setStepIdx(steps.length - 1);
  };

  const sendEmote = (text: string) => {
    playSound('tap');
    setEmoteOpen(false);
    setMyEmote(text);
    window.setTimeout(() => setMyEmote(null), 2000);
    if (Math.random() < 0.4) showOppEmote(EMOTES[Math.floor(Math.random() * 4)], 1200 + Math.random() * 1200);
  };

  const inspectCard = useCallback((def: CardDef, hp?: number, atk?: number, atkBonus?: number) => {
    setInspected({ def, hp, atk, atkBonus });
  }, []);

  // Cards in the battle row are not shown in the rows.
  const inBattle = (c: CardInstance) =>
    (!!clash && clash.uids.includes(c.uid)) || c.uid === incoming?.uid || c.uid === myAttack?.uid;
  const split = (pl: PlayerState) => ({
    played: pl.hand.filter((c) => c.revealed && !inBattle(c)),
    hidden: pl.hand.filter((c) => !c.revealed && !inBattle(c)),
  });
  const mine = split(me);
  const theirs = split(opp);

  const canPick = (c: CardInstance) => phase === 'attack' || (phase === 'block' && myBlockers.has(c.uid));

  const handCard = (c: CardInstance) => {
    const pv = phase === 'block' && attackerCard && myBlockers.has(c.uid) ? abPreview(state, 1, attackerCard, c) : null;
    const isTired = state.tired.includes(c.uid) && !clash;
    return (
      <div key={c.uid} className="relative">
        <Card
          def={c.def}
          hp={c.hp}
          atk={attackValue(me, c)}
          atkBonus={c.atkBonus}
          size="hand"
          selected={selected === c.uid}
          dim={!canPick(c)}
          tired={isTired}
          onClick={canPick(c) ? () => setSelected(selected === c.uid ? null : c.uid) : undefined}
          onInspect={inspectCard}
        />
        {pv && (
          <Badges
            top={{ text: `${pv.atkDies ? 'KO' : 'hit'} ${pv.toAtk}`, strong: pv.atkDies }}
            bottom={{ text: `${pv.defDies ? 'die' : 'take'} ${pv.toDef}`, strong: pv.defDies }}
          />
        )}
      </div>
    );
  };

  const selCard = sel ? { def: sel.def, hp: sel.hp, atk: attackValue(me, sel), atkBonus: sel.atkBonus } : null;
  const myAttackCard = myAttack ? me.hand.find((c) => c.uid === myAttack.uid) : null;
  const turn = clash ? clash.round : Math.min(state.round + 1, RULES.abMaxTurns);
  const shownSteps = clash ? steps.slice(Math.max(0, stepIdx - 1), stepIdx + 1) : [];
  const roleMine = clash ? clash.attacker === 0 : iAttack;

  const dashed = (text: ReactNode) => (
    <div className="flex h-[134px] w-[96px] items-center justify-center rounded-[12px] border border-dashed border-amber-300/25 bg-black/35 px-2 text-center text-[11px] font-medium text-zinc-300 backdrop-blur-[2px]">
      {text}
    </div>
  );

  // Their battle slot
  const theirSlot = attackerCard
    ? { def: attackerCard.def, hp: attackerCard.hp, atk: attackValue(opp, attackerCard), atkBonus: attackerCard.atkBonus }
    : null;
  const theirPlaceholder =
    phase === 'aiAttack'
      ? dashed('Choosing an attack…')
      : phase === 'aiBlock'
        ? (
          <div className="relative">
            <CardBack size="battle" />
            <span className="absolute inset-x-0 bottom-2.5 rounded bg-black/75 py-0.5 text-center text-[11px] font-bold text-amber-300">
              Blocking…
            </span>
          </div>
        )
        : dashed('Their blocker');
  const mySlot = myAttackCard
    ? { def: myAttackCard.def, hp: myAttackCard.hp, atk: attackValue(me, myAttackCard), atkBonus: myAttackCard.atkBonus }
    : selCard;
  const myPlaceholder = dashed(
    phase === 'block' ? 'Pick a blocker' : phase === 'attack' ? 'Pick an attacker' : 'Waiting…',
  );

  return (
    <div className="relative flex h-full flex-col overflow-hidden bg-[#07070c]">
      {/* 2.5D Angled Painted Table Backdrop */}
      <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden" aria-hidden="true">
        <div className="table-stage absolute inset-0">
          {!tableBroken ? (
            <img
              src={CORE_ASSETS.tableBg}
              alt=""
              onError={() => {
                markAssetFailed(CORE_ASSETS.tableBg);
                setTableBroken(true);
              }}
              className="table-plane h-full w-full object-cover object-center"
            />
          ) : (
            <div
              className="table-plane h-full w-full"
              style={{
                background: 'radial-gradient(ellipse at 50% 48%, #2a2119 0%, #141218 52%, #07070c 100%)',
              }}
            />
          )}
        </div>
        {/* Moody edge vignette & warm arena spotlight so foreground cards & stats stay ultra-readable */}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 75% 44% at 50% 45%, rgba(245,184,46,0.08) 0%, rgba(7,7,12,0.52) 62%, rgba(5,5,9,0.92) 100%)',
          }}
        />
      </div>

      {/* Strong-hit / KO screen impact tint flash */}
      {flashColor && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-20 transition-opacity duration-200"
          style={{ background: `radial-gradient(circle at 50% 45%, ${flashColor}55 0%, transparent 70%)` }}
        />
      )}

      {/* Single Shared PixiJS Particle Overlay */}
      <ParticlesOverlay ref={particlesRef} />

      {/* Top Opponent Header */}
      <header className="relative z-10 flex items-center justify-between gap-2 border-b border-white/10 bg-black/55 px-3 py-1.5 backdrop-blur-md">
        <button
          type="button"
          onClick={onQuit}
          aria-label="Leave match"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-sm text-zinc-300 active:bg-white/15"
        >
          ✕
        </button>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-amber-400/40 bg-zinc-800 text-[11px] font-bold text-amber-200">
            {opponent[0].toUpperCase()}
          </div>
          <span className="truncate text-sm font-semibold text-white">{opponent}</span>
          {oppEmote && <Bubble text={oppEmote} />}
        </div>
        <button
          type="button"
          onClick={onOpenSettings}
          aria-label="Settings"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-sm text-zinc-300 active:bg-white/15"
        >
          ⚙
        </button>
      </header>

      {/* 1. Opponent hand | Deck */}
      <Row right={<DeckPile count={opp.deck.length} />} className="pt-1">
        {theirs.hidden.length === 0 ? (
          <Empty text="No hidden cards" h="h-[73px]" />
        ) : (
          theirs.hidden.map((c) => <CardBack key={c.uid} size="mini" />)
        )}
      </Row>

      {/* 2. Opponent played cards | Won */}
      <Row right={<Won count={me.lost} />} className="border-b border-white/10 pb-1">
        {theirs.played.length === 0 && <Empty text="Their played cards" h="h-[73px]" />}
        {theirs.played.map((c) => {
          const canBlock = !state.tired.includes(c.uid);
          const pv = phase === 'attack' && sel && canBlock ? abPreview(state, 0, sel, c) : null;
          return (
            <div key={c.uid} className="relative">
              <Card
                def={c.def}
                hp={c.hp}
                atk={attackValue(opp, c)}
                atkBonus={c.atkBonus}
                size="mini"
                tired={!canBlock && !clash}
                onInspect={inspectCard}
              />
              {pv && (
                <Badges
                  top={{ text: `${pv.defDies ? 'KO' : 'hit'} ${pv.toDef}`, strong: pv.defDies }}
                  bottom={{ text: `${pv.atkDies ? 'die' : 'take'} ${pv.toAtk}`, strong: pv.atkDies }}
                />
              )}
            </div>
          );
        })}
      </Row>

      {/* 3. Turn | Battle Arena (on 2.5D Table) | Clocks */}
      <div className="relative z-10 flex flex-1 flex-col justify-center">
        <Row
          left={
            <div className="flex flex-col items-center">
              <Label>Turn</Label>
              <span
                className="text-[22px] font-black leading-none text-white drop-shadow"
                style={{ fontFamily: FONTS.display }}
              >
                {turn}
              </span>
              <span className="text-[11px] font-semibold text-zinc-400">/{RULES.abMaxTurns}</span>
              <span
                className={`mt-1 rounded px-1.5 py-0.5 text-[10px] font-extrabold shadow ${
                  roleMine ? 'bg-amber-400 text-black' : 'bg-sky-400 text-black'
                }`}
              >
                {roleMine ? '⚔ ATK' : '🛡 DEF'}
              </span>
            </div>
          }
          right={
            <div className="flex flex-col items-center gap-2">
              <Clock
                label="Them"
                seconds={banks[1]}
                grace={RULES.abOutOfTimeSeconds}
                active={phase === 'aiAttack' || phase === 'aiBlock'}
              />
              <Clock label="You" seconds={banks[0]} grace={grace} active={myMove} />
            </div>
          }
        >
          <div className="flex w-full items-center justify-center gap-2.5">
            <BattleSlot
              label={`${opponent}${!clash && !iAttack ? ' ⚔' : ''}`}
              me={1}
              clash={clash}
              step={step}
              stepKey={stepIdx}
              card={theirSlot}
              placeholder={theirPlaceholder}
              onInspect={inspectCard}
            />
            <span
              className="text-xs font-black tracking-widest text-amber-300/75 drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)]"
              style={{ fontFamily: FONTS.display }}
            >
              VS
            </span>
            <BattleSlot
              label={`You${!clash && iAttack ? ' ⚔' : ''}`}
              me={0}
              clash={clash}
              step={step}
              stepKey={stepIdx}
              card={mySlot}
              placeholder={myPlaceholder}
              onInspect={inspectCard}
            />
          </div>
        </Row>

        {/* Clash Math / Tactical Readout Box */}
        <div className="mx-2 mt-2 h-[108px] overflow-hidden rounded-xl border border-white/12 bg-[#0b0b12]/88 px-3 py-2 text-[11.5px] leading-snug text-zinc-200 shadow-lg backdrop-blur-md">
          {clash ? (
            <div className="flex h-full w-full flex-col">
              <button type="button" onClick={tapClash} className="flex flex-1 flex-col text-left">
                {shownSteps.map((s, i) => {
                  const current = i === shownSteps.length - 1;
                  const tone =
                    s.tone === 'ko'
                      ? 'text-red-300'
                      : s.tone === 'edge'
                        ? 'text-emerald-300'
                        : s.tone === 'heal'
                          ? 'text-sky-300'
                          : 'text-white';
                  return (
                    <div
                      key={`${stepIdx}-${i}`}
                      className={current ? `step-in font-semibold ${tone}` : 'text-zinc-400'}
                    >
                      {s.text}
                    </div>
                  );
                })}
              </button>
              <div className="mt-auto flex items-center justify-between pt-1 text-[11px] text-zinc-400">
                <span>
                  Step {Math.min(stepIdx + 1, steps.length)} / {steps.length}
                </span>
                <div className="flex items-center gap-2">
                  {settings.clashSpeed === 'step' && !lastStep && (
                    <button
                      type="button"
                      onClick={tapClash}
                      className="rounded-md bg-amber-400 px-2 py-0.5 text-[11px] font-extrabold text-black active:bg-amber-300"
                    >
                      Next ▸
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={skipClash}
                    className="font-semibold text-amber-300/90 active:text-amber-200"
                  >
                    {lastStep ? 'Continue ▸' : 'Skip ▸▸'}
                  </button>
                </div>
              </div>
            </div>
          ) : phase === 'block' && attackerCard ? (
            <>
              <div className="font-semibold text-white">
                Their {ELEMENT_STYLE[attackerCard.def.element].glyph} {cardTitle(attackerCard.def)} attacks with{' '}
                <span className="text-amber-300">{attackValue(opp, attackerCard)} ATK</span>!
              </div>
              <div className="text-zinc-300">
                Pick a blocker{guardsLeft > 0 ? ' or Guard' : ''}. Badges:{' '}
                <span className="font-semibold text-emerald-300">your hit</span> /{' '}
                <span className="font-semibold text-red-300">dmg taken</span>.
              </div>
              {sel && (
                <div className="mt-0.5 truncate text-zinc-300">
                  <b className="text-amber-300">{TYPE_INFO[sel.def.type].ability}:</b>{' '}
                  {abilityText(sel.def.type, 'attackBlock')}
                </div>
              )}
            </>
          ) : phase === 'attack' ? (
            sel ? (
              <>
                <div className="truncate">
                  <b className="text-white">{cardTitle(sel.def)}</b>{' '}
                  <span className="text-zinc-400">· {ELEMENT_STYLE[sel.def.element].label}</span>
                </div>
                <div className="line-clamp-1">
                  <b className="text-amber-300">{TYPE_INFO[sel.def.type].ability}:</b>{' '}
                  {abilityText(sel.def.type, 'attackBlock')}
                </div>
                <div className="truncate text-zinc-300">
                  Strong vs <b className="text-emerald-300">{beatsText(sel.def.element)}</b> · Weak to{' '}
                  <b className="text-red-300">{weakToText(sel.def.element)}</b>
                </div>
                {buffChoices.length > 0 && (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="text-zinc-300">Buff:</span>
                    {buffChoices.map((c) => (
                      <button
                        key={c.uid}
                        type="button"
                        onClick={() => setBuffTarget(c.uid)}
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                          buffTarget === c.uid ? 'bg-amber-400 text-black' : 'bg-white/10 text-white'
                        }`}
                      >
                        {ELEMENT_STYLE[c.def.element].glyph} {TYPE_INFO[c.def.type].letter}{' '}
                        {attackValue(me, c)}→{attackValue(me, c) + RULES.buffBonus}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div>
                <b className="text-amber-200">Your turn to attack.</b> Pick a card (hold any card to
                inspect). With no element edge, the attacker strikes first. Attackers rest next turn.
              </div>
            )
          ) : phase === 'aiBlock' ? (
            <div className="flex h-full items-center text-zinc-200">
              {opponent} is inspecting your attack and choosing a blocker…
            </div>
          ) : (
            <div className="flex h-full items-center text-zinc-200">
              {opponent} is choosing a card to attack with…
            </div>
          )}
        </div>
      </div>

      {/* 4. Your played cards | Won */}
      <Row right={<Won count={opp.lost} mine />} className="border-t border-white/10 pt-1" inner="pt-2.5 pb-1">
        {mine.played.length === 0 ? (
          <Empty text="Your played cards" h="h-[78px]" />
        ) : (
          mine.played.map(handCard)
        )}
      </Row>

      {/* 5. Element chart | Your hand | Deck */}
      <Row
        left={<ElementChartButton onOpen={() => setChartOpen(true)} />}
        right={<DeckPile count={me.deck.length} />}
        inner="pt-2.5 pb-1"
      >
        {mine.hidden.length === 0 ? (
          <Empty text="No hidden cards" h="h-[78px]" />
        ) : (
          mine.hidden.map(handCard)
        )}
      </Row>

      {/* Bottom Controls: Emotes, Guard, Attack/Block */}
      <footer className="relative z-20 flex items-center gap-2 bg-gradient-to-t from-black/95 via-black/75 to-transparent px-2.5 pb-3 pt-1.5">
        <button
          type="button"
          onClick={() => setEmoteOpen((o) => !o)}
          className="h-12 w-12 shrink-0 rounded-xl border border-white/20 bg-zinc-900/85 text-lg shadow active:scale-95 active:bg-white/15"
          aria-label="Emotes"
        >
          💬
        </button>
        {phase === 'block' && (
          <button
            type="button"
            disabled={!sel || guardsLeft <= 0}
            onClick={() => act('guard', selected)}
            className="h-12 flex-1 rounded-xl border border-sky-400/45 bg-sky-950/75 text-sm font-bold leading-tight text-sky-100 shadow transition-transform active:scale-95 disabled:opacity-30"
          >
            🛡 Guard
            <span className="block text-[10px] font-medium text-sky-300/90">
              +{RULES.guardHeal} HP · ½ dmg · {guardsLeft} left
            </span>
          </button>
        )}
        <button
          type="button"
          disabled={!sel || !myMove}
          onClick={() => act('play', selected)}
          className={`h-12 flex-[1.4] rounded-xl text-sm font-extrabold tracking-wide text-black shadow-lg transition-transform active:scale-95 disabled:opacity-30 ${
            phase === 'block'
              ? 'bg-gradient-to-b from-sky-300 to-sky-500'
              : 'bg-gradient-to-b from-amber-300 to-amber-500'
          }`}
          style={{ fontFamily: FONTS.display }}
        >
          {phase === 'block' ? '🛡 BLOCK' : phase === 'attack' ? '⚔ ATTACK' : 'WAITING…'}
        </button>
        {myEmote && (
          <div className="absolute -top-7 left-3">
            <Bubble text={myEmote} />
          </div>
        )}
        {emoteOpen && (
          <div className="absolute bottom-[64px] left-2.5 z-30 flex flex-col gap-1 rounded-xl border border-amber-400/25 bg-[#0e0e16]/95 p-1.5 shadow-2xl backdrop-blur-md">
            {EMOTES.map((e) => (
              <button
                key={e}
                type="button"
                onClick={() => sendEmote(e)}
                className="rounded-lg px-3 py-2 text-left text-xs font-semibold text-white active:bg-white/15"
              >
                {e}
              </button>
            ))}
          </div>
        )}
      </footer>

      {chartOpen && (
        <ElementChartSheet onClose={() => setChartOpen(false)} highlight={sel?.def.element} />
      )}
      {inspected && (
        <CardDetailModal card={inspected} onClose={() => setInspected(null)} />
      )}
    </div>
  );
}
