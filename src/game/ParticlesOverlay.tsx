// Single shared PixiJS particle overlay for elemental hit bursts, heals, buffs, and KOs.
// Scales intensity by matchup multiplier (x1.5 big & bright, x1 normal, x0.5 small fizzle).
// Completely disabled when reducedMotion is enabled.
import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';
import { Application, Assets, Graphics, Sprite, type Texture } from 'pixi.js';
import type { Element } from '../engine';
import { ELEMENT_FX_SPRITES, FX_ASSETS, type FxSpriteName } from './assets';
import { useSettings } from './settings';
import { ELEMENT_TOKENS } from './tokens';

export interface ParticleBurstOpts {
  element: Element;
  mult: number;
  /** Normalized position inside the battle container (0..1). */
  nx: number;
  ny: number;
  kind?: 'hit' | 'heal' | 'buff' | 'ko';
}

export interface ParticlesHandle {
  burst: (opts: ParticleBurstOpts) => void;
}

interface LiveParticle {
  sprite: Sprite;
  vx: number;
  vy: number;
  gravity: number;
  drag: number;
  vr: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  baseAlpha: number;
}

interface LiveRing {
  gfx: Graphics;
  life: number;
  maxLife: number;
  maxRadius: number;
  color: number;
}

function hexToNumber(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16);
}

