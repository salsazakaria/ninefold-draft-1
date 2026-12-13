import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RULES, attackValue, chooseAction, createMatch, createRng, resolveRound,
  type Action, type CardDef, type CardInstance, type MatchState, type PlayerState,
} from '../engine';
import { Card, CardBack } from './Card';
import { buildClash, preview, type ClashSide, type ClashView } from './clash';
import { ELEMENT_STYLE, EMOTES, TYPE_INFO, abilityText, cardTitle } from './theme';

interface Props {
  decks: [CardDef[], CardDef[]];
  seed: number;
  opponent: string;
  onEnd: (state: MatchState) => void;
  onQuit: () => void;
}

/* ---------- small pieces ---------- */

function Bubble({ text }: { text: string }) {
  return <span className="emote-pop rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-black">{text}</span>;
}

/** One board row: cards on the left, a fixed info column on the right. */
function Row({ children, side, className = '', inner = 'py-1' }: { children: ReactNode; side: ReactNode; className?: string; inner?: string }) {
  return (
    <div className={`flex items-center gap-2 px-3 ${className}`}>
      <div className={`flex min-w-0 flex-1 items-center gap-1 overflow-x-auto ${inner}`}>{children}</div>
      <div className="flex w-[50px] shrink-0 flex-col items-center justify-center">{side}</div>
    </div>
  );
}

function DeckPile({ count }: { count: number }) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-[46px] w-[34px]">
        {count > 1 && <div className="absolute left-1 top-1 h-full w-full rounded-md border border-black/50 bg-zinc-800" />}
        <div className="absolute inset-0 flex items-center justify-center rounded-md border border-black/50 text-sm font-extrabold"
          style={{ background: count ? 'repeating-linear-gradient(45deg, #2b2b31 0 5px, #1c1c22 5px 10px)' : '#111' }}>
          {count}
        </div>
      </div>
      <span className="text-[9px] uppercase tracking-wider text-zinc-500">Deck</span>
    </div>
  );
}

function Won({ count, mine }: { count: number; mine?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span className={`text-2xl font-black leading-none ${mine ? 'text-amber-300' : 'text-red-300'}`}>
        {count}<span className="text-xs font-bold text-zinc-500">/{RULES.knockoutsToWin}</span>
      </span>
      <span className="text-[9px] uppercase tracking-wider text-zinc-500">Won</span>
    </div>
  );
}

function Empty({ text, size = 'mini' }: { text: string; size?: 'mini' | 'hand' }) {
  return (
    <div className={`flex shrink-0 items-center justify-center rounded-lg border border-dashed border-white/10 px-2 text-[10px] text-zinc-600 ${size === 'mini' ? 'h-[76px]' : 'h-[82px]'}`}>
      {text}
    </div>
  );
}

function Countdown({ time, active }: { time: number; active: boolean }) {
  const urgent = active && time <= 5;
  const pct = Math.max(0, time) / RULES.pickSeconds;
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`relative flex h-12 w-12 items-center justify-center rounded-full text-base font-extrabold ${urgent ? 'text-red-400' : active ? 'text-white' : 'text-zinc-600'}`}
        style={{ background: `conic-gradient(${urgent ? '#f87171' : '#fbbf24'} ${active ? pct * 360 : 0}deg, #27272a 0deg)` }}>
        <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0b0b10]">{active ? Math.max(0, time) : '–'}</span>
      </div>
      <span className="text-[9px] uppercase tracking-wider text-zinc-500">Time</span>
    </div>
  );
}

