import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  BEATS, ELEMENTS, RULES, attackValue, chooseAction, createMatch, createRng, resolveRound,
  type Action, type CardDef, type CardInstance, type Element, type MatchState, type PlayerState,
} from '../engine';
import { Card, CardBack } from './Card';
import { buildClash, buildSteps, preview, type ClashStep, type ClashView } from './clash';
import { ELEMENT_STYLE, EMOTES, TYPE_INFO, abilityText, cardTitle } from './theme';

interface Props {
  decks: [CardDef[], CardDef[]];
  seed: number;
  opponent: string;
  onEnd: (state: MatchState) => void;
  onQuit: () => void;
}

const STEP_MS = 1500;   // time per clash step
const END_MS = 1800;    // pause on the last step before the next round

/* ---------- small pieces ---------- */

export function Bubble({ text }: { text: string }) {
  return <span className="emote-pop rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-black">{text}</span>;
}

/** One board row: left column, cards, right column. */
export function Row({ children, left, right, className = '', inner = 'py-1' }: {
  children: ReactNode; left?: ReactNode; right: ReactNode; className?: string; inner?: string;
}) {
  return (
    <div className={`flex items-center gap-1.5 px-2 ${className}`}>
      <div className="flex w-[40px] shrink-0 flex-col items-center justify-center">{left}</div>
      <div className={`flex min-w-0 flex-1 items-center gap-1 overflow-x-auto ${inner}`}>{children}</div>
      <div className="flex w-[44px] shrink-0 flex-col items-center justify-center">{right}</div>
    </div>
  );
}

export const Label = ({ children }: { children: ReactNode }) =>
  <span className="text-[8px] font-semibold uppercase tracking-wider text-zinc-500">{children}</span>;

export function DeckPile({ count }: { count: number }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-[42px] w-[30px]">
        {count > 1 && <div className="absolute left-1 top-1 h-full w-full rounded-md border border-black/50 bg-zinc-800" />}
        <div className="absolute inset-0 flex items-center justify-center rounded-md border border-black/50 text-sm font-extrabold"
          style={{ background: count ? 'repeating-linear-gradient(45deg, #2b2b31 0 5px, #1c1c22 5px 10px)' : '#111' }}>
          {count}
        </div>
      </div>
      <Label>Deck</Label>
    </div>
  );
}

export function Won({ count, mine }: { count: number; mine?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className={`text-xl font-black leading-none ${mine ? 'text-amber-300' : 'text-red-300'}`}>
        {count}<span className="text-[10px] font-bold text-zinc-500">/{RULES.knockoutsToWin}</span>
      </span>
      <Label>Won</Label>
    </div>
  );
}

function RoundBox({ round }: { round: number }) {
  return (
    <div className="flex flex-col items-center">
      <Label>Round</Label>
      <span className="text-xl font-black leading-none">{round}</span>
      <span className="text-[10px] text-zinc-500">/{RULES.maxRounds}</span>
    </div>
  );
}

export function Empty({ text, h }: { text: string; h: string }) {
  return (
    <div className={`flex w-full items-center justify-center rounded-lg border border-dashed border-white/10 px-2 text-[10px] text-zinc-600 ${h}`}>
      {text}
    </div>
  );
}

function Countdown({ time, active }: { time: number; active: boolean }) {
  const urgent = active && time <= 5;
  const pct = Math.max(0, time) / RULES.pickSeconds;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`flex h-11 w-11 items-center justify-center rounded-full text-base font-extrabold ${urgent ? 'text-red-400' : active ? 'text-white' : 'text-zinc-600'}`}
        style={{ background: `conic-gradient(${urgent ? '#f87171' : '#fbbf24'} ${active ? pct * 360 : 0}deg, #27272a 0deg)` }}>
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#0b0b10]">{active ? Math.max(0, time) : '–'}</span>
      </div>
      <Label>Time</Label>
    </div>
  );
}

/** Element chart: a small button that opens the full "who beats who" chart. */
export function ElementChartButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen}
      className="flex h-[62px] w-[38px] flex-col items-center justify-center gap-1 rounded-lg border border-white/15 active:bg-white/10">
      <span className="grid grid-cols-3 gap-px text-[8px] leading-none">
        {ELEMENTS.map((e) => <span key={e}>{ELEMENT_STYLE[e].glyph}</span>)}
      </span>
      <Label>Chart</Label>
    </button>
  );
}

