export type AnimationState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'fall'
  | 'landing'
  | 'crouch'
  | 'guard'
  | 'light'
  | 'heavy'
  | 'combo'
  | 'special'
  | 'ultimate'
  | 'transform'
  | 'hit'
  | 'knockback'
  | 'knockdown'
  | 'getup'
  | 'victory'
  | 'defeat';

export type GameMode = 'quick' | 'tournament' | 'story' | 'training' | 'survival';

export type AIDifficulty = 'easy' | 'normal' | 'hard';

export type ScreenId =
  | 'title'
  | 'menu'
  | 'character_select'
  | 'stage_select'
  | 'combat'
  | 'tournament'
  | 'story'
  | 'training'
  | 'settings'
  | 'credits';

export type CoreFighterId =
  | 'kaito'
  | 'ryuzen'
  | 'akuma'
  | 'hikari'
  | 'kaze'
  | 'yuki'
  | 'tekko'
  | 'shiori';

/**
 * Open string identifier allowing the engine and registry to scale seamlessly to 44+ fighters.
 */
export type FighterId = string;

export type StageId =
  | 'ninja_temple'
  | 'futuristic_city'
  | 'burning_volcano'
  | 'mystic_forest'
  | 'celestial_arena'
  | 'shadow_palace';

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';

export type UniverseGroupId =
  | 'all'
  | 'original'
  | 'naruto'
  | 'one_piece'
  | 'dragon_ball'
  | 'my_hero'
  | 'others';

export type WeaponType =
  | 'katana'
  | 'gauntlets'
  | 'claws'
  | 'halberd'
  | 'dual_blades'
  | 'fans'
  | 'hammer'
  | 'sickles'
  | 'kunai'
  | 'staff'
  | 'greatsword'
  | 'orb'
  | 'scythe'
  | 'energy_blade'
  | 'cannon';

export type HairStyle =
  | 'spiky'
  | 'swept'
  | 'wild'
  | 'ribbons'
  | 'ronin_hat'
  | 'bob'
  | 'visor'
  | 'twintails'
  | 'ponytail'
  | 'bald'
  | 'long'
  | 'flame'
  | 'dual_tone'
  | 'slicked';

export type AccessoryType =
  | 'headband'
  | 'pauldrons'
  | 'oni_mask'
  | 'wings'
  | 'scarf'
  | 'crystal'
  | 'armor'
  | 'bells'
  | 'straw_hat'
  | 'cloak'
  | 'cape'
  | 'blindfold'
  | 'aura_ring'
  | 'horns'
  | 'goggles'
  | 'tails';

export type WeaponCategory = 'blade' | 'fist' | 'heavy' | 'wind';

export type MoveKey = 'light' | 'heavy' | 'combo' | 'special' | 'ultimate' | 'throw' | 'airAttack' | 'runAttack' | 'groundAttack';

export type InputAction =
  | 'left'
  | 'right'
  | 'jump'
  | 'crouch'
  | 'light'
  | 'heavy'
  | 'special'
  | 'ultimate'
  | 'guard'
  | 'throw'
  | 'transform'
  | 'pause';

export interface FighterPalette {
  primary: string;
  secondary: string;
  accent: string;
  hair: string;
  hairTip: string;
  skin: string;
  skinShadow: string;
  eye: string;
  outfitDark: string;
  weaponGlow: string;
  hexPrimary: number;
  hexAccent: number;
}

export interface MoveFrameData {
  startup: number;   // frames at 60Hz before active
  active: number;    // active hitbox frames
  recovery: number;  // recovery frames after active
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstun: number;
  blockstun: number;
  rangeX: number;
  rangeY: number;
  offsetY: number;
  lungeX?: number;
  energyGain: number;
  ultGain: number;
  guardDamage?: number;
  chipRatio?: number;
  /** Exact local move frames (relative to move start) on which hits trigger for multi-hit moves */
  hitFrames?: number[];
  /** Formal cancel targets allowed on hit/active completion */
  cancelInto?: MoveKey[];
  isProjectile?: boolean;
  projectileCount?: number;
  projectileSpread?: number;
  projectileSpeed?: number;
  projectileRadius?: number;
  invulnStartup?: boolean;
  isTeleport?: boolean;
  isBeam?: boolean;
  isArea?: boolean;
  isLauncher?: boolean;
  isThrow?: boolean;
  isAirAttack?: boolean;
  hasArmor?: boolean;
  sfxOverride?: string;
}

