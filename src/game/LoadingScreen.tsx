// Initial loading screen that preloads essential assets for the first match.
import { motion } from 'motion/react';
import type { PreloadProgress } from './assets';
import { FONTS } from './tokens';

export function LoadingScreen({
  progress,
  reducedMotion,
}: {
  progress: PreloadProgress;
  reducedMotion: boolean;
}) {
  const pct = Math.round(progress.ratio * 100);
  return (
    <div className="relative flex h-full flex-col items-center justify-center overflow-hidden bg-[#07070c] px-8 text-center">
      {/* Ambient radial gold glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute h-72 w-72 rounded-full opacity-25 blur-3xl"
        style={{ background: 'radial-gradient(circle, #D4A017 0%, transparent 70%)' }}
      />

      {/* Nine-point star seal */}
      <motion.div
        animate={reducedMotion ? undefined : { rotate: 360 }}
        transition={{ repeat: Infinity, duration: 18, ease: 'linear' }}
        className="relative mb-6 flex h-24 w-24 items-center justify-center"
      >
        <svg viewBox="0 0 120 120" className="h-full w-full drop-shadow-[0_0_16px_rgba(212,160,23,0.45)]">
          <circle cx="60" cy="60" r="52" fill="none" stroke="#D4A017" strokeOpacity="0.35" strokeWidth="1.5" />
          <circle cx="60" cy="60" r="42" fill="none" stroke="#FDE68A" strokeOpacity="0.2" strokeWidth="1" />
          {Array.from({ length: 9 }, (_, i) => {
            const angle = (i * 40 - 90) * (Math.PI / 180);
            const x = 60 + Math.cos(angle) * 47;
            const y = 60 + Math.sin(angle) * 47;
            const colors = ['#EA580C', '#2563EB', '#16A34A', '#A16207', '#CA8A04', '#0891B2', '#64748B', '#D4A017', '#6D28D9'];
            return <circle key={i} cx={x} cy={y} r="4" fill={colors[i]} stroke="#09090e" strokeWidth="1" />;
          })}
          <polygon
            points="60,24 68,52 96,60 68,68 60,96 52,68 24,60 52,52"
            fill="none"
            stroke="#F5B82E"
            strokeWidth="1.5"
            opacity="0.7"
          />
        </svg>
      </motion.div>

      <h1
        className="text-3xl font-black tracking-[0.14em] text-amber-100"
        style={{ fontFamily: FONTS.display }}
      >
        NINEFOLD
      </h1>
      <div
        className="mt-0.5 text-xs font-bold tracking-[0.38em] text-amber-400/80"
        style={{ fontFamily: FONTS.display }}
      >
        LEGENDS
      </div>

      {/* Progress Bar */}
      <div className="mt-8 w-full max-w-[240px]">
        <div className="h-2 w-full overflow-hidden rounded-full bg-white/10 ring-1 ring-white/10">
          <div
            className="h-full rounded-full bg-gradient-to-r from-amber-600 via-amber-400 to-amber-200 transition-[width] duration-150"
            style={{ width: `${Math.max(8, pct)}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px] font-medium text-zinc-400">
          <span>Preparing arena…</span>
          <span className="tabular-nums text-amber-300">{pct}%</span>
        </div>
      </div>
    </div>
  );
}
