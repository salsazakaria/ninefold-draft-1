// Settings modal: sound, vibration, clash speed (normal / fast / step-by-step), reduced motion.
import { motion } from 'motion/react';
import { playSound, vibrate } from './feedback';
import { useSettings, type ClashSpeed } from './settings';
import { FONTS } from './tokens';

function ToggleRow({
  label,
  hint,
  checked,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
      <div className="min-w-0">
        <div className="text-sm font-semibold text-white">{label}</div>
        <div className="text-[11px] text-zinc-400">{hint}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-amber-400' : 'bg-zinc-700'
        }`}
      >
        <span
          className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-transform ${
            checked ? 'left-[22px]' : 'left-0.5'
          }`}
        />
      </button>
    </div>
  );
}

const SPEED_OPTIONS: { value: ClashSpeed; label: string; desc: string }[] = [
  { value: 'normal', label: 'Normal', desc: '1.7s / step' },
  { value: 'fast', label: 'Fast', desc: '0.9s / step' },
  { value: 'step', label: 'Step-by-step', desc: 'Tap to advance' },
];

export function SettingsModal({ onClose }: { onClose: () => void }) {
  const { settings, updateSettings } = useSettings();

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: settings.reducedMotion ? 0.1 : 0.18 }}
      className="absolute inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <motion.div
        initial={settings.reducedMotion ? { opacity: 0 } : { y: 28, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={settings.reducedMotion ? { opacity: 0 } : { y: 20, opacity: 0 }}
        transition={{ duration: settings.reducedMotion ? 0.1 : 0.22 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[410px] rounded-t-2xl border border-amber-400/20 bg-[#0e0e16] p-5 shadow-2xl sm:rounded-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h2
            className="text-lg font-bold tracking-wide text-amber-200"
            style={{ fontFamily: FONTS.display }}
          >
            Settings
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-white/10 px-3 py-1 text-xs font-semibold text-zinc-200 active:bg-white/20"
          >
            Done
          </button>
        </div>

        <div className="space-y-2.5">
          <ToggleRow
            label="Sound"
            hint="Battle hits, card deal, and victory cues"
            checked={settings.sound}
            onChange={(sound) => {
              updateSettings({ sound });
              if (sound) playSound('tap');
            }}
          />

          <ToggleRow
            label="Vibration"
            hint="Haptic feedback on strikes and KOs"
            checked={settings.vibration}
            onChange={(vibration) => {
              updateSettings({ vibration });
              if (vibration) vibrate('tap');
            }}
          />

          <div className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-3">
            <div className="text-sm font-semibold text-white">Clash speed</div>
            <div className="text-[11px] text-zinc-400">How fast each step of the clash plays out</div>
            <div className="mt-2.5 grid grid-cols-3 gap-1.5">
              {SPEED_OPTIONS.map((opt) => {
                const active = settings.clashSpeed === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      updateSettings({ clashSpeed: opt.value });
                      playSound('tap');
                    }}
                    className={`rounded-lg px-2 py-2 text-center transition-colors ${
                      active
                        ? 'bg-amber-400 text-black font-extrabold shadow'
                        : 'bg-black/45 text-zinc-300 ring-1 ring-white/10 active:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold leading-tight">{opt.label}</div>
                    <div className={`mt-0.5 text-[10px] ${active ? 'text-black/75' : 'text-zinc-400'}`}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <ToggleRow
            label="Reduced motion"
            hint="No screen shake, no particles, short fades only"
            checked={settings.reducedMotion}
            onChange={(reducedMotion) => {
              updateSettings({ reducedMotion });
              playSound('tap');
            }}
          />
        </div>

        <p className="mt-4 text-center text-[11px] text-zinc-500">
          Preferences are saved automatically on this device.
        </p>
      </motion.div>
    </motion.div>
  );
}