export interface TransformationConfig {
  name: string;
  durationFrames: number;
  energyCost: number;
  damageMult: number;
  speedMult: number;
  defenseMult: number;
  auraColorHex: number;
  accentColor: string;
}

export interface FighterSpriteSource {
  /** Optional external raster spritesheet URL matching the 8x9 grid layout */
  sheetUrl?: string;
  /** Optional external portrait URL */
  portraitUrl?: string;
  /** Optional custom cell size hint */
  cellSize?: number;
}

export interface FighterStory {
  intro: string;
  rivalId: FighterId;
  chapterTitle: string;
  preFightLines: string[];
  victoryQuote: string;
}

export type ComboButton = 'square' | 'triangle' | 'circle' | 'cross';
export type ComboAction = 'special' | 'ultimate' | 'counter' | 'permutation' | 'throw' | 'transform';

export interface FighterComboDefinition {
  id: string;
  name: string;
  /** One normalized input token per step; chords use e.g. "back+circle+triangle". */
  sequence: string[];
  action: ComboAction;
  windowFrames: number;
  energyCost?: number;
  ultCost?: number;
  specialVariant?: number;
}

export interface FighterCommandProfile {
  combos: FighterComboDefinition[];
}

export interface FighterDefenseProfile {
  guardReduction: number;
  dodge: string;
  parry: string;
  antiAir: string;
  throwEscape: string;
  weakness: string;
}

export type FighterResourceKind =
  | 'resonance' | 'heat' | 'marks' | 'charges'
  | 'stamina' | 'rage' | 'solar' | 'concentration';

export interface FighterResourceProfile {
  name: string;
  max: number;
  initial: number;
  regenPerSecond: number;
  onHit: number;
  onGuard: number;
  mechanic: string;
  kind?: FighterResourceKind;
  onMove?: number;
  onDamageTaken?: number;
  maxStacks?: number;
  overheatAt?: number;
  overheatRelease?: number;
}

export interface FighterConfig {
  id: FighterId;
  name: string;
  title: string;
  element: string;
  universe?: string;
  archetype: string;
  shortBio: string;
  maxHp: number;
  walkSpeed: number;
  runSpeed: number;
  jumpForce: number;
  doubleJump: boolean;
  weight: number;
  powerRating: number;
  speedRating: number;
  defenseRating: number;
  techniqueRating: number;
  specialName: string;
  specialDesc: string;
  specialNames?: string[];
  specialVariants?: MoveFrameData[];
  specialCosts?: number[];
  /** Authored run and get-up attacks, selected by light/heavy input respectively. */
  runAttacks?: [MoveFrameData, MoveFrameData];
  groundAttacks?: [MoveFrameData, MoveFrameData];
  resourceProfile?: FighterResourceProfile;
  defenseProfile?: FighterDefenseProfile;
  ultimateName: string;
  ultimateDesc: string;
  weaponType: WeaponType;
  weaponCategory?: WeaponCategory;
  hairStyle: HairStyle;
  accessory: AccessoryType;
  palette: FighterPalette;
  spriteSource?: FighterSpriteSource;
  transformation?: TransformationConfig;
  /** Per-fighter command language; generated defaults are normalized by CharacterRegistry. */
  commandProfile?: FighterCommandProfile;
  moves: {
    light: MoveFrameData;
    heavy: MoveFrameData;
    combo: MoveFrameData;
    special: MoveFrameData;
    ultimate: MoveFrameData;
    throw?: MoveFrameData;
    airAttack?: MoveFrameData;
  };
  story: FighterStory;
}