export function ElementChartSheet({ onClose, highlight }: { onClose: () => void; highlight?: Element }) {
  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/60" onClick={onClose}>
      <div className="w-full rounded-t-2xl border-t border-white/10 bg-zinc-900 p-4" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1 flex items-center justify-between">
          <span className="text-sm font-bold">Element chart</span>
          <button type="button" onClick={onClose} className="text-xs text-zinc-400">Close</button>
        </div>
        <p className="mb-3 text-[11px] text-zinc-400">
          Strong: ×{RULES.strong} damage and strikes first. Resisted: ×{RULES.resisted}. Everything else ×1.
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {ELEMENTS.map((e) => (
            <div key={e} className={`rounded-lg px-2 py-1.5 ${highlight === e ? 'bg-amber-400/20 ring-1 ring-amber-400' : 'bg-white/5'}`}>
              <div className="text-xs font-bold">{ELEMENT_STYLE[e].glyph} {ELEMENT_STYLE[e].label}</div>
              <div className="text-[10px] text-zinc-400">beats {BEATS[e].map((x) => `${ELEMENT_STYLE[x].glyph} ${ELEMENT_STYLE[x].label}`).join(', ')}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

/** A card slot in the battle row. During a clash it follows the current step. */
export function BattleSlot({ label, card, step, me, clash, stepKey, placeholder }: {
  label: string;
  card?: { def: CardDef; hp: number; atk: number } | null;
  step?: ClashStep; me: 0 | 1; clash: ClashView | null; stepKey: number;
  placeholder: ReactNode;
}) {
  const side = clash?.sides[me];
  const hit = step?.hit && step.hit.target === me ? step.hit : step?.hit2 && step.hit2.target === me ? step.hit2 : undefined;
  const lunge = step?.attacker === me;
  const ko = step?.ko?.[me];
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="max-w-[92px] truncate"><Label>{label}</Label></span>
      <div key={stepKey} className={`relative ${lunge ? (me === 0 ? 'lunge-left' : 'lunge-right') : ''} ${hit && !('heal' in hit && hit.heal) && hit.amount > 0 ? 'shake' : ''}`}>
        {side && step ? (
          <Card def={side.card} hp={step.hp[me]} atk={side.atk} size="battle" className={ko ? 'grayscale' : ''} />
        ) : card ? (
          <Card def={card.def} hp={card.hp} atk={card.atk} size="battle" />
        ) : placeholder}
        {hit && (
          <span className={`dmg-pop absolute -right-3 top-6 rounded-full px-2 py-0.5 text-sm font-black ${'heal' in hit && hit.heal ? 'bg-emerald-400 text-black' : 'bg-red-500 text-white'}`}
            style={{ animationDelay: '0.2s' }}>
            {'heal' in hit && hit.heal ? '+' : '−'}{hit.amount}
          </span>
        )}
        {side?.action === 'guard' && step && <span className="absolute -left-2 top-7 text-lg">🛡</span>}
        {ko && (
          <div className="ko-stamp absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded-md border-[3px] border-red-500 bg-black/70 px-2 text-xl font-black text-red-500">KO</span>
          </div>
        )}
      </div>
    </div>
  );
}

/* ---------- battle ---------- */

export function Battle({ decks, seed, opponent, onEnd, onQuit }: Props) {
  const [state, setState] = useState<MatchState>(() => createMatch(decks, seed));
  const [selected, setSelected] = useState<string | null>(null);
  const [buffTarget, setBuffTarget] = useState<string | null>(null);
  const [clash, setClash] = useState<ClashView | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [time, setTime] = useState<number>(RULES.pickSeconds);
  const [oppReady, setOppReady] = useState(false);
  const [myEmote, setMyEmote] = useState<string | null>(null);
  const [oppEmote, setOppEmote] = useState<string | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const [chartOpen, setChartOpen] = useState(false);
  const rng = useRef(createRng(seed ^ 0x5bd1e995));

  const me = state.players[0];
  const opp = state.players[1];
  const sel = clash ? null : me.hand.find((c) => c.uid === selected) ?? null;
  const guardsLeft = RULES.guardsPerMatch - me.guardsUsed;
  const picking = !clash && state.winner === null;

  const steps = useMemo(() => (clash ? buildSteps(clash) : []), [clash]);
  const step = clash ? steps[Math.min(stepIdx, steps.length - 1)] : undefined;
  const lastStep = stepIdx >= steps.length - 1;

  const buffChoices = useMemo(() => (
    sel && sel.def.type === 'support' && !sel.buffUsed
      ? me.hand.filter((c) => c.revealed && c.uid !== sel.uid)
      : []
  ), [sel, me.hand]);

  const showOppEmote = useCallback((text: string, delay = 0) => {
    window.setTimeout(() => {
      setOppEmote(text);
      window.setTimeout(() => setOppEmote(null), 2200);
    }, delay);
  }, []);

  const submit = useCallback((kind: 'play' | 'guard', uid: string | null) => {
    if (clash || state.winner !== null) return;
    const hand = state.players[0].hand;
    const card = hand.find((c) => c.uid === uid) ?? hand[Math.floor(Math.random() * hand.length)];
    const mine: Action = { kind, uid: card.uid };
    if (card.def.type === 'support' && buffTarget) mine.buffTarget = buffTarget;
    const ai = chooseAction(state, 1, 'smart', rng.current);
    const next = resolveRound(state, [mine, ai]);
    const view = buildClash(state, next, [mine, ai]);
    setTime(RULES.pickSeconds);
    setStepIdx(0);
    setClash(view);
    setState(next);
    if (Math.random() < 0.22) {
      const [m, t] = view.sides;
      showOppEmote(t.ko && !m.ko ? 'Oops' : m.ko && !t.ko ? 'Wow!' : EMOTES[Math.floor(Math.random() * 4)], 3000);
    }
  }, [clash, state, buffTarget, showOppEmote]);

  // New round: reset the clock, the selection and the opponent's "thinking" time.
  useEffect(() => {
    if (clash || state.winner !== null) return;
    setTime(RULES.pickSeconds);
    setSelected(null);
    setBuffTarget(null);
    setOppReady(false);
    const ready = window.setTimeout(() => setOppReady(true), 1500 + Math.random() * 6500);
    const tick = window.setInterval(() => setTime((t) => t - 1), 1000);
    return () => { window.clearTimeout(ready); window.clearInterval(tick); };
  }, [state.round, clash, state.winner]);

  // Time is up: play the selected card, or a random one.
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (time <= 0 && !clash && state.winner === null) submitRef.current('play', selected);
  }, [time, clash, selected, state.winner]);

  // Default Buff target: the strongest face-up card.
  useEffect(() => {
    if (buffChoices.length === 0) { setBuffTarget(null); return; }
    setBuffTarget((cur) => (cur && buffChoices.some((c) => c.uid === cur)
      ? cur
      : buffChoices.reduce((b, c) => (c.def.atk + c.atkBonus > b.def.atk + b.atkBonus ? c : b)).uid));
  }, [buffChoices]);

  const finishClash = useCallback(() => {
    setClash(null);
    setStepIdx(0);
    if (state.winner !== null) onEnd(state);
  }, [state, onEnd]);

  // Play the clash step by step, then move on.
  useEffect(() => {
    if (!clash) return;
    const t = window.setTimeout(() => (lastStep ? finishClash() : setStepIdx((i) => i + 1)), lastStep ? END_MS : STEP_MS);
    return () => window.clearTimeout(t);
  }, [clash, stepIdx, lastStep, finishClash]);

  const tapClash = () => (lastStep ? finishClash() : setStepIdx(steps.length - 1));

  const sendEmote = (text: string) => {
    setEmoteOpen(false);
    setMyEmote(text);
    window.setTimeout(() => setMyEmote(null), 2000);
    if (Math.random() < 0.4) showOppEmote(EMOTES[Math.floor(Math.random() * 4)], 1200 + Math.random() * 1200);
  };

  // While a clash is shown, the two clashing cards sit in the battle row only.
  const inBattle = (c: CardInstance) => !!clash && clash.uids.includes(c.uid);
  const split = (pl: PlayerState) => ({
    played: pl.hand.filter((c) => c.revealed && !inBattle(c)),
    hidden: pl.hand.filter((c) => !c.revealed && !inBattle(c)),
  });
  const mine = split(me);
  const theirs = split(opp);

  const handCard = (c: CardInstance) => (
    <Card key={c.uid} def={c.def} hp={c.hp} atk={attackValue(me, c)} atkBonus={c.atkBonus}
      selected={selected === c.uid} dim={!picking}
      onClick={picking ? () => setSelected(selected === c.uid ? null : c.uid) : undefined} />
  );

  const last = state.log[state.log.length - 1];
  const selCard = sel ? { def: sel.def, hp: sel.hp, atk: attackValue(me, sel) } : null;
  const round = clash ? clash.round : Math.min(state.round + 1, RULES.maxRounds);
  const shownSteps = clash ? steps.slice(Math.max(0, stepIdx - 1), stepIdx + 1) : [];

  return (
    <div className="relative flex h-full flex-col">
      {/* Header */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <button type="button" onClick={onQuit} className="rounded-lg px-1 py-1 text-xs text-zinc-400 active:bg-white/10">✕</button>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-[11px] font-bold">{opponent[0].toUpperCase()}</div>
          <span className="truncate text-sm font-semibold">{opponent}</span>
          {oppEmote && <Bubble text={oppEmote} />}
        </div>
        <span className="w-5" />
      </header>

      {/* 1. Opponent hand | Deck */}
      <Row right={<DeckPile count={opp.deck.length} />} className="pt-1">
        {theirs.hidden.length === 0
          ? <Empty text="No hidden cards" h="h-[72px]" />
          : theirs.hidden.map((c) => <CardBack key={c.uid} />)}
      </Row>

      {/* 2. Opponent played cards | Won */}
      <Row right={<Won count={me.lost} />} className="border-b border-white/5 pb-1">
        {theirs.played.length === 0 && <Empty text="Their played cards" h="h-[72px]" />}
        {theirs.played.map((c) => {
          const p = sel ? preview(state, sel, c) : null;
          return (
            <div key={c.uid} className="relative">
              <Card def={c.def} hp={c.hp} atk={attackValue(opp, c)} atkBonus={c.atkBonus} size="mini" />
              {p && (
                <div className="absolute inset-x-0 top-[20px] flex flex-col items-center gap-0.5">
                  <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${p.kills ? 'bg-emerald-400 text-black' : 'bg-black/80 text-emerald-300'}`}>{p.kills ? 'KO' : 'hit'} {p.dealt}</span>
                  <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${p.dies ? 'bg-red-500 text-white' : 'bg-black/80 text-red-300'}`}>{p.dies ? 'die' : 'take'} {p.taken}</span>
                </div>
              )}
            </div>
          );
        })}
      </Row>

      {/* 3. Round | Battle | Countdown */}
      <div className="flex flex-1 flex-col justify-center">
        <Row left={<RoundBox round={round} />} right={<Countdown time={time} active={picking} />}>
          <div className="flex w-full items-center justify-center gap-3">
            <BattleSlot label={opponent} me={1} clash={clash} step={step} stepKey={stepIdx}
              placeholder={oppReady
                ? <div className="relative"><CardBack size="battle" /><span className="absolute inset-x-0 bottom-2 text-center text-[10px] font-bold text-emerald-400">Ready</span></div>
                : <div className="flex h-[128px] w-[92px] items-center justify-center rounded-xl border border-dashed border-white/15 text-[10px] text-zinc-500">Choosing…</div>} />
            <span className="text-xs font-black text-zinc-600">VS</span>
            <BattleSlot label="You" me={0} clash={clash} step={step} stepKey={stepIdx} card={selCard}
              placeholder={<div className="flex h-[128px] w-[92px] items-center justify-center rounded-xl border border-dashed border-white/15 px-2 text-center text-[10px] text-zinc-500">Pick a card</div>} />
          </div>
        </Row>

        {/* Math / info strip under the battle */}
        <div className="mx-2 mt-2 h-[104px] overflow-hidden rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-zinc-300">
          {clash ? (
            <button type="button" onClick={tapClash} className="flex h-full w-full flex-col text-left">
              {shownSteps.map((s, i) => {
                const current = i === shownSteps.length - 1;
                const tone = s.tone === 'ko' ? 'text-red-300' : s.tone === 'edge' ? 'text-emerald-300' : s.tone === 'heal' ? 'text-sky-300' : 'text-white';
                return (
                  <div key={`${stepIdx}-${i}`} className={current ? `step-in font-semibold ${tone}` : 'text-zinc-500'}>{s.text}</div>
                );
              })}
              <div className="mt-auto flex items-center justify-between pt-1 text-[10px] text-zinc-500">
                <span>Step {Math.min(stepIdx + 1, steps.length)} / {steps.length}</span>
                <span>{lastStep ? 'Tap to continue' : 'Tap to skip ▸▸'}</span>
              </div>
            </button>
          ) : sel ? (
            <>
              <div><b className="text-white">{cardTitle(sel.def)}</b> <span className="text-zinc-500">· {ELEMENT_STYLE[sel.def.element].label}</span></div>
              <div><b className="text-amber-300">{TYPE_INFO[sel.def.type].ability}:</b> {abilityText(sel.def.type)}</div>
              {sel.def.type === 'support' && !sel.buffUsed && (
                buffChoices.length === 0
                  ? <div className="text-zinc-500">No face-up card to Buff yet, so it would be wasted.</div>
                  : (
                    <div className="mt-1 flex flex-wrap items-center gap-1">
                      <span className="text-zinc-400">Buff:</span>
                      {buffChoices.map((c) => (
                        <button key={c.uid} type="button" onClick={() => setBuffTarget(c.uid)}
                          className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${buffTarget === c.uid ? 'bg-amber-400 text-black' : 'bg-white/10'}`}>
                          {ELEMENT_STYLE[c.def.element].glyph} {TYPE_INFO[c.def.type].letter} {attackValue(me, c)}→{attackValue(me, c) + RULES.buffBonus}
                        </button>
                      ))}
                    </div>
                  )
              )}
            </>
          ) : last ? (
            <div>Last round: you dealt <b className="text-white">{last.damage[0]}</b>, took <b className="text-white">{last.damage[1]}</b>.
              {' '}Tap a card in your hand or played row.</div>
          ) : (
            <div>Pick a card at the same time as your opponent. The element edge hits ×{RULES.strong} and strikes first. First to {RULES.knockoutsToWin} wins.</div>
          )}
        </div>
      </div>

      {/* 4. Your played cards | Won */}
      <Row right={<Won count={opp.lost} mine />} className="border-t border-white/5 pt-1" inner="pt-3 pb-1">
        {mine.played.length === 0 ? <Empty text="Your played cards" h="h-[76px]" /> : mine.played.map(handCard)}
      </Row>

      {/* 5. Element chart | Your hand | Deck */}
      <Row left={<ElementChartButton onOpen={() => setChartOpen(true)} />}
        right={<DeckPile count={me.deck.length} />} inner="pt-3 pb-1">
        {mine.hidden.length === 0 ? <Empty text="No hidden cards" h="h-[76px]" /> : mine.hidden.map(handCard)}
      </Row>

      {/* Actions */}
      <footer className="relative flex items-center gap-2 px-2 pb-3 pt-2">
        <button type="button" onClick={() => setEmoteOpen((o) => !o)}
          className="h-12 w-12 shrink-0 rounded-xl border border-white/15 text-lg active:bg-white/10" aria-label="Emotes">💬</button>
        <button type="button" disabled={!sel || guardsLeft <= 0} onClick={() => submit('guard', selected)}
          className="h-12 flex-1 rounded-xl border border-white/20 text-sm font-bold leading-tight disabled:opacity-30 active:bg-white/10">
          Guard<span className="block text-[9px] font-normal text-zinc-400">+{RULES.guardHeal} HP · ½ dmg · {guardsLeft} left</span>
        </button>
        <button type="button" disabled={!sel} onClick={() => submit('play', selected)}
          className="h-12 flex-[1.4] rounded-xl bg-amber-400 text-sm font-extrabold text-black disabled:opacity-30 active:bg-amber-300">
          Play card
        </button>
        {myEmote && <div className="absolute -top-6 left-3"><Bubble text={myEmote} /></div>}
        {emoteOpen && (
          <div className="absolute bottom-[64px] left-2 z-10 flex flex-col gap-1 rounded-xl border border-white/10 bg-zinc-900 p-1.5">
            {EMOTES.map((e) => (
              <button key={e} type="button" onClick={() => sendEmote(e)}
                className="rounded-lg px-3 py-2 text-left text-xs font-semibold active:bg-white/10">{e}</button>
            ))}
          </div>
        )}
      </footer>

      {chartOpen && <ElementChartSheet onClose={() => setChartOpen(false)} highlight={sel?.def.element} />}
    </div>
  );
}
