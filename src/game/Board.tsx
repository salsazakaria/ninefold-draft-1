// Shared pieces of the battle board (rows, deck pile, wins, element chart, battle slot).
import type { ReactNode } from 'react';
import { BEATS, ELEMENTS, RULES, type CardDef, type Element } from '../engine';
import { Card } from './Card';
import type { ClashStep, ClashView } from './clash';
import { ELEMENT_STYLE } from './theme';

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

export function Empty({ text, h }: { text: string; h: string }) {
  return (
    <div className={`flex w-full items-center justify-center rounded-lg border border-dashed border-white/10 px-2 text-[10px] text-zinc-600 ${h}`}>
      {text}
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
