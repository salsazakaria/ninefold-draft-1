import type { CardDef } from '../engine';
import { ELEMENT_STYLE, TYPE_INFO, cardTitle } from './theme';

type Size = 'hand' | 'mini' | 'clash';

interface Props {
  def: CardDef;
  hp?: number;
  atk?: number;          // effective ATK (with bonuses); defaults to base
  atkBonus?: number;     // from Buff, shown as a badge
  size?: Size;
  selected?: boolean;
  seen?: boolean;        // face up for the opponent
  dim?: boolean;
  onClick?: () => void;
  className?: string;
}

const DIMS: Record<Size, string> = {
  mini: 'w-[58px] h-[82px] rounded-lg',
  hand: 'w-[66px] h-[94px] rounded-xl',
  clash: 'w-[128px] h-[180px] rounded-2xl',
};

export function Card({ def, hp = def.hp, atk = def.atk, atkBonus = 0, size = 'hand', selected, seen, dim, onClick, className = '' }: Props) {
  const Tag = onClick ? 'button' : 'div';
  const el = ELEMENT_STYLE[def.element];
  const big = size === 'clash';
  const num = big ? 'text-xl' : size === 'mini' ? 'text-[11px]' : 'text-[13px]';
  const unit = big ? 'text-[10px]' : size === 'mini' ? 'text-[7px]' : 'text-[8px]';
  const boosted = atk > def.atk;
  const hurt = hp < def.hp;
  const over = hp > def.hp;
  return (
    <Tag
      {...(onClick ? { type: 'button' as const, onClick } : {})}
      className={`relative shrink-0 overflow-hidden text-left border-2 transition-transform duration-150 ${DIMS[size]}
        ${selected ? 'border-white -translate-y-3 shadow-[0_0_0_3px_rgba(255,255,255,0.25)]' : 'border-black/40'}
        ${dim ? 'opacity-40' : ''} ${className}`}
      style={{ background: `linear-gradient(160deg, ${el.color} 0%, ${el.color}cc 45%, #111118 100%)` }}
    >
      <div className={`absolute inset-x-0 top-0 flex items-center justify-between ${big ? 'p-2' : 'px-1 pt-1'}`}>
        <span className={`${big ? 'text-lg' : 'text-[11px]'} leading-none`}>{el.glyph}</span>
        <span className={`rounded bg-black/50 font-extrabold text-white ${big ? 'px-1.5 py-0.5 text-sm' : 'px-1 text-[10px]'}`}>
          {TYPE_INFO[def.type].letter}
        </span>
      </div>

      <div className={`absolute inset-x-0 flex items-center justify-center ${big ? 'top-9 bottom-14' : 'top-4 bottom-6'}`}>
        <span className={`${big ? 'text-5xl' : size === 'mini' ? 'text-xl' : 'text-2xl'} opacity-80 drop-shadow`}>{el.glyph}</span>
      </div>

      {big && (
        <div className="absolute inset-x-0 bottom-11 px-2 text-center text-[11px] font-semibold leading-tight text-white/90">
          {cardTitle(def)}
        </div>
      )}

      <div className={`absolute inset-x-0 bottom-0 flex items-center justify-between bg-black/60 ${big ? 'px-2 py-1.5' : 'px-1 py-0.5'}`}>
        <span className={`font-extrabold ${num} ${boosted ? 'text-amber-300' : 'text-white'}`}>
          {atk}<span className={`${unit} ml-0.5 font-bold opacity-70`}>ATK</span>
        </span>
        <span className={`font-extrabold ${num} ${hurt ? 'text-red-300' : over ? 'text-emerald-300' : 'text-white'}`}>
          {hp}<span className={`${unit} ml-0.5 font-bold opacity-70`}>HP</span>
        </span>
      </div>

      {atkBonus > 0 && (
        <span className="absolute right-1 top-5 rounded-full bg-amber-400 px-1 text-[9px] font-extrabold text-black">+{atkBonus}</span>
      )}
      {seen && (
        <span className="absolute left-1 top-5 rounded bg-black/60 px-1 text-[8px] font-bold uppercase tracking-wide text-white/80">seen</span>
      )}
    </Tag>
  );
}

export function CardBack({ size = 'mini' }: { size?: Size }) {
  return (
    <div className={`relative shrink-0 overflow-hidden border-2 border-black/40 ${DIMS[size]}`}
      style={{ background: 'repeating-linear-gradient(45deg, #27272a 0 6px, #1c1c22 6px 12px)' }}>
      <div className="absolute inset-0 flex items-center justify-center text-[10px] font-extrabold tracking-widest text-zinc-500">IX</div>
    </div>
  );
}
