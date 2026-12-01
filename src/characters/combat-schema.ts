/** Shared, engine-agnostic combat contracts for Anime Clash. All timings use 60 Hz frames. */
export type Button = "square" | "triangle" | "circle" | "cross";
export type MoveKind = "normal" | "projectile" | "rush" | "launcher" | "zone" | "counter" | "mobility" | "throw" | "ultimate";
export type GuardProperty = "high" | "mid" | "low" | "unblockable" | "throw";
export type CounterProperty = "none" | "counterHit" | "parryable" | "armorBreak";
export interface FrameData { startup: number; active: number; recovery: number }
export interface MoveDefinition {
  id: string; name: string; kind: MoveKind; button: Button; input?: string;
  damage: number; range: number; frames: FrameData; resourceCost: number;
  guard: GuardProperty; counter: CounterProperty; animation: string; vfx: string;
  hitstun: number; blockstun: number; knockback: number; cooldown?: number;
}
export interface FighterStats {
  hp: number; power: number; speed: number; defense: number; range: number;
  mobility: number; combo: number; difficulty: number;
}
export interface ResourceDefinition {
  name: string; max: number; initial: number; regenPerSecond: number;
  onHit: number; onGuard: number; mechanic: string;
}
export interface DefenseDefinition {
  guard: string; guardReduction: number; dodge: string; parry: string;
  antiAir: string; throwEscape: string; weakness: string;
}
export interface TransformationDefinition {
  name: string; durationFrames: number; cost: number; activation: string;
  visualChange: string; statModifiers: Partial<FighterStats>; moveIds: string[];
}
export interface FighterDefinition {
  id: string; name: string; universe: string; archetype: string;
  martialStyle: string[]; preferredRange: string; difficultyLabel: string;
  weapons: { primary: string[]; secondary: string[]; handling: string; disarmable: boolean };
  stats: FighterStats; resource: ResourceDefinition; defense: DefenseDefinition;
  moves: MoveDefinition[]; beginnerCombos: string[]; intermediateCombos: string[];
  advancedCombos: string[]; signatureCombo: string;
  ultimate: { name: string; trigger: string; animation: string; vfx: string;
    damage: number; range: number; durationFrames: number; startup: number;
    active: number; recovery: number; cost: number; condition: string };
  transformation?: TransformationDefinition;
  visualIdentity: { silhouette: string; palette: string[]; idle: string;
    movement: string; hitReaction: string; recovery: string };
  strengths: string[]; weaknesses: string[];
}
