import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RULES, attackValue, chooseAction, createMatch, createRng, resolveRound,
  type Action, type CardDef, type MatchState,
} from '../engine';
import { Card, CardBack } from './Card';
import { buildClash, preview, type ClashView } from './clash';
import { ClashOverlay } from './ClashOverlay';
import { CLASS_LABEL, ELEMENT_STYLE, EMOTES, TYPE_INFO, abilityText, beatsText, cardTitle } from './theme';

interface Props {
  decks: [CardDef[], CardDef[]];
  seed: number;
  opponent: string;
  onEnd: (state: MatchState) => void;
  onQuit: () => void;
}

function Dots({ filled, label }: { filled: number; label: string }) {
  return (
    <div className="flex items-center gap-1" aria-label={label}>
      {Array.from({ length: RULES.knockoutsToWin }, (_, i) => (
        <span key={i} className={`h-2.5 w-2.5 rounded-full ${i < filled ? 'bg-amber-400' : 'bg-zinc-700'}`} />
      ))}
      <span className="ml-0.5 text-[10px] font-bold text-zinc-500">KO</span>
    </div>
  );
}

function Bubble({ text }: { text: string }) {
  return <span className="emote-pop rounded-full bg-white px-2.5 py-1 text-xs font-bold text-black">{text}</span>;
}

