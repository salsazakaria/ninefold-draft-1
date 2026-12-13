import { useEffect } from 'react';
import { Card } from './Card';
import type { ClashSide, ClashView } from './clash';

function multTag(m: number) {
  if (m > 1) return <span className="rounded bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-extrabold text-black">STRONG ×{m}</span>;
  if (m < 1) return <span className="rounded bg-zinc-500/90 px-1.5 py-0.5 text-[10px] font-extrabold text-black">WEAK ×{m}</span>;
  return null;
}

function Side({ side, label, delay }: { side: ClashSide; label: string; delay: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="relative">
        <Card def={side.card} hp={side.hpAfter} atk={side.atk} size="clash" className={side.ko ? 'grayscale' : ''} />
        {side.ko && (
          <div className="ko-stamp absolute inset-0 flex items-center justify-center" style={{ animationDelay: delay }}>
            <span className="-rotate-12 rounded-lg border-4 border-red-500 bg-black/70 px-3 py-1 text-2xl font-black text-red-500">KO</span>
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-col gap-1.5">
        <span className="text-[11px] uppercase tracking-widest text-zinc-400">{label}</span>
        {side.action === 'guard' ? (
          <span className="text-sm font-bold text-sky-300">🛡 Guard +{side.healed} HP</span>
        ) : (
          <div className="dmg-pop flex items-center gap-2" style={{ animationDelay: delay }}>
            <span className="text-2xl font-black text-amber-300">hits {side.dealt}</span>
            {multTag(side.mult)}
          </div>
        )}
        <span className="text-xs text-zinc-300">
          HP {side.hpBefore} → <b className={side.ko ? 'text-red-400' : 'text-white'}>{side.hpAfter}</b>
        </span>
      </div>
    </div>
  );
}

export function ClashOverlay({ clash, opponent, onContinue }: { clash: ClashView; opponent: string; onContinue: () => void }) {
  useEffect(() => {
    const t = window.setTimeout(onContinue, 5000);
    return () => window.clearTimeout(t);
  }, [onContinue]);

  const [mine, theirs] = clash.sides;
  return (
    <button type="button" onClick={onContinue}
      className="clash-in absolute inset-0 z-20 flex flex-col items-center justify-center gap-4 bg-[#060608] px-5 text-left">
      <div className="text-xs font-bold uppercase tracking-[0.3em] text-zinc-500">Round {clash.round}</div>
      <div className="slide-down"><Side side={theirs} label={opponent} delay="0.5s" /></div>
      <div className="text-lg font-black tracking-widest text-zinc-600">VS</div>
      <div className="slide-up"><Side side={mine} label="You" delay="0.5s" /></div>
      <ul className="mt-2 flex max-w-[320px] flex-col gap-1 text-center text-xs text-zinc-300">
        {clash.lines.map((l) => <li key={l}>{l}</li>)}
      </ul>
      <span className="text-[11px] text-zinc-600">Tap to continue</span>
    </button>
  );
}
