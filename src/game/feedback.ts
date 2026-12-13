// Sound and haptic feedback hooks.
// All SFX/vibration moments funnel through here so real audio assets can drop in seamlessly
// while honoring the user's device settings (sound on/off, vibration on/off).
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';
import { getLiveSettings } from './settings';

export type SoundName =
  | 'deal'
  | 'attack'
  | 'hit'
  | 'strong-hit'
  | 'ko'
  | 'guard'
  | 'win'
  | 'lose'
  | 'tap'
  | 'buff'
  | 'endure';

export type VibratePattern =
  | 'tap'
  | 'attack'
  | 'hit'
  | 'strong-hit'
  | 'ko'
  | 'guard'
  | 'win'
  | 'lose'
  | number
  | number[];

let audioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new Ctor();
    } catch {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function synthTone(
  ctx: AudioContext,
  freqStart: number,
  freqEnd: number,
  duration: number,
  gainPeak: number,
  type: OscillatorType = 'triangle',
  delay = 0,
) {
  const now = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqStart, now);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, freqEnd), now + duration);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.02);
}

/**
 * Sound hook called at key battle moments.
 * Uses subtle procedural Web Audio cues until final studio SFX files are wired in.
 */
export function playSound(name: SoundName): void {
  if (!getLiveSettings().sound) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (name) {
      case 'tap':
        synthTone(ctx, 520, 420, 0.05, 0.035, 'sine');
        break;
      case 'deal':
        synthTone(ctx, 280, 560, 0.09, 0.04, 'triangle');
        break;
      case 'attack':
        synthTone(ctx, 220, 540, 0.14, 0.07, 'sawtooth');
        break;
      case 'hit':
        synthTone(ctx, 180, 62, 0.14, 0.11, 'triangle');
        break;
      case 'strong-hit':
        synthTone(ctx, 240, 48, 0.22, 0.15, 'sawtooth');
        synthTone(ctx, 640, 320, 0.18, 0.07, 'triangle', 0.03);
        break;
      case 'ko':
        synthTone(ctx, 150, 38, 0.32, 0.16, 'sawtooth');
        synthTone(ctx, 90, 32, 0.36, 0.12, 'sine', 0.06);
        break;
      case 'guard':
        synthTone(ctx, 390, 585, 0.18, 0.07, 'sine');
        synthTone(ctx, 585, 780, 0.2, 0.05, 'triangle', 0.07);
        break;
      case 'buff':
      case 'endure':
        synthTone(ctx, 440, 660, 0.16, 0.06, 'sine');
        synthTone(ctx, 660, 880, 0.18, 0.05, 'triangle', 0.08);
        break;
      case 'win':
        synthTone(ctx, 392, 392, 0.16, 0.08, 'triangle', 0);
        synthTone(ctx, 494, 494, 0.16, 0.08, 'triangle', 0.11);
        synthTone(ctx, 587, 784, 0.36, 0.09, 'triangle', 0.22);
        break;
      case 'lose':
        synthTone(ctx, 330, 260, 0.24, 0.07, 'sine', 0);
        synthTone(ctx, 247, 175, 0.4, 0.07, 'sine', 0.18);
        break;
    }
  } catch {
    // Audio playback is strictly best-effort.
  }
}

const WEB_PATTERNS: Record<string, number | number[]> = {
  tap: 8,
  attack: 18,
  hit: 28,
  'strong-hit': [24, 30, 48],
  ko: [40, 35, 65],
  guard: [14, 24, 18],
  win: [20, 40, 25, 40, 45],
  lose: [45, 50, 35],
};

/**
 * Haptic feedback hook — uses Capacitor Haptics on Android native builds
 * and falls back to navigator.vibrate on mobile browsers.
 */
export function vibrate(pattern: VibratePattern): void {
  if (!getLiveSettings().vibration) return;
  if (typeof window === 'undefined') return;

  // Try Capacitor Haptics on native platforms first.
  const isNative =
    typeof (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor
      ?.isNativePlatform === 'function' &&
    (window as unknown as { Capacitor: { isNativePlatform: () => boolean } }).Capacitor.isNativePlatform();

  if (isNative && typeof pattern === 'string') {
    try {
      if (pattern === 'tap') {
        void Haptics.impact({ style: ImpactStyle.Light });
        return;
      }
      if (pattern === 'attack' || pattern === 'hit' || pattern === 'guard') {
        void Haptics.impact({ style: ImpactStyle.Medium });
        return;
      }
      if (pattern === 'strong-hit' || pattern === 'ko') {
        void Haptics.impact({ style: ImpactStyle.Heavy });
        return;
      }
      if (pattern === 'win') {
        void Haptics.notification({ type: NotificationType.Success });
        return;
      }
      if (pattern === 'lose') {
        void Haptics.notification({ type: NotificationType.Warning });
        return;
      }
    } catch {
      // Fall through to web vibrate API.
    }
  }

  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      const seq = typeof pattern === 'string' ? (WEB_PATTERNS[pattern] ?? 12) : pattern;
      navigator.vibrate(seq);
    }
  } catch {
    // Ignore unsupported environments.
  }
}