export interface StageConfig {
  id: StageId;
  name: string;
  subtitle: string;
  description: string;
  backdropUrl: string;
  ambientColor: number;
  keyLightColor: number;
  floorColor: number;
  floorLineColor: number;
  accentColor: number;
  fogColor: number;
  particleType: 'sakura' | 'rain' | 'embers' | 'spores' | 'light_motes' | 'shadow_wisps';
  musicKey: StageId;
  timeOfDay: string;
}

export interface InputState {
  moveX: number; // -1..1
  left: boolean;
  right: boolean;
  jump: boolean;
  crouch: boolean;
  guard: boolean;
  light: boolean;
  heavy: boolean;
  special: boolean;
  ultimate: boolean;
  throwBtn?: boolean;
  transformBtn?: boolean;
  pause: boolean;
  // Just-pressed edge triggers (with short frame buffer support)
  justJump: boolean;
  justGuard?: boolean;
  justLight: boolean;
  justHeavy: boolean;
  justSpecial: boolean;
  justUltimate: boolean;
  justThrow?: boolean;
  justTransform?: boolean;
  justPause: boolean;
  justDashLeft: boolean;
  justDashRight: boolean;
}

export interface HitboxRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FighterRuntimeSnapshot {
  id: FighterId;
  name: string;
  hp: number;
  maxHp: number;
  energy: number;
  resourceMax: number;
  resourceKind: FighterResourceKind;
  resourceStacks: number;
  resourceOverheated: boolean;
  ult: number;
  guardGauge: number;
  guardBroken: boolean;
  transformed: boolean;
  transformName?: string;
  transformRatio: number;
  comboCount: number;
  state: AnimationState;
  x: number;
  y: number;
  facing: 1 | -1;
  guarding: boolean;
  roundsWon: number;
  hurtbox: HitboxRect;
  hitbox: HitboxRect | null;
}

export interface KeyBindings {
  left: string;
  right: string;
  jump: string;
  crouch: string;
  light: string;
  heavy: string;
  special: string;
  ultimate: string;
  guard: string;
  throw: string;
  transform: string;
  pause: string;
}

export interface GamepadBindings {
  jump: number;      // Cross = 0
  light: number;     // Square = 2
  heavy: number;     // Triangle = 3
  special: number;   // Circle = 1
  ultimate: number;  // R2 = 7
  guard: number;     // L1 = 4
  throw: number;     // R1 = 5
  transform: number; // L2 = 6
  pause: number;     // Options = 9
}

export interface GameSettings {
  masterVolume: number;
  musicVolume: number;
  sfxVolume: number;
  aiDifficulty: AIDifficulty;
  quality: QualityPreset;
  showHitboxes: boolean;
  forceTouchControls: boolean;
  portraitPreview: boolean;
  vibrationEnabled: boolean;
  roundTime: number;
  roundsToWin: number;
  keyBindings: KeyBindings;
  gamepadBindings: GamepadBindings;
}

export interface PersistedTournamentMatch {
  stageIndex: number;
  opponentId: FighterId;
  arenaId: StageId;
  rewardUnlock?: FighterId;
  roundName?: string;
  p1Id?: FighterId;
  winnerId?: FighterId | null;
}

export interface TournamentBracketSlot {
  matchId: string;
  roundIndex: number;
  slotIndex: number;
  p1Id: FighterId;
  p2Id: FighterId;
  winnerId: FighterId | null;
  arenaId: StageId;
  isPlayerMatch: boolean;
}

export interface TournamentBracketState {
  playerId: FighterId;
  currentRound: number;
  rounds: TournamentBracketSlot[][];
  championId: FighterId | null;
}

export interface SaveData {
  schemaVersion?: number;
  unlockedFighters: FighterId[];
  tournamentWins: number;
  tournamentCurrentStage: number;
  tournamentActiveFighter: FighterId | null;
  tournamentRoster?: PersistedTournamentMatch[];
  tournamentBracket?: TournamentBracketState | null;
  storyCompletedFighters: FighterId[];
  survivalBestStreak: number;
  totalWins: number;
  totalMatches: number;
  totalKos: number;
  settings: GameSettings;
}
