import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  RULES, attackValue, blockers, chooseAttack, chooseBlock, createMatch, createRng, resolveRound,
  type Action, type CardDef, type CardInstance, type MatchState, type PlayerState,
} from '../engine';
import { Card, CardBack } from './Card';
import { abPreview, buildClash, buildSteps, type ClashView } from './clash';
import { ELEMENT_STYLE, EMOTES, TYPE_INFO, abilityText, beatsText, cardTitle, weakToText } from './theme';
import {
  BattleSlot, Bubble, DeckPile, ElementChartButton, ElementChartSheet, Empty, Label, Row, Won,
} from './Battle';

interface Props {
  decks: [CardDef[], CardDef[]];
  seed: number;
  opponent: string;
  onEnd: (state: MatchState) => void;
  onQuit: () => void;
}

const STEP_MS = 1700;
const END_MS = 2000;
const TICK = 250;

const fmt = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function Clock({ seconds, grace, active, label }: { seconds: number; grace: number; active: boolean; label: string }) {
  const out = seconds <= 0;
  const low = active && (out || seconds <= 20);
  return (
    <div className="flex flex-col items-center">
      <Label>{label}</Label>
      <span className={`rounded-md px-1 text-[13px] font-extrabold tabular-nums ${active ? 'bg-white/10' : ''} ${low ? 'text-red-400' : active ? 'text-white' : 'text-zinc-500'}`}>
        {out ? `${Math.max(0, Math.ceil(grace))}s` : fmt(seconds)}
      </span>
    </div>
  );
}

