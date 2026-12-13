// High-fidelity 5:7 collectible card component with element frames, hero art,
// CSS 3D touch tilt, rare holo shine, status tags, and long-press inspection.
import { useCallback, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react';
import type { CardDef } from '../engine';
import {
  CLASS_ICON_ASSETS,
  CORE_ASSETS,
  ELEMENT_ICON_ASSETS,
  FRAME_ASSETS,
  TYPE_ICON_ASSETS,
  isAssetFailed,
  markAssetFailed,
} from './assets';
import { getCardPresentation } from './cardData';
import { playSound, vibrate } from './feedback';
import { useSettings } from './settings';
import { CLASS_LABEL, ELEMENT_STYLE, TYPE_INFO, abilityText, cardTitle } from './theme';
import { ELEMENT_TOKENS, FONTS, SHADOWS } from './tokens';

export type CardSize = 'mini' | 'hand' | 'battle' | 'full';

interface Props {
  def: CardDef;
  hp?: number;
  atk?: number;          // effective ATK (with bonuses); defaults to base
  atkBonus?: number;     // from Buff, shown as a +2 badge
  size?: CardSize;
  selected?: boolean;
  seen?: boolean;        // face up for the opponent
  dim?: boolean;
  tired?: boolean;
  guardGlow?: boolean;
  endureGlow?: boolean;
  cracked?: boolean;
  onClick?: () => void;
  onInspect?: (def: CardDef, hp?: number, atk?: number, atkBonus?: number) => void;
  className?: string;
}

// Strict 5:7 aspect ratios across all four sizes, tuned for 360-430px portrait screens.
const DIMS: Record<CardSize, string> = {
  mini: 'w-[52px] h-[73px] rounded-[7px]',
  hand: 'w-[56px] h-[78px] rounded-[8px]',
  battle: 'w-[96px] h-[134px] rounded-[12px]',
  full: 'w-[270px] h-[378px] rounded-[18px]',
};

const LONG_PRESS_MS = 420;

/** Dark-fantasy monster silhouette fallback for the 35 non-hero origin cards (or missing art). */
function SilhouetteBackdrop({ def }: { def: CardDef }) {
  const tok = ELEMENT_TOKENS[def.element];
  const glyph = ELEMENT_STYLE[def.element].glyph;
  return (
    <div
      className="absolute inset-0 flex items-center justify-center overflow-hidden"
      style={{
        background: `radial-gradient(circle at 50% 38%, ${tok.primary}44 0%, ${tok.deep}99 48%, #09090f 92%)`,
      }}
    >
      {/* Subtle mystical halo */}
      <div
        className="absolute h-[78%] w-[78%] rounded-full opacity-35 blur-md"
        style={{ background: `radial-gradient(circle, ${tok.bright}, transparent 70%)` }}
      />
      {/* Stylized cloaked/horned monster silhouette */}
      <svg
        viewBox="0 0 120 150"
        className="relative h-[82%] w-[82%] opacity-85 drop-shadow-[0_4px_10px_rgba(0,0,0,0.9)]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={`sil-${def.element}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1e1e2b" />
            <stop offset="100%" stopColor="#07070c" />
          </linearGradient>
        </defs>
        {/* Horns / silhouette crown based on class */}
        {def.cls === 'beast' && (
          <path d="M36 42 L20 14 L46 32 M84 42 L100 14 L74 32" fill="#0d0d14" stroke={tok.bright} strokeWidth="2.2" />
        )}
        {def.cls === 'mythic' && (
          <path d="M60 12 L72 34 L60 28 L48 34 Z" fill={tok.bright} opacity="0.7" />
        )}
        {def.cls === 'construct' && (
          <polygon points="38,28 60,14 82,28 76,50 44,50" fill="#12121b" stroke={tok.bright} strokeWidth="2" />
        )}
        {/* Shoulders & cloak */}
        <path
          d="M16 146 C18 96 32 76 46 70 C40 62 39 46 46 36 C52 28 68 28 74 36 C81 46 80 62 74 70 C88 76 102 96 104 146 Z"
          fill={`url(#sil-${def.element})`}
          stroke={tok.primary}
          strokeOpacity="0.55"
          strokeWidth="2"
        />
        {/* Glowing monster eyes */}
        <ellipse cx="52" cy="48" rx="4.5" ry="2.2" fill={tok.bright} />
        <ellipse cx="68" cy="48" rx="4.5" ry="2.2" fill={tok.bright} />
      </svg>
      <span className="sr-only">{glyph}</span>
    </div>
  );
}

/** Asset image that falls back cleanly to a provided fallback node when missing. */
export function SafeIcon({
  src,
  alt,
  fallback,
  className = '',
}: {
  src: string;
  alt: string;
  fallback: string;
  className?: string;
}) {
  const [broken, setBroken] = useState(() => isAssetFailed(src));
  useEffect(() => {
    setBroken(isAssetFailed(src));
  }, [src]);

  if (broken) {
    return (
      <span className={`inline-flex items-center justify-center leading-none ${className}`} aria-hidden="true">
        {fallback}
      </span>
    );
  }
  return (
    <img
      src={src}
      alt={alt}
      draggable={false}
      onError={() => {
        markAssetFailed(src);
        setBroken(true);
      }}
      className={`object-contain select-none ${className}`}
    />
  );
}

export function Card({
  def,
  hp = def.hp,
  atk = def.atk,
  atkBonus = 0,
  size = 'hand',
  selected,
  seen,
  dim,
  tired,
  guardGlow,
  endureGlow,
  cracked,
  onClick,
  onInspect,
  className = '',
}: Props) {
  const { settings } = useSettings();
  const el = ELEMENT_STYLE[def.element];
  const tok = ELEMENT_TOKENS[def.element];
  const pres = getCardPresentation(def);

  const frameUrl = FRAME_ASSETS[def.element];
  const [frameBroken, setFrameBroken] = useState(() => isAssetFailed(frameUrl));
  const [artBroken, setArtBroken] = useState(() => isAssetFailed(pres.artUrl));

  useEffect(() => {
    setFrameBroken(isAssetFailed(frameUrl));
  }, [frameUrl]);

  useEffect(() => {
    setArtBroken(isAssetFailed(pres.artUrl));
  }, [pres.artUrl]);

  // CSS 3D pointer tilt (max ~12 deg) and holo light angle.
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  const tiltEnabled = !settings.reducedMotion && (size === 'full' || size === 'battle' || size === 'hand');
  const maxTilt = size === 'full' ? 12 : size === 'battle' ? 10 : 7;

  const updateTilt = useCallback(
    (clientX: number, clientY: number) => {
      if (!tiltEnabled || !cardRef.current) return;
      const rect = cardRef.current.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) return;
      const px = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      const py = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
      setTilt({
        rx: (0.5 - py) * maxTilt * 2,
        ry: (px - 0.5) * maxTilt * 2,
        gx: Math.round(px * 100),
        gy: Math.round(py * 100),
        active: true,
      });
    },
    [tiltEnabled, maxTilt],
  );

  const resetTilt = useCallback(() => {
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });
  }, []);

  // Long-press detection for Card Detail View.
  const holdTimer = useRef<number | null>(null);
  const holdStart = useRef<{ x: number; y: number } | null>(null);
  const didLongPress = useRef(false);

  const clearHold = useCallback(() => {
    if (holdTimer.current !== null) {
      window.clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
  }, []);

  useEffect(() => clearHold, [clearHold]);

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>) => {
    updateTilt(e.clientX, e.clientY);
    didLongPress.current = false;
    if (!onInspect) return;
    holdStart.current = { x: e.clientX, y: e.clientY };
    clearHold();
    holdTimer.current = window.setTimeout(() => {
      didLongPress.current = true;
      vibrate('tap');
      playSound('tap');
      onInspect(def, hp, atk, atkBonus);
    }, LONG_PRESS_MS);
  };

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (e.buttons > 0 || e.pointerType === 'mouse') {
      updateTilt(e.clientX, e.clientY);
    }
    if (holdStart.current && holdTimer.current !== null) {
      const dx = Math.abs(e.clientX - holdStart.current.x);
      const dy = Math.abs(e.clientY - holdStart.current.y);
      if (dx > 10 || dy > 10) clearHold();
    }
  };

  const handlePointerUp = () => {
    clearHold();
    resetTilt();
  };

  const handleClick = () => {
    if (didLongPress.current) {
      didLongPress.current = false;
      return;
    }
    if (onClick) {
      playSound('tap');
      vibrate('tap');
      onClick();
    }
  };

  const boosted = atk > def.atk;
  const hurt = hp < def.hp;
  const over = hp > def.hp;
  const isFull = size === 'full';
  const isBattle = size === 'battle';
  const isCompact = size === 'mini' || size === 'hand';
  const hpDisplay = hurt ? `${hp}/${def.hp}` : `${hp}`;

  const tiltStyle: CSSProperties = {
    transform: tilt.active
      ? `perspective(650px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) ${selected ? 'translateY(-10px) scale(1.04)' : ''}`
      : selected
        ? 'translateY(-10px) scale(1.04)'
        : undefined,
    boxShadow: selected
      ? `0 14px 28px rgba(0,0,0,0.82), 0 0 0 2px #fff, 0 0 20px ${tok.glow}`
      : guardGlow
        ? '0 0 24px rgba(56, 189, 248, 0.8), 0 12px 24px rgba(0,0,0,0.8)'
        : endureGlow
          ? '0 0 24px rgba(52, 211, 153, 0.8), 0 12px 24px rgba(0,0,0,0.8)'
          : isBattle || isFull
            ? SHADOWS.battleCard
            : SHADOWS.card,
  };

  const interactive = Boolean(onClick || onInspect);

  return (
    <div
      ref={cardRef}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={`${pres.displayName}, ${el.label} ${TYPE_INFO[def.type].label}, ATK ${atk}, HP ${hpDisplay}`}
      onClick={handleClick}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleClick();
              }
            }
          : undefined
      }
      onContextMenu={
        onInspect
          ? (e) => {
              e.preventDefault();
              playSound('tap');
              onInspect(def, hp, atk, atkBonus);
            }
          : undefined
      }
      onPointerDown={interactive || tiltEnabled ? handlePointerDown : undefined}
      onPointerMove={tiltEnabled ? handlePointerMove : undefined}
      onPointerUp={interactive || tiltEnabled ? handlePointerUp : undefined}
      onPointerCancel={interactive || tiltEnabled ? handlePointerUp : undefined}
      onPointerLeave={tiltEnabled ? handlePointerUp : undefined}
      style={tiltStyle}
      className={`card-surface relative shrink-0 select-none overflow-hidden text-left transition-[transform,box-shadow,filter] duration-150 will-change-transform ${DIMS[size]} ${
        onClick ? 'cursor-pointer' : ''
      } ${tired ? 'brightness-[0.55] saturate-[0.35]' : dim ? 'opacity-45 saturate-75' : ''} ${className}`}
    >
      {/* 1. Art Layer — cropped cleanly inside the upper/mid art window */}
      <div
        className={`absolute inset-x-0 top-0 overflow-hidden bg-[#0a0a10] ${
          isFull ? 'bottom-[37%]' : isBattle ? 'bottom-[34%]' : 'bottom-[24%]'
        }`}
      >
        {pres.artUrl && !artBroken ? (
          <img
            src={pres.artUrl}
            alt={pres.displayName}
            draggable={false}
            onError={() => {
              if (pres.artUrl) markAssetFailed(pres.artUrl);
              setArtBroken(true);
            }}
            className="h-full w-full object-cover object-top"
          />
        ) : (
          <SilhouetteBackdrop def={def} />
        )}
        {/* Moody bottom gradient so lower frame panel blends seamlessly */}
        <div
          className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
          style={{ background: 'linear-gradient(to top, rgba(9,9,14,0.92), transparent)' }}
        />
      </div>

      {/* 2. Lower Dark Panel Backdrop (ensures legibility even if frame PNG fails) */}
      <div
        className={`absolute inset-x-0 bottom-0 bg-[#0b0b12] ${
          isFull ? 'h-[39%]' : isBattle ? 'h-[38%]' : 'h-[28%]'
        }`}
      />

      {/* 3. Ornate Element Frame Overlay (transparent center art window) */}
      {!frameBroken ? (
        <img
          src={frameUrl}
          alt=""
          aria-hidden="true"
          draggable={false}
          onError={() => {
            markAssetFailed(frameUrl);
            setFrameBroken(true);
          }}
          className="pointer-events-none absolute inset-0 h-full w-full object-fill"
        />
      ) : (
        <div
          className="pointer-events-none absolute inset-0 rounded-[inherit] border-2"
          style={{
            borderColor: tok.primary,
            boxShadow: `inset 0 0 0 1px ${tok.bright}55`,
          }}
        />
      )}

      {/* 4. Rare Holo Shine Overlay (hero cards) */}
      {pres.isRare && !settings.reducedMotion && (
        <div
          className="pointer-events-none absolute inset-0 mix-blend-color-dodge transition-opacity duration-200"
          style={{
            opacity: tilt.active ? 0.55 : isFull ? 0.28 : 0.16,
            background: `linear-gradient(${115 + (tilt.gx - 50) * 0.8}deg, transparent 15%, rgba(255,245,180,0.45) 38%, rgba(120,220,255,0.42) 50%, rgba(215,150,255,0.42) 62%, transparent 85%)`,
          }}
        />
      )}

      {/* 5. Top Header: Name & Element / Type Badge */}
      {isCompact ? (
        <div className="pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between px-[4px] pt-[3px]">
          <span className="flex h-[15px] w-[15px] items-center justify-center rounded-full bg-black/80 ring-1 ring-white/25">
            <SafeIcon
              src={ELEMENT_ICON_ASSETS[def.element]}
              alt={el.label}
              fallback={el.glyph}
              className="h-[11px] w-[11px] text-[10px]"
            />
          </span>
          <span className="flex h-[15px] w-[15px] items-center justify-center rounded bg-black/80 ring-1 ring-white/20">
            <SafeIcon
              src={TYPE_ICON_ASSETS[def.type]}
              alt={TYPE_INFO[def.type].label}
              fallback={TYPE_INFO[def.type].letter}
              className="h-[11px] w-[11px] text-[9px] font-black text-white"
            />
          </span>
        </div>
      ) : isBattle ? (
        <div className="pointer-events-none absolute inset-x-[6px] top-[4.5px] flex items-center justify-between gap-1">
          <span
            className="truncate text-[9px] font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.95)]"
            style={{ fontFamily: FONTS.display }}
          >
            {pres.isHero ? pres.displayName : cardTitle(def)}
          </span>
          <span className="flex h-[16px] w-[16px] shrink-0 items-center justify-center rounded-full bg-black/80 ring-1 ring-white/25">
            <SafeIcon
              src={ELEMENT_ICON_ASSETS[def.element]}
              alt={el.label}
              fallback={el.glyph}
              className="h-[12px] w-[12px] text-[10px]"
            />
          </span>
        </div>
      ) : (
        /* FULL SIZE HEADER */
        <div className="pointer-events-none absolute inset-x-[18px] top-[13px] flex items-center justify-between gap-2">
          <div className="min-w-0">
            <div
              className="truncate text-[14px] font-bold tracking-wide text-white drop-shadow-[0_1px_3px_rgba(0,0,0,0.95)]"
              style={{ fontFamily: FONTS.display }}
            >
              {pres.displayName}
            </div>
          </div>
          <span
            className="flex h-[24px] w-[24px] shrink-0 items-center justify-center rounded-full bg-black/85 ring-1"
            style={{ borderColor: tok.bright }}
          >
            <SafeIcon
              src={ELEMENT_ICON_ASSETS[def.element]}
              alt={el.label}
              fallback={el.glyph}
              className="h-[17px] w-[17px] text-[13px]"
            />
          </span>
        </div>
      )}

      {/* 6. Lower Third Info (Battle & Full) */}
      {isBattle && (
        <div className="pointer-events-none absolute inset-x-[7px] bottom-[22px] flex flex-col items-center">
          <div className="flex items-center gap-1 text-[8.5px] font-semibold uppercase tracking-wide text-zinc-200">
            <SafeIcon
              src={TYPE_ICON_ASSETS[def.type]}
              alt={TYPE_INFO[def.type].label}
              fallback={TYPE_INFO[def.type].letter}
              className="h-[10px] w-[10px]"
            />
            <span className="truncate">{TYPE_INFO[def.type].label}</span>
            <span className="text-zinc-500">·</span>
            <SafeIcon
              src={CLASS_ICON_ASSETS[def.cls]}
              alt={CLASS_LABEL[def.cls]}
              fallback=""
              className="h-[10px] w-[10px]"
            />
          </div>
          <div className="mt-[2px] truncate text-[8.5px] font-bold text-amber-300">
            {TYPE_INFO[def.type].ability}
          </div>
        </div>
      )}

      {isFull && (
        <div className="pointer-events-none absolute inset-x-[16px] top-[61.5%] bottom-[56px] flex flex-col justify-between">
          {/* Type & Class bar */}
          <div className="flex items-center justify-between px-1 text-[11px] font-semibold text-zinc-100">
            <span className="flex items-center gap-1.5">
              <SafeIcon
                src={TYPE_ICON_ASSETS[def.type]}
                alt={TYPE_INFO[def.type].label}
                fallback={TYPE_INFO[def.type].letter}
                className="h-[14px] w-[14px]"
              />
              <span>{TYPE_INFO[def.type].label}</span>
            </span>
            <span className="flex items-center gap-1.5 text-zinc-300">
              <SafeIcon
                src={CLASS_ICON_ASSETS[def.cls]}
                alt={CLASS_LABEL[def.cls]}
                fallback=""
                className="h-[14px] w-[14px]"
              />
              <span>{CLASS_LABEL[def.cls]}</span>
            </span>
          </div>

          {/* Ability box */}
          <div className="rounded-md bg-white/[0.04] px-2 py-1 text-[10.5px] leading-snug text-zinc-200 ring-1 ring-white/10">
            <span className="font-bold text-amber-300">{TYPE_INFO[def.type].ability}: </span>
            <span>{abilityText(def.type, 'attackBlock')}</span>
          </div>

          {/* Italic character quote — centered cleanly above bottom stat medallions */}
          <p className="line-clamp-2 px-3 text-center text-[10px] italic leading-tight text-zinc-400">
            “{pres.quote}”
          </p>
        </div>
      )}

      {/* 7. Bottom ATK / HP Medallions — High Contrast & Readability First */}
      {isCompact ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between bg-gradient-to-t from-black/95 via-black/80 to-transparent px-[4px] pb-[2px] pt-[5px]">
          <span
            className={`text-[12px] font-black leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,1)] ${
              boosted ? 'text-amber-300' : 'text-white'
            }`}
            style={{ fontFamily: FONTS.display }}
          >
            {atk}
          </span>
          <span
            className={`font-black leading-none tabular-nums drop-shadow-[0_1px_2px_rgba(0,0,0,1)] ${
              hurt ? 'text-[10.5px] text-red-400' : over ? 'text-[12px] text-emerald-300' : 'text-[12px] text-white'
            }`}
            style={{ fontFamily: FONTS.display }}
          >
            {hpDisplay}
          </span>
        </div>
      ) : isBattle ? (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-[6px] pb-[3px]">
          <div className="flex flex-col items-start">
            <span className="text-[7px] font-bold uppercase tracking-wider text-zinc-400">ATK</span>
            <span
              className={`text-[15px] font-black leading-none tabular-nums ${
                boosted ? 'text-amber-300' : 'text-white'
              }`}
              style={{ fontFamily: FONTS.display }}
            >
              {atk}
            </span>
          </div>
          <span className="mb-[2px] text-[6.5px] font-bold tracking-[0.14em] text-zinc-500">NF·14</span>
          <div className="flex flex-col items-end">
            <span className="text-[7px] font-bold uppercase tracking-wider text-zinc-400">HP</span>
            <span
              className={`font-black leading-none tabular-nums ${
                hurt
                  ? 'text-[12.5px] text-red-400'
                  : over
                    ? 'text-[15px] text-emerald-300'
                    : 'text-[15px] text-white'
              }`}
              style={{ fontFamily: FONTS.display }}
            >
              {hpDisplay}
            </span>
          </div>
        </div>
      ) : (
        /* FULL SIZE BOTTOM STATS + NINEFOLD - 14 MARK */
        <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between px-[14px] pb-[8px]">
          <div className="flex w-[44px] flex-col items-center">
            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-400">ATK</span>
            <span
              className={`text-[22px] font-black leading-none tabular-nums ${
                boosted ? 'text-amber-300' : 'text-white'
              }`}
              style={{ fontFamily: FONTS.display }}
            >
              {atk}
            </span>
          </div>
          <div className="mb-[3px] text-[9px] font-bold uppercase tracking-[0.22em] text-zinc-500">
            NINEFOLD · 14
          </div>
          <div className="flex w-[44px] flex-col items-center">
            <span className="text-[9px] font-bold uppercase tracking-widest text-zinc-400">HP</span>
            <span
              className={`font-black leading-none tabular-nums ${
                hurt
                  ? 'text-[16px] text-red-400'
                  : over
                    ? 'text-[22px] text-emerald-300'
                    : 'text-[22px] text-white'
              }`}
              style={{ fontFamily: FONTS.display }}
            >
              {hpDisplay}
            </span>
          </div>
        </div>
      )}

      {/* 8. Buff +2 Badge */}
      {atkBonus > 0 && (
        <span
          className={`pointer-events-none absolute z-10 rounded-full bg-amber-400 font-black text-black shadow-[0_2px_8px_rgba(245,184,46,0.7)] ring-1 ring-amber-100 ${
            isFull
              ? 'right-4 top-12 px-2 py-0.5 text-xs'
              : isBattle
                ? 'right-1.5 top-6 px-1.5 py-0.5 text-[10px]'
                : 'right-0.5 top-[19px] px-1 text-[9px]'
          }`}
        >
          +{atkBonus}
        </span>
      )}

      {/* 9. Seen Tag */}
      {seen && (
        <span className="pointer-events-none absolute left-1 top-5 z-10 rounded bg-black/75 px-1 text-[8px] font-bold uppercase tracking-wide text-white/80">
          seen
        </span>
      )}

      {/* 10. Tired Overlay Tag */}
      {tired && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-10 -translate-y-1/2 flex justify-center">
          <span className="rounded bg-black/90 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.12em] text-zinc-200 ring-1 ring-white/25 shadow">
            TIRED
          </span>
        </div>
      )}

      {/* 11. Guard / Endure Aura Ring */}
      {guardGlow && (
        <div className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-2 ring-sky-400/90 animate-pulse" />
      )}
      {endureGlow && (
        <div className="pointer-events-none absolute inset-0 z-10 rounded-[inherit] ring-2 ring-emerald-400/90 animate-pulse" />
      )}

      {/* 12. KO Fracture Crack Overlay */}
      {cracked && (
        <svg
          viewBox="0 0 100 140"
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          aria-hidden="true"
        >
          <path
            d="M12 18 L44 54 L36 74 L68 96 L88 128 M44 54 L78 38 M36 74 L14 102 M68 96 L56 130"
            fill="none"
            stroke="#000000"
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M12 18 L44 54 L36 74 L68 96 L88 128 M44 54 L78 38 M36 74 L14 102 M68 96 L56 130"
            fill="none"
            stroke="#ef4444"
            strokeWidth="1.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.85"
          />
        </svg>
      )}
    </div>
  );
}

export function CardBack({ size = 'mini', className = '' }: { size?: CardSize; className?: string }) {
  const [broken, setBroken] = useState(() => isAssetFailed(CORE_ASSETS.cardBack));

  useEffect(() => {
    setBroken(isAssetFailed(CORE_ASSETS.cardBack));
  }, []);

  return (
    <div
      className={`relative shrink-0 overflow-hidden border border-amber-500/30 shadow-[0_6px_14px_rgba(0,0,0,0.65)] ${DIMS[size]} ${className}`}
      style={{
        background: 'repeating-linear-gradient(45deg, #21212a 0 6px, #14141c 6px 12px)',
      }}
    >
      {!broken ? (
        <img
          src={CORE_ASSETS.cardBack}
          alt="Card back"
          draggable={false}
          onError={() => {
            markAssetFailed(CORE_ASSETS.cardBack);
            setBroken(true);
          }}
          className="h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center">
          <div className="flex h-6 w-6 items-center justify-center rounded-full border border-amber-400/50 bg-black/70 text-[10px] font-black text-amber-300">
            ✦
          </div>
        </div>
      )}
    </div>
  );
}
