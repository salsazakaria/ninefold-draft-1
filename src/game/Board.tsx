// Shared pieces of the battle board (rows, deck pile, wins, element chart, animated battle slot).
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { BEATS, ELEMENTS, RULES, type CardDef, type Element } from '../engine';
import { CORE_ASSETS, ELEMENT_ICON_ASSETS, isAssetFailed, markAssetFailed } from './assets';
import { Card, SafeIcon } from './Card';
import type { ClashStep, ClashView } from './clash';
import { useSettings } from './settings';
import { ELEMENT_STYLE } from './theme';
import { ELEMENT_TOKENS, FONTS } from './tokens';

/* ---------- Animated HP Counter (counts down/up number by number) ---------- */

function useAnimatedNumber(target: number, reducedMotion: boolean, stepMs = 48): number {
  const [shown, setShown] = useState(target);
  const currentRef = useRef(target);

  useEffect(() => {
    if (reducedMotion || currentRef.current === target) {
      currentRef.current = target;
      setShown(target);
      return;
    }

    const diff = target - currentRef.current;
    const dir = diff > 0 ? 1 : -1;
    const steps = Math.abs(diff);
    const intervalMs = Math.max(24, Math.min(stepMs, Math.floor(380 / Math.max(1, steps))));

    const id = window.setInterval(() => {
      currentRef.current += dir;
      setShown(currentRef.current);
      if (currentRef.current === target) {
        window.clearInterval(id);
      }
    }, intervalMs);

    return () => window.clearInterval(id);
  }, [target, reducedMotion, stepMs]);

  return shown;
}

/* ---------- Small Board Pieces ---------- */

export function Bubble({ text }: { text: string }) {
  return (
    <span className="emote-pop rounded-full border border-amber-300/40 bg-zinc-950/95 px-2.5 py-1 text-[11px] font-bold text-amber-200 shadow-lg">
      {text}
    </span>
  );
}

/** One board row: left column, cards, right column (upright & readable). */
export function Row({
  children,
  left,
  right,
  className = '',
  inner = 'py-1',
}: {
  children: ReactNode;
  left?: ReactNode;
  right: ReactNode;
  className?: string;
  inner?: string;
}) {
  return (
    <div className={`relative z-10 flex items-center gap-1.5 px-2 ${className}`}>
      <div className="flex w-[42px] shrink-0 flex-col items-center justify-center">{left}</div>
      <div className={`flex min-w-0 flex-1 items-center gap-1 overflow-x-auto no-scrollbar ${inner}`}>
        {children}
      </div>
      <div className="flex w-[44px] shrink-0 flex-col items-center justify-center">{right}</div>
    </div>
  );
}

export const Label = ({ children }: { children: ReactNode }) => (
  <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300/90 drop-shadow-[0_1px_2px_rgba(0,0,0,0.9)]">
    {children}
  </span>
);

export function DeckPile({ count }: { count: number }) {
  const [broken, setBroken] = useState(() => isAssetFailed(CORE_ASSETS.cardBack));

  useEffect(() => {
    setBroken(isAssetFailed(CORE_ASSETS.cardBack));
  }, []);

  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative h-[44px] w-[32px]">
        {count > 2 && (
          <div className="absolute left-[3px] top-[3px] h-full w-full rounded-[5px] border border-amber-500/20 bg-zinc-900/90" />
        )}
        {count > 1 && (
          <div className="absolute left-[1.5px] top-[1.5px] h-full w-full rounded-[5px] border border-amber-500/30 bg-zinc-800/90" />
        )}
        <div
          className="absolute inset-0 overflow-hidden rounded-[5px] border border-amber-400/40 bg-zinc-900 shadow-md"
        >
          {count > 0 && !broken && (
            <img
              src={CORE_ASSETS.cardBack}
              alt=""
              aria-hidden="true"
              onError={() => {
                markAssetFailed(CORE_ASSETS.cardBack);
                setBroken(true);
              }}
              className="h-full w-full object-cover opacity-55"
            />
          )}
          <div className="absolute inset-0 flex items-center justify-center bg-black/35">
            <span
              className="text-[14px] font-black text-white drop-shadow-[0_1px_3px_rgba(0,0,0,1)]"
              style={{ fontFamily: FONTS.display }}
            >
              {count}
            </span>
          </div>
        </div>
      </div>
      <Label>Deck</Label>
    </div>
  );
}