function Badges({ top, bottom }: { top: { text: string; strong: boolean }; bottom: { text: string; strong: boolean } }) {
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[22px] flex flex-col items-center gap-0.5">
      <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${top.strong ? 'bg-emerald-400 text-black' : 'bg-black/80 text-emerald-300'}`}>{top.text}</span>
      <span className={`whitespace-nowrap rounded px-1 text-[9px] font-extrabold ${bottom.strong ? 'bg-red-500 text-white' : 'bg-black/80 text-red-300'}`}>{bottom.text}</span>
    </div>
  );
}

const TiredTag = () => (
  <span className="pointer-events-none absolute inset-x-0 top-[30px] mx-auto w-fit rounded bg-black/80 px-1 text-[8px] font-extrabold uppercase tracking-wide text-zinc-300">tired</span>
);

export function BattleAB({ decks, seed, opponent, onEnd, onQuit }: Props) {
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
  const rng = useRef(createRng(seed ^ 0x2f6b3a11));
  const bankRef = useRef(banks[0]);
  bankRef.current = banks[0];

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
      setMyAttack(withBuff({ kind: 'play', uid: card.uid }));
    } else if (phase === 'block' && incoming) {
      const ok = me.hand.filter((c) => myBlockers.has(c.uid));
      const card = ok.find((c) => c.uid === uid) ?? ok[Math.floor(Math.random() * ok.length)];
      resolve(withBuff({ kind: guardsLeft > 0 ? kind : 'play', uid: card.uid }), incoming);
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
    if (state.winner !== null) onEnd(state);
  }, [state, onEnd]);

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
    return (
      <div key={c.uid} className="relative">
        <Card def={c.def} hp={c.hp} atk={attackValue(me, c)} atkBonus={c.atkBonus}
          selected={selected === c.uid} dim={!canPick(c)}
          onClick={canPick(c) ? () => setSelected(selected === c.uid ? null : c.uid) : undefined} />
        {pv && (
          <Badges top={{ text: `${pv.atkDies ? 'KO' : 'hit'} ${pv.toAtk}`, strong: pv.atkDies }}
            bottom={{ text: `${pv.defDies ? 'die' : 'take'} ${pv.toDef}`, strong: pv.defDies }} />
        )}
        {state.tired.includes(c.uid) && !clash && <TiredTag />}
      </div>
    );
  };

  const selCard = sel ? { def: sel.def, hp: sel.hp, atk: attackValue(me, sel) } : null;
  const myAttackCard = myAttack ? me.hand.find((c) => c.uid === myAttack.uid) : null;
  const turn = clash ? clash.round : Math.min(state.round + 1, RULES.abMaxTurns);
  const shownSteps = clash ? steps.slice(Math.max(0, stepIdx - 1), stepIdx + 1) : [];
  const roleMine = clash ? clash.attacker === 0 : iAttack;

  const dashed = (text: ReactNode) => (
    <div className="flex h-[128px] w-[92px] items-center justify-center rounded-xl border border-dashed border-white/15 px-2 text-center text-[10px] text-zinc-500">{text}</div>
  );

  // Their battle slot
  const theirSlot = attackerCard
    ? { def: attackerCard.def, hp: attackerCard.hp, atk: attackValue(opp, attackerCard) }
    : null;
  const theirPlaceholder = phase === 'aiAttack' ? dashed('Choosing an attack…')
    : phase === 'aiBlock' ? <div className="relative"><CardBack size="battle" /><span className="absolute inset-x-0 bottom-2 text-center text-[10px] font-bold text-amber-300">Blocking…</span></div>
      : dashed('Their blocker');
  const mySlot = myAttackCard
    ? { def: myAttackCard.def, hp: myAttackCard.hp, atk: attackValue(me, myAttackCard) }
    : selCard;
  const myPlaceholder = dashed(phase === 'block' ? 'Pick a blocker' : phase === 'attack' ? 'Pick an attacker' : 'Waiting…');

  return (
    <div className="relative flex h-full flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <button type="button" onClick={onQuit} className="rounded-lg px-1 py-1 text-xs text-zinc-400 active:bg-white/10">✕</button>
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-700 text-[11px] font-bold">{opponent[0].toUpperCase()}</div>
          <span className="truncate text-sm font-semibold">{opponent}</span>
          {oppEmote && <Bubble text={oppEmote} />}
        </div>
        <span className="text-[10px] font-semibold text-zinc-500">Attack &amp; Block</span>
      </header>

      {/* 1. Opponent hand | Deck */}
      <Row right={<DeckPile count={opp.deck.length} />} className="pt-1">
        {theirs.hidden.length === 0 ? <Empty text="No hidden cards" h="h-[72px]" /> : theirs.hidden.map((c) => <CardBack key={c.uid} />)}
      </Row>

      {/* 2. Opponent played cards | Won */}
      <Row right={<Won count={me.lost} />} className="border-b border-white/5 pb-1">
        {theirs.played.length === 0 && <Empty text="Their played cards" h="h-[72px]" />}
        {theirs.played.map((c) => {
          const canBlock = !state.tired.includes(c.uid);
          const pv = phase === 'attack' && sel && canBlock ? abPreview(state, 0, sel, c) : null;
          return (
            <div key={c.uid} className="relative">
              <Card def={c.def} hp={c.hp} atk={attackValue(opp, c)} atkBonus={c.atkBonus} size="mini" />
              {pv && (
                <Badges top={{ text: `${pv.defDies ? 'KO' : 'hit'} ${pv.toDef}`, strong: pv.defDies }}
                  bottom={{ text: `${pv.atkDies ? 'die' : 'take'} ${pv.toAtk}`, strong: pv.atkDies }} />
              )}
              {!canBlock && !clash && <TiredTag />}
            </div>
          );
        })}
      </Row>

      {/* 3. Turn | Battle | Clocks */}
      <div className="flex flex-1 flex-col justify-center">
        <Row
          left={(
            <div className="flex flex-col items-center">
              <Label>Turn</Label>
              <span className="text-xl font-black leading-none">{turn}</span>
              <span className="text-[10px] text-zinc-500">/{RULES.abMaxTurns}</span>
              <span className={`mt-1 rounded px-1 text-[9px] font-extrabold ${roleMine ? 'bg-amber-400 text-black' : 'bg-sky-400 text-black'}`}>
                {roleMine ? '⚔ ATK' : '🛡 DEF'}
              </span>
            </div>
          )}
          right={(
            <div className="flex flex-col items-center gap-2">
              <Clock label="Them" seconds={banks[1]} grace={RULES.abOutOfTimeSeconds} active={phase === 'aiAttack' || phase === 'aiBlock'} />
              <Clock label="You" seconds={banks[0]} grace={grace} active={myMove} />
            </div>
          )}>
          <div className="flex w-full items-center justify-center gap-3">
            <BattleSlot label={`${opponent}${!clash && !iAttack ? ' ⚔' : ''}`} me={1} clash={clash} step={step} stepKey={stepIdx}
              card={theirSlot} placeholder={theirPlaceholder} />
            <span className="text-xs font-black text-zinc-600">VS</span>
            <BattleSlot label={`You${!clash && iAttack ? ' ⚔' : ''}`} me={0} clash={clash} step={step} stepKey={stepIdx}
              card={mySlot} placeholder={myPlaceholder} />
          </div>
        </Row>

        <div className="mx-2 mt-2 h-[104px] overflow-hidden rounded-xl bg-white/5 px-3 py-2 text-[11px] leading-snug text-zinc-300">
          {clash ? (
            <button type="button" onClick={tapClash} className="flex h-full w-full flex-col text-left">
              {shownSteps.map((s, i) => {
                const current = i === shownSteps.length - 1;
                const tone = s.tone === 'ko' ? 'text-red-300' : s.tone === 'edge' ? 'text-emerald-300' : s.tone === 'heal' ? 'text-sky-300' : 'text-white';
                return <div key={`${stepIdx}-${i}`} className={current ? `step-in font-semibold ${tone}` : 'text-zinc-500'}>{s.text}</div>;
              })}
              <div className="mt-auto flex items-center justify-between pt-1 text-[10px] text-zinc-500">
                <span>Step {Math.min(stepIdx + 1, steps.length)} / {steps.length}</span>
                <span>{lastStep ? 'Tap to continue' : 'Tap to skip ▸▸'}</span>
              </div>
            </button>
          ) : phase === 'block' && attackerCard ? (
            <>
              <div className="font-semibold text-white">
                Their {ELEMENT_STYLE[attackerCard.def.element].glyph} {cardTitle(attackerCard.def)} attacks with {attackValue(opp, attackerCard)} ATK!
              </div>
              <div>Pick a card to block{guardsLeft > 0 ? ' or Guard' : ''}. Badges show what happens: <span className="text-emerald-300">your hit</span> / <span className="text-red-300">damage you take</span>.</div>
              {sel && <div className="mt-0.5 text-zinc-400"><b className="text-amber-300">{TYPE_INFO[sel.def.type].ability}:</b> {abilityText(sel.def.type, 'attackBlock')}</div>}
            </>
          ) : phase === 'attack' ? (
            sel ? (
              <>
                <div><b className="text-white">{cardTitle(sel.def)}</b> <span className="text-zinc-500">· {ELEMENT_STYLE[sel.def.element].label}</span></div>
                <div><b className="text-amber-300">{TYPE_INFO[sel.def.type].ability}:</b> {abilityText(sel.def.type, 'attackBlock')}</div>
                <div className="text-zinc-400">Strong vs {beatsText(sel.def.element)} · weak to {weakToText(sel.def.element)}. They'll block with whatever counters it best.</div>
                {buffChoices.length > 0 && (
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    <span className="text-zinc-400">Buff:</span>
                    {buffChoices.map((c) => (
                      <button key={c.uid} type="button" onClick={() => setBuffTarget(c.uid)}
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${buffTarget === c.uid ? 'bg-amber-400 text-black' : 'bg-white/10'}`}>
                        {ELEMENT_STYLE[c.def.element].glyph} {TYPE_INFO[c.def.type].letter} {attackValue(me, c)}→{attackValue(me, c) + RULES.buffBonus}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div><b className="text-white">Your turn to attack.</b> Pick a card. They'll see it and choose a blocker. With no element edge, the attacker strikes first. The card you attack with can't block on their next turn.</div>
            )
          ) : phase === 'aiBlock' ? (
            <div>They're looking at your attack and choosing a blocker…</div>
          ) : (
            <div>They're choosing a card to attack with…</div>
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

      <footer className="relative flex items-center gap-2 px-2 pb-3 pt-2">
        <button type="button" onClick={() => setEmoteOpen((o) => !o)}
          className="h-12 w-12 shrink-0 rounded-xl border border-white/15 text-lg active:bg-white/10" aria-label="Emotes">💬</button>
        {phase === 'block' && (
          <button type="button" disabled={!sel || guardsLeft <= 0} onClick={() => act('guard', selected)}
            className="h-12 flex-1 rounded-xl border border-white/20 text-sm font-bold leading-tight disabled:opacity-30 active:bg-white/10">
            Guard<span className="block text-[9px] font-normal text-zinc-400">+{RULES.guardHeal} HP · ½ dmg · {guardsLeft} left</span>
          </button>
        )}
        <button type="button" disabled={!sel || !myMove} onClick={() => act('play', selected)}
          className={`h-12 flex-[1.4] rounded-xl text-sm font-extrabold text-black disabled:opacity-30 ${phase === 'block' ? 'bg-sky-400 active:bg-sky-300' : 'bg-amber-400 active:bg-amber-300'}`}>
          {phase === 'block' ? '🛡 Block' : phase === 'attack' ? '⚔ Attack' : 'Waiting…'}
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
