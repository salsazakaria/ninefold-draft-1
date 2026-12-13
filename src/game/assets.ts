// Complete asset manifest for public/assets/, preloader, and missing-file fallback tracking.
import type { CardClass, CardDef, CardType, Element } from '../engine';

const BASE = `${import.meta.env.BASE_URL}assets/`;
const asset = (file: string) => `${BASE}${file}`;

export type FxSpriteName =
  | 'spark'
  | 'ember'
  | 'droplet'
  | 'leaf'
  | 'pebble'
  | 'bolt'
  | 'shard'
  | 'gust'
  | 'glow'
  | 'smoke';

export const HERO_ART_BY_KEY: Record<string, string> = {
  'fire:berserker': asset('hero-01-dragon-knight-fire.webp'),
  'water:guardian': asset('hero-02-tidewarden-water.webp'),
  'grass:colossus': asset('hero-03-thornback-grass.webp'),
  'earth:colossus': asset('hero-04-quarry-golem-earth.webp'),
  'lightning:vanguard': asset('hero-05-stormcaller-lightning.webp'),
  'ice:berserker': asset('hero-06-frost-lynx-ice.webp'),
  'wind:support': asset('hero-07-gale-dancer-wind.webp'),
  'light:guardian': asset('hero-08-dawn-sentinel-light.webp'),
  'dark:support': asset('hero-09-night-herald-dark.webp'),
  'water:vanguard': asset('hero-10-mire-witch-water.webp'),
};

export const FRAME_ASSETS: Record<Element, string> = {
  fire: asset('frame-fire.png'),
  water: asset('frame-water.png'),
  grass: asset('frame-grass.png'),
  earth: asset('frame-earth.png'),
  lightning: asset('frame-lightning.png'),
  ice: asset('frame-ice.png'),
  wind: asset('frame-wind.png'),
  light: asset('frame-light.png'),
  dark: asset('frame-dark.png'),
};

export const ELEMENT_ICON_ASSETS: Record<Element, string> = {
  fire: asset('icon-el-fire.png'),
  water: asset('icon-el-water.png'),
  grass: asset('icon-el-grass.png'),
  earth: asset('icon-el-earth.png'),
  lightning: asset('icon-el-lightning.png'),
  ice: asset('icon-el-ice.png'),
  wind: asset('icon-el-wind.png'),
  light: asset('icon-el-light.png'),
  dark: asset('icon-el-dark.png'),
};

export const TYPE_ICON_ASSETS: Record<CardType, string> = {
  berserker: asset('icon-type-berserker.png'),
  vanguard: asset('icon-type-vanguard.png'),
  support: asset('icon-type-support.png'),
  guardian: asset('icon-type-guardian.png'),
  colossus: asset('icon-type-colossus.png'),
};

export const CLASS_ICON_ASSETS: Record<CardClass, string> = {
  human: asset('icon-class-human.png'),
  mythic: asset('icon-class-mythic.png'),
  beast: asset('icon-class-beast.png'),
  construct: asset('icon-class-construct.png'),
};

export const FX_ASSETS: Record<FxSpriteName, string> = {
  spark: asset('fx-spark.png'),
  ember: asset('fx-ember.png'),
  droplet: asset('fx-droplet.png'),
  leaf: asset('fx-leaf.png'),
  pebble: asset('fx-pebble.png'),
  bolt: asset('fx-bolt.png'),
  shard: asset('fx-shard.png'),
  gust: asset('fx-gust.png'),
  glow: asset('fx-glow.png'),
  smoke: asset('fx-smoke.png'),
};

export const CORE_ASSETS = {
  tableBg: asset('table-bg.webp'),
  cardBack: asset('card-back.png'),
} as const;

export const ELEMENT_FX_SPRITES: Record<Element, [FxSpriteName, FxSpriteName]> = {
  fire: ['ember', 'spark'],
  water: ['droplet', 'spark'],
  grass: ['leaf', 'glow'],
  earth: ['pebble', 'smoke'],
  lightning: ['bolt', 'spark'],
  ice: ['shard', 'spark'],
  wind: ['gust', 'leaf'],
  light: ['glow', 'spark'],
  dark: ['smoke', 'spark'],
};

/** Full manifest list of every file in public/assets/. */
export const ASSET_MANIFEST: readonly string[] = [
  CORE_ASSETS.tableBg,
  CORE_ASSETS.cardBack,
  ...Object.values(HERO_ART_BY_KEY),
  ...Object.values(FRAME_ASSETS),
  ...Object.values(ELEMENT_ICON_ASSETS),
  ...Object.values(TYPE_ICON_ASSETS),
  ...Object.values(CLASS_ICON_ASSETS),
  ...Object.values(FX_ASSETS),
];

/** Returns hero art URL for a card if it has one, otherwise undefined (placeholder silhouette). */
export function cardArtUrl(def: Pick<CardDef, 'element' | 'type'>): string | undefined {
  return HERO_ART_BY_KEY[`${def.element}:${def.type}`];
}

// Track which URLs loaded or failed so UI components fall back gracefully without broken image icons.
const loadedSet = new Set<string>();
const failedSet = new Set<string>();

export function isAssetFailed(url: string | undefined): boolean {
  return !url || failedSet.has(url);
}

export function markAssetFailed(url: string): void {
  failedSet.add(url);
}

export function markAssetLoaded(url: string): void {
  loadedSet.add(url);
}

function loadOneImage(url: string, timeoutMs = 4500): Promise<boolean> {
  if (loadedSet.has(url)) return Promise.resolve(true);
  if (failedSet.has(url)) return Promise.resolve(false);
  return new Promise((resolve) => {
    const img = new Image();
    let settled = false;
    const finish = (ok: boolean) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      if (ok) loadedSet.add(url);
      else failedSet.add(url);
      resolve(ok);
    };
    const timer = window.setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.decoding = 'async';
    img.src = url;
  });
}

export interface PreloadProgress {
  loaded: number;
  total: number;
  ratio: number;
  failed: number;
}

/**
 * Preloads the essential assets needed for the first match (table, card back, frames,
 * element/type/class icons, FX sprites, and all 10 hero cards). Graceful on missing files.
 */
export async function preloadEssentialAssets(
  onProgress?: (p: PreloadProgress) => void,
  priorityUrls: string[] = [],
): Promise<PreloadProgress> {
  const ordered = Array.from(new Set([...priorityUrls, ...ASSET_MANIFEST]));
  const total = ordered.length;
  let loaded = 0;
  let failed = 0;

  const notify = () =>
    onProgress?.({ loaded, total, ratio: total ? loaded / total : 1, failed });

  notify();

  // Concurrency cap of 6 keeps budget Android main threads responsive during preload.
  const queue = [...ordered];
  const worker = async () => {
    while (queue.length > 0) {
      const url = queue.shift()!;
      const ok = await loadOneImage(url);
      loaded++;
      if (!ok) failed++;
      notify();
    }
  };

  await Promise.all(Array.from({ length: Math.min(6, queue.length) }, worker));
  return { loaded, total, ratio: 1, failed };
}