export function Won({ count, mine }: { count: number; mine?: boolean }) {
  return (
    <div className="flex flex-col items-center">
      <span
        className={`text-[20px] font-black leading-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] ${
          mine ? 'text-amber-300' : 'text-red-400'
        }`}
        style={{ fontFamily: FONTS.display }}
      >
        {count}
        <span className="text-[11px] font-bold text-zinc-400">/{RULES.knockoutsToWin}</span>
      </span>
      <Label>Won</Label>
    </div>
  );
}

export function Empty({ text, h }: { text: string; h: string }) {
  return (
    <div
      className={`flex w-full items-center justify-center rounded-lg border border-dashed border-white/15 bg-black/25 px-2 text-[11px] font-medium text-zinc-400/80 ${h}`}
    >
      {text}
    </div>
  );
}

/** Element chart: opens the full "who beats who" sheet. */
export function ElementChartButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="flex h-[64px] w-[40px] flex-col items-center justify-center gap-1 rounded-xl border border-amber-400/30 bg-black/55 backdrop-blur-sm shadow active:scale-95 active:bg-white/10"
      aria-label="Open element chart"
    >
      <span className="grid grid-cols-3 gap-[2px]">
        {ELEMENTS.map((e) => (
          <SafeIcon
            key={e}
            src={ELEMENT_ICON_ASSETS[e]}
            alt={ELEMENT_STYLE[e].label}
            fallback={ELEMENT_STYLE[e].glyph}
            className="h-[9px] w-[9px] text-[8px]"
          />
        ))}
      </span>
      <Label>Chart</Label>
    </button>
  );
}