/** A card slot in the battle row: during a clash it shows damage taken and KO. */
function BattleSlot({ label, card, side, taken, placeholder }: {
  label: string; card?: { def: CardDef; hp: number; atk: number } | null; side?: ClashSide; taken?: number; placeholder: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-1">
      <span className="text-[9px] uppercase tracking-wider text-zinc-500">{label}</span>
      <div className="relative">
        {side ? (
          <Card def={side.card} hp={side.hpAfter} atk={side.atk} size="battle" className={side.ko ? 'grayscale' : ''} />
        ) : card ? (
          <Card def={card.def} hp={card.hp} atk={card.atk} size="battle" />
        ) : placeholder}
        {side && side.action === 'guard' && (
          <span className="dmg-pop absolute -left-2 top-8 rounded-full bg-sky-400 px-1.5 py-0.5 text-[10px] font-extrabold text-black">🛡 +{side.healed}</span>
        )}
        {side && taken !== undefined && taken > 0 && (
          <span className="dmg-pop absolute -right-3 top-6 rounded-full bg-red-500 px-2 py-0.5 text-sm font-black text-white" style={{ animationDelay: '0.35s' }}>−{taken}</span>
        )}
        {side && side.mult !== 1 && side.action === 'play' && (
          <span className={`dmg-pop absolute -bottom-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded px-1.5 text-[9px] font-extrabold text-black ${side.mult > 1 ? 'bg-emerald-400' : 'bg-zinc-400'}`}>
            {side.mult > 1 ? 'STRONG' : 'WEAK'} ×{side.mult}
          </span>
        )}
        {side?.ko && (
          <div className="ko-stamp absolute inset-0 flex items-center justify-center" style={{ animationDelay: '0.6s' }}>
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
  const [time, setTime] = useState<number>(RULES.pickSeconds);
  const [oppReady, setOppReady] = useState(false);
  const [myEmote, setMyEmote] = useState<string | null>(null);
  const [oppEmote, setOppEmote] = useState<string | null>(null);
  const [emoteOpen, setEmoteOpen] = useState(false);
  const rng = useRef(createRng(seed ^ 0x5bd1e995));

  const me = state.players[0];
  const opp = state.players[1];
  const sel = clash ? null : me.hand.find((c) => c.uid === selected) ?? null;
  const guardsLeft = RULES.guardsPerMatch - me.guardsUsed;
  const picking = !clash && state.winner === null;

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
    setClash(view);
    setState(next);
    if (Math.random() < 0.22) {
      const [m, t] = view.sides;
      showOppEmote(t.ko && !m.ko ? 'Oops' : m.ko && !t.ko ? 'Wow!' : EMOTES[Math.floor(Math.random() * 4)], 900);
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

  const continueAfterClash = useCallback(() => {
    setClash(null);
    if (state.winner !== null) onEnd(state);
  }, [state, onEnd]);

  // The clash result stays on the board for a moment, then the next round starts.
  useEffect(() => {
    if (!clash) return;
    const t = window.setTimeout(continueAfterClash, 4500);
    return () => window.clearTimeout(t);
  }, [clash, continueAfterClash]);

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
  const selAsInstance = sel ? { def: sel.def, hp: sel.hp, atk: attackValue(me, sel) } : null;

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
        <span className="text-xs font-semibold text-zinc-400">R{Math.min(state.round + 1, RULES.maxRounds)}/{RULES.maxRounds}</span>
      </header>

      {/* 1. Opponent hand | Deck */}
      <Row side={<DeckPile count={opp.deck.length} />} className="pt-1">
        {theirs.hidden.length === 0
          ? <Empty text="No hidden cards" />
          : theirs.hidden.map((c) => <CardBack key={c.uid} />)}
      </Row>

      {/* 2. Opponent played cards | Total won */}
      <Row side={<Won count={me.lost} />} className="border-b border-white/5 pb-1">
        {theirs.played.length === 0 && <Empty text="Played cards stay face up here" />}
        {theirs.played.map((c) => {
          const p = sel ? preview(state, sel, c) : null;
          return (
            <div key={c.uid} className="relative">
              <Card def={c.def} hp={c.hp} atk={attackValue(opp, c)} atkBonus={c.atkBonus} size="mini" />
              {p && (
                <div className="absolute inset-x-0.5 top-[24px] flex flex-col items-center gap-0.5">
                  <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${p.kills ? 'bg-emerald-400 text-black' : 'bg-black/80 text-emerald-300'}`}>{p.kills ? 'KO' : 'hit'} {p.dealt}</span>
                  <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${p.dies ? 'bg-red-500 text-white' : 'bg-black/80 text-red-300'}`}>{p.dies ? 'die' : 'take'} {p.taken}</span>
                </div>
              )}
            </div>
          );
        })}
      </Row>

      {/* 3. Battle: both cards | countdown */}
      <div className="flex flex-1 flex-col justify-center">
        <Row side={<Countdown time={time} active={picking} />}>
          <div className="flex w-full items-center justify-center gap-4">
            <BattleSlot label={opponent} side={clash?.sides[1]} taken={clash?.sides[0].dealt}
              placeholder={oppReady
                ? <div className="relative"><CardBack size="battle" /><span className="absolute inset-x-0 bottom-2 text-center text-[10px] font-bold text-emerald-400">Ready</span></div>
                : <div className="flex h-[128px] w-[92px] items-center justify-center rounded-xl border border-dashed border-white/15 text-[10px] text-zinc-500">Choosing…</div>} />
            <span className="text-sm font-black text-zinc-600">VS</span>
            <BattleSlot label="You" card={selAsInstance} side={clash?.sides[0]} taken={clash?.sides[1].dealt}
              placeholder={<div className="flex h-[128px] w-[92px] items-center justify-center rounded-xl border border-dashed border-white/15 px-2 text-center text-[10px] text-zinc-500">Pick a card</div>} />
          </div>
        </Row>

        {/* Info strip under the battle */}
        <div className="mx-3 mt-2 min-h-[54px] rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-zinc-300">
          {clash ? (
            <button type="button" onClick={continueAfterClash} className="w-full text-left">
              {clash.lines.map((l) => <div key={l}>{l}</div>)}
              <div className="mt-0.5 text-[10px] text-zinc-500">Tap to continue</div>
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

      {/* 4. Your played cards | Total won */}
      <Row side={<Won count={opp.lost} mine />} className="border-t border-white/5 pt-1" inner="pt-3 pb-1">
        {mine.played.length === 0 ? <Empty text="Played cards stay face up here" size="hand" /> : mine.played.map(handCard)}
      </Row>

      {/* 5. Your hand | Deck */}
      <Row side={<DeckPile count={me.deck.length} />} inner="pt-3 pb-1">
        {mine.hidden.length === 0 ? <Empty text="No hidden cards" size="hand" /> : mine.hidden.map(handCard)}
      </Row>

      {/* Actions */}
      <footer className="relative flex items-center gap-2 px-3 pb-3 pt-2">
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
          <div className="absolute bottom-[64px] left-3 z-10 flex flex-col gap-1 rounded-xl border border-white/10 bg-zinc-900 p-1.5">
            {EMOTES.map((e) => (
              <button key={e} type="button" onClick={() => sendEmote(e)}
                className="rounded-lg px-3 py-2 text-left text-xs font-semibold active:bg-white/10">{e}</button>
            ))}
          </div>
        )}
      </footer>
    </div>
  );
}