export function Battle({ decks, seed, opponent, onEnd, onQuit }: Props) {
  const [state, setState] = useState<MatchState>(() => createMatch(decks, seed));
  const [selected, setSelected] = useState<string | null>(null);
  const [buffTarget, setBuffTarget] = useState<string | null>(null);
  const [clash, setClash] = useState<ClashView | null>(null);
  const [time, setTime] = useState<number>(RULES.pickSeconds);
  const [oppReady, setOppReady] = useState(false);
  const [myEmote, setMyEmote] = useState<string | null>(null);
  const [oppEmote, setOppEmote] = useState<string | null>(null);
  const rng = useRef(createRng(seed ^ 0x5bd1e995));

  const me = state.players[0];
  const opp = state.players[1];
  const sel = me.hand.find((c) => c.uid === selected) ?? null;
  const guardsLeft = RULES.guardsPerMatch - me.guardsUsed;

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
    // The "player" on the other side reacts now and then.
    if (Math.random() < 0.22) {
      const [mineSide, theirs] = view.sides;
      const text = theirs.ko && !mineSide.ko ? 'Oops' : mineSide.ko && !theirs.ko ? 'Wow!' : EMOTES[Math.floor(Math.random() * 4)];
      showOppEmote(text, 900);
    }
  }, [clash, state, buffTarget, showOppEmote]);

  // New round: reset the clock, the selection, and the opponent's "thinking" time.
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

  const continueAfterClash = () => {
    setClash(null);
    if (state.winner !== null) onEnd(state);
  };

  const sendEmote = (text: string) => {
    setMyEmote(text);
    window.setTimeout(() => setMyEmote(null), 2000);
    if (Math.random() < 0.4) showOppEmote(EMOTES[Math.floor(Math.random() * 4)], 1200 + Math.random() * 1200);
  };

  const oppRevealed = RULES.hiddenHands ? opp.hand.filter((c) => c.revealed) : opp.hand;
  const oppHidden = RULES.hiddenHands ? opp.hand.filter((c) => !c.revealed).length : 0;
  const last = state.log[state.log.length - 1];
  const urgent = time <= 5;

  return (
    <div className="relative flex h-full flex-col">
      {/* Top bar */}
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
        <button type="button" onClick={onQuit} className="rounded-lg px-2 py-1 text-xs text-zinc-400 active:bg-white/10">✕ Quit</button>
        <div className="text-center">
          <div className="text-[11px] uppercase tracking-widest text-zinc-500">Round</div>
          <div className="text-sm font-bold">{Math.min(state.round + 1, RULES.maxRounds)} / {RULES.maxRounds}</div>
        </div>
        <div className={`flex h-10 w-10 items-center justify-center rounded-full border-2 text-sm font-extrabold ${urgent ? 'border-red-500 text-red-400' : 'border-zinc-600'}`}>
          {Math.max(0, time)}
        </div>
      </header>

      {/* Opponent */}
      <section className="border-b border-white/10 px-3 py-2">
        <div className="mb-2 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-zinc-700 text-xs font-bold">{opponent[0].toUpperCase()}</div>
            <div>
              <div className="text-sm font-semibold leading-tight">{opponent}</div>
              <div className={`text-[10px] ${oppReady ? 'text-emerald-400' : 'text-zinc-500'}`}>{oppReady ? 'Card chosen' : 'Choosing…'}</div>
            </div>
            {oppEmote && <Bubble text={oppEmote} />}
          </div>
          <div className="flex flex-col items-end gap-1">
            <Dots filled={me.lost} label="Opponent knockouts" />
            <span className="text-[10px] text-zinc-500">{opp.deck.length} in deck</span>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {oppRevealed.map((c) => (
            <Card key={c.uid} def={c.def} hp={c.hp} atk={attackValue(opp, c)} atkBonus={c.atkBonus} size="mini" />
          ))}
          {Array.from({ length: oppHidden }, (_, i) => <CardBack key={`h${i}`} />)}
        </div>
      </section>

      {/* Middle: selected card details and matchups */}
      <main className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {!sel ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
            {last ? (
              <p className="text-xs text-zinc-400">
                Last round: you dealt <b className="text-white">{last.damage[0]}</b>, took <b className="text-white">{last.damage[1]}</b>
                {last.knockedOut[1] && ' · knocked out their card'}
                {last.knockedOut[0] && ' · lost your card'}
              </p>
            ) : (
              <p className="text-sm font-semibold">Both players pick a card at the same time.</p>
            )}
            <p className="max-w-[280px] text-xs text-zinc-500">
              Tap a card to see what it does. Element edge hits ×{RULES.strong} and strikes first. First to {RULES.knockoutsToWin} knockouts wins.
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <div className="flex gap-3">
              <Card def={sel.def} hp={sel.hp} atk={attackValue(me, sel)} atkBonus={sel.atkBonus} size="clash" />
              <div className="min-w-0 flex-1 text-sm">
                <div className="font-bold">{cardTitle(sel.def)}</div>
                <div className="text-xs text-zinc-400">{ELEMENT_STYLE[sel.def.element].label} · {CLASS_LABEL[sel.def.cls]} · {sel.def.atk}/{sel.def.hp}</div>
                <div className="mt-2 rounded-lg bg-white/5 p-2 text-xs leading-snug">
                  <b>{TYPE_INFO[sel.def.type].ability}:</b> {abilityText(sel.def.type)}
                </div>
                <div className="mt-2 text-[11px] text-zinc-400">Strong against {beatsText(sel.def.element)}</div>
                {attackValue(me, sel) > sel.def.atk + sel.atkBonus && (
                  <div className="mt-1 text-[11px] text-amber-300">
                    +{attackValue(me, sel) - sel.def.atk - sel.atkBonus} ATK from class synergy / last stand
                  </div>
                )}
              </div>
            </div>

            {buffChoices.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-amber-300">Buff target (+{RULES.buffBonus} ATK)</div>
                <div className="flex gap-1.5">
                  {buffChoices.map((c) => (
                    <Card key={c.uid} def={c.def} hp={c.hp} atk={attackValue(me, c)} atkBonus={c.atkBonus} size="mini"
                      selected={buffTarget === c.uid} onClick={() => setBuffTarget(c.uid)} />
                  ))}
                </div>
              </div>
            )}
            {sel.def.type === 'support' && !sel.buffUsed && buffChoices.length === 0 && (
              <div className="text-[11px] text-zinc-500">No face-up card to Buff yet, so the Buff would be wasted.</div>
            )}

            {oppRevealed.length > 0 && (
              <div>
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">If they play a known card</div>
                <div className="flex flex-col gap-1">
                  {oppRevealed.map((t) => {
                    const p = preview(state, sel, t);
                    return (
                      <div key={t.uid} className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1.5 text-xs">
                        <span>{ELEMENT_STYLE[t.def.element].glyph}</span>
                        <span className="w-24 truncate text-zinc-300">{TYPE_INFO[t.def.type].label} {t.hp}HP</span>
                        <span className={p.kills ? 'font-bold text-emerald-400' : ''}>deal {p.dealt}{p.kills && ' KO'}</span>
                        <span className="text-zinc-600">·</span>
                        <span className={p.dies ? 'font-bold text-red-400' : ''}>take {p.taken}{p.dies && ' KO'}</span>
                        {p.first === 0 && <span className="ml-auto text-[10px] text-amber-300">you first</span>}
                        {p.first === 1 && <span className="ml-auto text-[10px] text-red-300">they first</span>}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* You */}
      <section className="border-t border-white/10 px-3 pb-2 pt-2">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">You</span>
            <Dots filled={opp.lost} label="Your knockouts" />
            {myEmote && <Bubble text={myEmote} />}
          </div>
          <span className="text-[10px] text-zinc-500">{me.deck.length} in deck</span>
        </div>
        <div className="flex justify-between gap-1 pt-2">
          {me.hand.map((c) => (
            <Card key={c.uid} def={c.def} hp={c.hp} atk={attackValue(me, c)} atkBonus={c.atkBonus}
              seen={RULES.hiddenHands && c.revealed} selected={selected === c.uid}
              onClick={() => setSelected(selected === c.uid ? null : c.uid)} />
          ))}
        </div>
      </section>

      {/* Actions */}
      <footer className="flex flex-col gap-2 px-3 pb-3">
        <div className="flex gap-2">
          <button type="button" disabled={!sel || guardsLeft <= 0} onClick={() => submit('guard', selected)}
            className="flex-1 rounded-xl border border-white/20 py-3 text-sm font-bold disabled:opacity-30 active:bg-white/10">
            Guard <span className="block text-[10px] font-normal text-zinc-400">heal +{RULES.guardHeal} · half damage · {guardsLeft} left</span>
          </button>
          <button type="button" disabled={!sel} onClick={() => submit('play', selected)}
            className="flex-[1.3] rounded-xl bg-amber-400 py-3 text-sm font-extrabold text-black disabled:opacity-30 active:bg-amber-300">
            Play card
          </button>
        </div>
        <div className="flex justify-center gap-1.5">
          {EMOTES.map((e) => (
            <button key={e} type="button" onClick={() => sendEmote(e)}
              className="rounded-full bg-white/5 px-3 py-1 text-[11px] text-zinc-300 active:bg-white/15">{e}</button>
          ))}
        </div>
      </footer>

      {clash && <ClashOverlay clash={clash} opponent={opponent} onContinue={continueAfterClash} />}
    </div>
  );
}