export function ElementChartSheet({
  onClose,
  highlight,
}: {
  onClose: () => void;
  highlight?: Element;
}) {
  return (
    <div
      className="absolute inset-0 z-40 flex items-end bg-black/70 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full rounded-t-2xl border-t border-amber-400/25 bg-[#0e0e16] p-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-1.5 flex items-center justify-between">
          <span
            className="text-base font-bold tracking-wide text-amber-200"
            style={{ fontFamily: FONTS.display }}
          >
            Element Chart
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200 active:bg-white/20"
          >
            Close
          </button>
        </div>
        <p className="mb-3 text-xs text-zinc-300">
          Strong: <b className="text-emerald-300">×{RULES.strong}</b> damage &amp; strikes first.
          Resisted: <b className="text-red-300">×{RULES.resisted}</b>. Everything else ×1.
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {ELEMENTS.map((e) => {
            const tok = ELEMENT_TOKENS[e];
            return (
              <div
                key={e}
                className={`rounded-xl px-2 py-2 ${
                  highlight === e
                    ? 'bg-amber-400/20 ring-1 ring-amber-400'
                    : 'bg-white/[0.04] ring-1 ring-white/10'
                }`}
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <SafeIcon
                    src={ELEMENT_ICON_ASSETS[e]}
                    alt={ELEMENT_STYLE[e].label}
                    fallback={ELEMENT_STYLE[e].glyph}
                    className="h-4 w-4 shrink-0"
                  />
                  <span style={{ color: tok.bright }}>{ELEMENT_STYLE[e].label}</span>
                </div>
                <div className="mt-1 text-[11px] leading-tight text-zinc-300">
                  beats{' '}
                  {BEATS[e].map((x) => ELEMENT_STYLE[x].label).join(' & ')}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** A card slot in the 2.5D battle arena. Follows clash steps with smooth HP count-down. */
export function BattleSlot({
  label,
  card,
  step,
  me,
  clash,
  stepKey,
  placeholder,
  onInspect,
}: {
  label: string;
  card?: { def: CardDef; hp: number; atk: number; atkBonus?: number } | null;
  step?: ClashStep;
  me: 0 | 1;
  clash: ClashView | null;
  stepKey: number;
  placeholder: ReactNode;
  onInspect?: (def: CardDef, hp?: number, atk?: number, atkBonus?: number) => void;
}) {
  const { settings } = useSettings();
  const side = clash?.sides[me];
  const hit =
    step?.hit && step.hit.target === me
      ? step.hit
      : step?.hit2 && step.hit2.target === me
        ? step.hit2
        : undefined;
  const isHeal = Boolean(hit && 'heal' in hit && hit.heal);
  const lunge = !settings.reducedMotion && step?.attacker === me;
  const shouldShake = !settings.reducedMotion && Boolean(hit && !isHeal && hit.amount > 0);
  const ko = Boolean(step?.ko?.[me]);
  const isGuardGlow = Boolean(side?.action === 'guard' && step);
  const isEndureGlow = Boolean(isHeal && side?.endure && step?.tone === 'heal');

  const rawHp = side && step ? step.hp[me] : card?.hp ?? 0;
  const animatedHp = useAnimatedNumber(rawHp, settings.reducedMotion);

  const activeDef = side ? side.card : card?.def;
  const tok = activeDef ? ELEMENT_TOKENS[activeDef.element] : null;

  return (
    <div className="flex flex-col items-center gap-1">
      <span className="max-w-[106px] truncate">
        <Label>{label}</Label>
      </span>
      <div
        key={`${clash?.round ?? 'idle'}-${stepKey}-${activeDef?.id ?? 'empty'}`}
        className={`relative ${
          lunge ? (me === 0 ? 'lunge-left' : 'lunge-right') : ''
        } ${shouldShake ? 'shake' : ''} ${
          !clash && card && !settings.reducedMotion ? (me === 1 ? 'slide-down' : 'slide-up') : ''
        }`}
      >
        {/* Grounded table aura under active battle card */}
        {tok && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-2 -z-10 rounded-2xl blur-md transition-opacity duration-300"
            style={{
              background: `radial-gradient(circle, ${ko ? 'rgba(239,68,68,0.3)' : tok.glow} 0%, transparent 72%)`,
              opacity: ko ? 0.45 : 0.7,
            }}
          />
        )}

        {side && step ? (
          <Card
            def={side.card}
            hp={animatedHp}
            atk={side.atk}
            size="battle"
            guardGlow={isGuardGlow}
            endureGlow={isEndureGlow}
            cracked={ko}
            onInspect={onInspect}
            className={ko ? 'grayscale opacity-75 transition-all duration-300' : ''}
          />
        ) : card ? (
          <Card
            def={card.def}
            hp={card.hp}
            atk={card.atk}
            atkBonus={card.atkBonus}
            size="battle"
            onInspect={onInspect}
          />
        ) : (
          placeholder
        )}

        {/* Damage / Heal floating popup */}
        {hit && (
          <span
            className={`dmg-pop pointer-events-none absolute -right-3 top-6 z-20 rounded-full border px-2 py-0.5 text-sm font-black shadow-lg ${
              isHeal
                ? 'border-emerald-200/70 bg-emerald-400 text-black'
                : 'border-red-200/60 bg-red-600 text-white'
            }`}
            style={{
              fontFamily: FONTS.display,
              animationDelay: settings.reducedMotion ? '0s' : '0.16s',
            }}
          >
            {isHeal ? '+' : '−'}
            {hit.amount}
          </span>
        )}

        {/* Guard emblem */}
        {isGuardGlow && (
          <span
            className="pointer-events-none absolute -left-2.5 top-6 z-20 flex h-7 w-7 items-center justify-center rounded-full border border-sky-300 bg-sky-950/90 text-sm shadow-[0_0_12px_rgba(56,189,248,0.8)]"
            aria-label="Guarding"
          >
            🛡
          </span>
        )}

        {/* KO Stamp */}
        {ko && (
          <div className="ko-stamp pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
            <span
              className="-rotate-12 rounded-md border-[3px] border-red-500 bg-black/80 px-2.5 py-0.5 text-xl font-black tracking-widest text-red-400 shadow-[0_0_20px_rgba(239,68,68,0.7)]"
              style={{ fontFamily: FONTS.display }}
            >
              KO
            </span>
          </div>
        )}
      </div>
    </div>
  );
}
