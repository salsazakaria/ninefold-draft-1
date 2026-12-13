// Full-size Card Detail View opened by long-pressing (or right-clicking) any card.
import { motion } from 'motion/react';
import { BEATS, RULES, type CardDef } from '../engine';
import { ELEMENT_ICON_ASSETS } from './assets';
import { Card, SafeIcon } from './Card';
import { useSettings } from './settings';
import { CLASS_LABEL, ELEMENT_STYLE, TYPE_INFO, weakToList } from './theme';
import { ELEMENT_TOKENS, FONTS } from './tokens';

export interface InspectedCard {
  def: CardDef;
  hp?: number;
  atk?: number;
  atkBonus?: number;
}

export function CardDetailModal({
  card,
  onClose,
}: {
  card: InspectedCard;
  onClose: () => void;
}) {
  const { settings } = useSettings();
  const { def, hp = def.hp, atk = def.atk, atkBonus = 0 } = card;
  const el = ELEMENT_STYLE[def.element];
  const tok = ELEMENT_TOKENS[def.element];
  const beats = BEATS[def.element];
  const weakTo = weakToList(def.element);
  const isLD = def.element === 'light' || def.element === 'dark';

  return (
    <motion.div
      initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: settings.reducedMotion ? 0.12 : 0.2 }}
      className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/82 px-4 py-5 backdrop-blur-md"
      onClick={onClose}
    >
      <motion.div
        initial={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={settings.reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 10 }}
        transition={{ duration: settings.reducedMotion ? 0.12 : 0.24 }}
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-full w-full max-w-[360px] flex-col items-center overflow-y-auto rounded-2xl border border-white/15 bg-[#0e0e16]/95 p-4 shadow-2xl"
        style={{ boxShadow: `0 24px 60px rgba(0,0,0,0.85), 0 0 35px ${tok.tint}` }}
      >
        {/* Full-size 5:7 Card with interactive tilt & holo shine */}
        <div className="my-1">
          <Card def={def} hp={hp} atk={atk} atkBonus={atkBonus} size="full" />
        </div>

        <p className="mt-1.5 text-[11px] text-zinc-400">
          {settings.reducedMotion ? 'Card details' : 'Drag across card to tilt · Tap outside to close'}
        </p>

        {/* Card-specific Element Matchup Chart */}
        <div className="mt-3 w-full rounded-xl border border-white/10 bg-white/[0.04] p-3">
          <div className="mb-2 flex items-center justify-between">
            <span
              className="text-xs font-bold uppercase tracking-wider text-zinc-200"
              style={{ fontFamily: FONTS.display }}
            >
              {el.label} Matchups
            </span>
            <span className="text-[11px] text-zinc-400">
              {CLASS_LABEL[def.cls]} · {TYPE_INFO[def.type].label}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-emerald-500/10 p-2 ring-1 ring-emerald-500/25">
              <div className="text-[11px] font-bold text-emerald-300">
                Strong vs (×{RULES.strong})
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {beats.map((b) => (
                  <span
                    key={b}
                    className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-semibold text-white"
                  >
                    <SafeIcon
                      src={ELEMENT_ICON_ASSETS[b]}
                      alt={ELEMENT_STYLE[b].label}
                      fallback={ELEMENT_STYLE[b].glyph}
                      className="h-3.5 w-3.5"
                    />
                    {ELEMENT_STYLE[b].label}
                  </span>
                ))}
              </div>
            </div>

            <div className="rounded-lg bg-red-500/10 p-2 ring-1 ring-red-500/25">
              <div className="text-[11px] font-bold text-red-300">
                Weak to (×{RULES.resisted})
              </div>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {weakTo.map((w) => (
                  <span
                    key={w}
                    className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[11px] font-semibold text-white"
                  >
                    <SafeIcon
                      src={ELEMENT_ICON_ASSETS[w]}
                      alt={ELEMENT_STYLE[w].label}
                      fallback={ELEMENT_STYLE[w].glyph}
                      className="h-3.5 w-3.5"
                    />
                    {ELEMENT_STYLE[w].label}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {isLD && (
            <p className="mt-2 text-[11px] text-zinc-400">
              Light &amp; Dark deal ×{RULES.strong} to each other and stay ×1 neutral against all 7 nature elements.
            </p>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-3.5 w-full rounded-xl border border-white/15 bg-white/10 py-2.5 text-xs font-bold uppercase tracking-wider text-white active:bg-white/20"
        >
          Close
        </button>
      </motion.div>
    </motion.div>
  );
}
