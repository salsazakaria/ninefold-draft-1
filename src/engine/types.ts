// Core types for the Ninefold rules engine.
// Pure data, no UI: the same engine runs the phone game now and multiplayer servers later.

export const ELEMENTS = [
  'fire', 'water', 'grass', 'earth', 'lightning', 'ice', 'wind', 'light', 'dark',
] as const;
export type Element = (typeof ELEMENTS)[number];

export const CLASSES = ['human', 'mythic', 'beast', 'construct'] as const;
export type CardClass = (typeof CLASSES)[number];

export const CARD_TYPES = ['berserker', 'vanguard', 'guardian', 'colossus', 'support'] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** A card as designed (one origin or incarnation). */
export interface CardDef {
  id: string;          // unique card id, e.g. "dragon-knight-ekrim"
  lineage: string;     // family id, e.g. "dragon-knight" (one per deck)
  name: string;
  cls: CardClass;
  element: Element;
  type: CardType;
  atk: number;
  hp: number;          // max HP; atk + hp = 14
}

/** A card inside a match, with its current HP. */
export interface CardInstance {
  uid: string;         // unique within the match
  def: CardDef;
  hp: number;
  revealed: boolean;   // true once played or guarded: the opponent can see it and its HP
  atkBonus: number;    // permanent ATK from Support's Buff
  buffUsed: boolean; // Support only: Buff happens once per match
}

export interface PlayerState {
  deck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  lost: number;        // how many of this player's cards were knocked out
  guardsUsed: number;
}

export type PlayerIndex = 0 | 1;

export type Action =
  | { kind: 'play'; uid: string; buffTarget?: string }
  | { kind: 'guard'; uid: string; buffTarget?: string };

export interface RoundEvent {
  round: number;
  actions: [Action, Action];
  cards: [CardDef, CardDef];
  damage: [number, number];      // damage dealt BY player 0 / player 1
  multipliers: [number, number];
  healed: [number, number];
  knockedOut: [boolean, boolean];
  firstStriker: PlayerIndex | null; // null = both hit at the same time
  /** Why firstStriker went first. */
  strikeReason?: 'edge' | 'firstBlood' | 'initiative' | 'simultaneous';
  /** Attack & Block mode: who attacked this turn. */
  attacker?: PlayerIndex;
}

export type Winner = PlayerIndex | 'draw' | null;

export type GameMode = 'classic' | 'attackBlock';

export interface MatchState {
  mode: GameMode;
  /** Attack & Block: whose turn it is to attack. */
  attacker: PlayerIndex;
  /** Attack & Block: cards that attacked last turn and can't block this turn. */
  tired: string[];
  players: [PlayerState, PlayerState];
  round: number;       // rounds completed
  winner: Winner;
  log: RoundEvent[];
  seed: number;
}
