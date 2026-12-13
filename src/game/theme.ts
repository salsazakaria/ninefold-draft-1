import { BEATS, RULES, type CardClass, type CardDef, type CardType, type Element } from '../engine';

export const ELEMENT_STYLE: Record<Element, { color: string; glyph: string; label: string }> = {
  fire: { color: '#EA580C', glyph: '🔥', label: 'Fire' },
  water: { color: '#2563EB', glyph: '💧', label: 'Water' },
  grass: { color: '#16A34A', glyph: '🌿', label: 'Grass' },
  earth: { color: '#A16207', glyph: '⛰️', label: 'Earth' },
  lightning: { color: '#CA8A04', glyph: '⚡', label: 'Lightning' },
  ice: { color: '#0891B2', glyph: '❄️', label: 'Ice' },
  wind: { color: '#64748B', glyph: '🌪️', label: 'Wind' },
  light: { color: '#D4A017', glyph: '☀️', label: 'Light' },
  dark: { color: '#6D28D9', glyph: '🌑', label: 'Dark' },
};

export const CLASS_LABEL: Record<CardClass, string> = {
  human: 'Human', mythic: 'Mythic', beast: 'Beast', construct: 'Construct',
};

export const TYPE_INFO: Record<CardType, { letter: string; label: string; ability: string }> = {
  berserker: { letter: 'B', label: 'Berserker', ability: 'First Blood' },
  vanguard: { letter: 'V', label: 'Vanguard', ability: 'Endure' },
  support: { letter: 'S', label: 'Support', ability: 'Buff' },
  guardian: { letter: 'G', label: 'Guardian', ability: 'Retaliate' },
  colossus: { letter: 'C', label: 'Colossus', ability: 'Armor' },
};

/** Ability text, using the live rule numbers. */
export function abilityText(type: CardType, mode: 'classic' | 'attackBlock' = 'classic'): string {
  if (mode === 'attackBlock' && type === 'berserker') return 'When attacking, strikes first, even against an element edge.';
  if (mode === 'attackBlock' && type === 'guardian') return `Always hits back, even when struck first. If knocked out, it still hits back for ${RULES.abRetaliateDamage === 0.5 ? 'half' : `×${RULES.abRetaliateDamage}`} damage.`;
  switch (type) {
    case 'berserker': return 'Strikes first when neither card has the element edge.';
    case 'vanguard': return `Heals +${RULES.endureHeal} whenever it survives a clash${RULES.endureCapped ? ' (up to max HP)' : ', even above max HP'}.`;
    case 'support': return `When played or guarding, gives +${RULES.buffBonus} ATK for the rest of the match to one of your face-up cards (not itself). Once per Support.`;
    case 'guardian': return 'Always hits back, even when struck first or knocked out.';
    case 'colossus': return `Takes ${RULES.shieldBlock} less damage from every hit.`;
  }
}

export const cardTitle = (d: CardDef) => {
  const placeholder = `${ELEMENT_STYLE[d.element].label} ${CLASS_LABEL[d.cls]} ${TYPE_INFO[d.type].label}`;
  return d.name !== placeholder ? d.name : `${CLASS_LABEL[d.cls]} ${TYPE_INFO[d.type].label}`;
};

export const weakToList = (e: Element): Element[] =>
  (Object.keys(BEATS) as Element[]).filter((x) => BEATS[x].includes(e));

export const weakToText = (e: Element) => weakToList(e).map((x) => ELEMENT_STYLE[x].label).join(' & ');

export const beatsText = (e: Element) => BEATS[e].map((x) => ELEMENT_STYLE[x].label).join(' & ');

const NAMES = [
  'kaito_77', 'rinjani.exe', 'mochiwarrior', 'dewi_plays', 'zeroember', 'NightFern', 'bayu.gg',
  'tofu_titan', 'lunarkoi', 'ashpaw', 'sekar_ok', 'VoltMango', 'frostbyte9', 'arjuna_x', 'pixelboar',
];
export const randomName = () => NAMES[Math.floor(Math.random() * NAMES.length)];

export const EMOTES = ['Hello!', 'Well played', 'Oops', 'Wow!'] as const;