export const ParticlesOverlay = forwardRef<ParticlesHandle, { className?: string }>(
  function ParticlesOverlay({ className = '' }, ref) {
    const { settings } = useSettings();
    const hostRef = useRef<HTMLDivElement | null>(null);
    const appRef = useRef<Application | null>(null);
    const texturesRef = useRef<Partial<Record<FxSpriteName, Texture>>>({});
    const particlesRef = useRef<LiveParticle[]>([]);
    const ringsRef = useRef<LiveRing[]>([]);
    const reducedRef = useRef(settings.reducedMotion);
    reducedRef.current = settings.reducedMotion;

    useEffect(() => {
      if (settings.reducedMotion) return;
      const host = hostRef.current;
      if (!host) return;

      let destroyed = false;
      const app = new Application();

      (async () => {
        try {
          await app.init({
            resizeTo: host,
            backgroundAlpha: 0,
            antialias: false,
            powerPreference: 'high-performance',
            resolution: Math.min(window.devicePixelRatio || 1, 2),
            autoDensity: true,
          });
        } catch {
          // Graceful fallback if WebGL is unavailable in headless/low-end environments.
          return;
        }
        if (destroyed) {
          app.destroy(true);
          return;
        }

        appRef.current = app;
        app.canvas.style.width = '100%';
        app.canvas.style.height = '100%';
        app.canvas.style.pointerEvents = 'none';
        host.innerHTML = '';
        host.appendChild(app.canvas);

        // Preload FX sprite textures in parallel.
        const entries = Object.entries(FX_ASSETS) as [FxSpriteName, string][];
        await Promise.all(
          entries.map(async ([name, url]) => {
            try {
              const tex = await Assets.load<Texture>(url);
              if (!destroyed) texturesRef.current[name] = tex;
            } catch {
              // Ignore individual missing sprites.
            }
          }),
        );

        app.ticker.add((ticker) => {
          const dt = Math.min(ticker.deltaMS / 1000, 0.05);
          const list = particlesRef.current;
          for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.life += dt;
            if (p.life >= p.maxLife) {
              app.stage.removeChild(p.sprite);
              p.sprite.destroy();
              list.splice(i, 1);
              continue;
            }
            const t = p.life / p.maxLife;
            p.vx *= Math.pow(p.drag, dt * 60);
            p.vy = p.vy * Math.pow(p.drag, dt * 60) + p.gravity * dt;
            p.sprite.x += p.vx * dt;
            p.sprite.y += p.vy * dt;
            p.sprite.rotation += p.vr * dt;
            const sc = p.startScale + (p.endScale - p.startScale) * t;
            p.sprite.scale.set(Math.max(0.01, sc));
            p.sprite.alpha = p.baseAlpha * (1 - t * t);
          }

          const rings = ringsRef.current;
          for (let i = rings.length - 1; i >= 0; i--) {
            const r = rings[i];
            r.life += dt;
            if (r.life >= r.maxLife) {
              app.stage.removeChild(r.gfx);
              r.gfx.destroy();
              rings.splice(i, 1);
              continue;
            }
            const t = r.life / r.maxLife;
            const radius = 14 + r.maxRadius * (1 - Math.pow(1 - t, 3));
            r.gfx.clear();
            r.gfx.circle(0, 0, radius);
            r.gfx.stroke({ color: r.color, width: Math.max(1, 5 * (1 - t)), alpha: 0.75 * (1 - t) });
          }
        });
      })();

      return () => {
        destroyed = true;
        particlesRef.current = [];
        ringsRef.current = [];
        if (appRef.current) {
          appRef.current.destroy(true, { children: true });
          appRef.current = null;
        }
        host.innerHTML = '';
      };
    }, [settings.reducedMotion]);

    useImperativeHandle(ref, () => ({
      burst({ element, mult, nx, ny, kind = 'hit' }) {
        if (reducedRef.current) return;
        const app = appRef.current;
        if (!app) return;

        const w = app.screen.width;
        const h = app.screen.height;
        const cx = nx * w;
        const cy = ny * h;
        const tok = ELEMENT_TOKENS[element];
        const [primaryFx, secondaryFx] = ELEMENT_FX_SPRITES[element];

        const isStrong = kind === 'ko' || mult >= 1.45;
        const isWeak = kind === 'hit' && mult <= 0.6;

        const count =
          kind === 'ko'
            ? 42
            : kind === 'heal' || kind === 'buff'
              ? 18
              : isStrong
                ? 36
                : isWeak
                  ? 9
                  : 20;

        const speedBase =
          kind === 'heal' || kind === 'buff'
            ? 85
            : isStrong
              ? 280
              : isWeak
                ? 75
                : 175;

        const tintPrimary =
          kind === 'heal'
            ? 0x34d399
            : kind === 'buff'
              ? 0xfbbf24
              : hexToNumber(tok.bright);
        const tintSecondary =
          kind === 'heal'
            ? 0xa7f3d0
            : kind === 'buff'
              ? 0xfef08a
              : hexToNumber(tok.primary);

        // Shockwave ring on strong hits, KOs, and heals.
        if (isStrong || kind === 'heal') {
          const gfx = new Graphics();
          gfx.position.set(cx, cy);
          app.stage.addChild(gfx);
          ringsRef.current.push({
            gfx,
            life: 0,
            maxLife: kind === 'ko' ? 0.55 : 0.42,
            maxRadius: kind === 'ko' ? 115 : isStrong ? 92 : 68,
            color: tintPrimary,
          });
        }

        const texA =
          kind === 'heal' || kind === 'buff'
            ? texturesRef.current.glow ?? texturesRef.current.spark
            : texturesRef.current[primaryFx] ?? texturesRef.current.spark;
        const texB =
          kind === 'heal' || kind === 'buff'
            ? texturesRef.current.spark
            : texturesRef.current[secondaryFx] ?? texA;

        if (!texA) return;

        for (let i = 0; i < count; i++) {
          const useSecondary = i % 3 === 0 && texB;
          const sprite = new Sprite(useSecondary ? texB : texA);
          sprite.anchor.set(0.5);
          sprite.x = cx + (Math.random() - 0.5) * 18;
          sprite.y = cy + (Math.random() - 0.5) * 18;

          const angle =
            kind === 'heal' || kind === 'buff'
              ? -Math.PI / 2 + (Math.random() - 0.5) * 1.1
              : Math.random() * Math.PI * 2;
          const speed = speedBase * (0.4 + Math.random() * 0.9);
          const vx = Math.cos(angle) * speed;
          const vy = Math.sin(angle) * speed;

          // Element-tailored physics
          const gravity =
            kind === 'heal' || kind === 'buff'
              ? -80
              : element === 'fire' || element === 'light' || element === 'dark'
                ? -65
                : element === 'earth' || element === 'water'
                  ? 260
                  : element === 'wind' || element === 'grass'
                    ? 40
                    : 110;

          const scaleMul = isStrong ? 0.24 : isWeak ? 0.1 : 0.16;
          const startScale = scaleMul * (0.65 + Math.random() * 0.85);

          sprite.tint = useSecondary ? tintSecondary : tintPrimary;
          sprite.rotation = Math.random() * Math.PI * 2;
          if (isStrong || element === 'fire' || element === 'lightning' || element === 'light' || kind === 'heal') {
            sprite.blendMode = 'add';
          }

          app.stage.addChild(sprite);
          particlesRef.current.push({
            sprite,
            vx,
            vy,
            gravity,
            drag: element === 'wind' ? 0.95 : 0.93,
            vr: (Math.random() - 0.5) * 7,
            life: 0,
            maxLife: (isStrong ? 0.65 : isWeak ? 0.35 : 0.5) * (0.75 + Math.random() * 0.5),
            startScale,
            endScale: element === 'dark' || element === 'wind' ? startScale * 1.7 : startScale * 0.15,
            baseAlpha: isWeak ? 0.55 : 0.95,
          });
        }
      },
    }));

    if (settings.reducedMotion) return null;

    return (
      <div
        ref={hostRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 z-20 overflow-hidden ${className}`}
      />
    );
  },
);
