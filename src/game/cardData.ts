// Hero card metadata (10 named heroes with art, classes, quotes, rare holo status)
// plus atmospheric fallback quotes for the remaining 35 origin cards.
import type { CardClass, CardDef, CardType, Element } from '../engine';
import { cardArtUrl } from './assets';

export interface HeroSpec {
  element: Element;
  type: CardType;
  name: string;
  cls: CardClass;
  quote: string;
  rare: boolean;
}

export const HERO_SPECS: readonly HeroSpec[] = [
  {
    element: 'fire',
    type: 'berserker',
    name: 'Dragon Knight Ekrim',
    cls: 'human',
    quote: 'Call me monster all you like—the cinder still answers my blade.',
    rare: true,
  },
  {
    element: 'water',
    type: 'guardian',
    name: 'Tidewarden',
    cls: 'mythic',
    quote: 'Break against the reef. The deep does not yield.',
    rare: true,
  },
  {
    element: 'grass',
    type: 'colossus',
    name: 'Thornback',
    cls: 'beast',
    quote: 'Roots remember every axe; thorns answer in their own time.',
    rare: true,
  },
  {
    element: 'earth',
    type: 'colossus',
    name: 'Quarry Golem',
    cls: 'construct',
    quote: 'They carved a wall to keep us out. The wall chose to walk.',
    rare: true,
  },
  {
    element: 'lightning',
    type: 'vanguard',
    name: 'Stormcaller',
    cls: 'human',
    quote: 'Every scar on this arm is a bolt I refused to drop.',
    rare: true,
  },
  {
    element: 'ice',
    type: 'berserker',
    name: 'Frost Lynx',
    cls: 'beast',
    quote: 'Before your breath clouds the air, the hunt is already over.',
    rare: true,
  },
  {
    element: 'wind',
    type: 'support',
    name: 'Gale Dancer',
    cls: 'mythic',
    quote: 'Carry the wind for another, and no cage can hold either of you.',
    rare: true,
  },
  {
    element: 'light',
    type: 'guardian',
    name: 'Dawn Sentinel',
    cls: 'construct',
    quote: 'Built to watch in silence; sworn to stand when dawn is hunted.',
    rare: true,
  },
  {
    element: 'dark',
    type: 'support',
    name: 'Night Herald',
    cls: 'human',
    quote: 'Do not fear the lantern’s shadow—only the ones who blew it out.',
    rare: true,
  },
  {
    element: 'water',
    type: 'vanguard',
    name: 'Mire Witch',
    cls: 'mythic',
    quote: 'The marsh takes what the city casts aside, and teaches it to bite.',
    rare: true,
  },
];

const HERO_MAP = new Map<string, HeroSpec>(
  HERO_SPECS.map((h) => [`${h.element}:${h.type}`, h]),
);

const FALLBACK_QUOTES: Record<CardType, Record<Element, string>> = {
  berserker: {
    fire: 'Strike before the ash settles.',
    water: 'A riptide asks no permission.',
    grass: 'Wild briars strike the first hand.',
    earth: 'Avalanche never waits its turn.',
    lightning: 'Flash first; thunder speaks last.',
    ice: 'Cold cuts faster than iron.',
    wind: 'A razor squall outruns the shield.',
    light: 'Blinding fury leaves no shadow.',
    dark: 'What strikes from dread strikes first.',
  },
  vanguard: {
    fire: 'Tempered in flame, unbroken in clash.',
    water: 'Every wave returns stronger than before.',
    grass: 'Cut the stem and two more rise.',
    earth: 'Cracked stone still holds the ridge.',
    lightning: 'Charge the storm and ride it out.',
    ice: 'Frost knits the fracture shut.',
    wind: 'Bend like reeds, endure the gale.',
    light: 'Morning always mends the bruised.',
    dark: 'Survive the night; inherit its strength.',
  },
  support: {
    fire: 'Lend a spark and watch a blaze.',
    water: 'A steady current lifts every vessel.',
    grass: 'Shared sap feeds the whole grove.',
    earth: 'Stand on bedrock and strike harder.',
    lightning: 'Channel the surge into an ally’s hand.',
    ice: 'Harden their edge with winter steel.',
    wind: 'Tailwind turns a step into flight.',
    light: 'One beacon steadies the entire line.',
    dark: 'Whispered power still tips the scale.',
  },
  guardian: {
    fire: 'Touch the coals and share the burn.',
    water: 'Strike the tide and meet the undertow.',
    grass: 'Even felled timber leaves its thorns.',
    earth: 'Break the cliff and catch the rubble.',
    lightning: 'Every blow grounds a stinging shock.',
    ice: 'Shattered frost bites the hand that broke it.',
    wind: 'Cut the gust and face the backlash.',
    light: 'Even fading light leaves a searing mark.',
    dark: 'Strike the shade and take its chill.',
  },
  colossus: {
    fire: 'Slag-iron hides shrug off mere sparks.',
    water: 'Deep pressure dulls the sharpest spear.',
    grass: 'Heartwood centuries thick does not flinch.',
    earth: 'Hammer the mountain; wear out the hammer.',
    lightning: 'Grounded iron drinks the thunder.',
    ice: 'Glacier walls move only when they choose.',
    wind: 'Calm at the eye while tempests howl.',
    light: 'Gilded plate turns malice aside.',
    dark: 'Heavy dusk swallows half the blow.',
  },
};

export interface CardPresentation {
  displayName: string;
  quote: string;
  artUrl?: string;
  isHero: boolean;
  isRare: boolean;
}

export function getCardPresentation(def: CardDef): CardPresentation {
  const hero = HERO_MAP.get(`${def.element}:${def.type}`);
  if (hero) {
    return {
      displayName: hero.name,
      quote: hero.quote,
      artUrl: cardArtUrl(def),
      isHero: true,
      isRare: hero.rare,
    };
  }
  return {
    displayName: def.name,
    quote: FALLBACK_QUOTES[def.type][def.element],
    artUrl: undefined,
    isHero: false,
    isRare: false,
  };
}
