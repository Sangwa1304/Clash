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

export type FighterId =
  | 'kaito'
  | 'ryuzen'
  | 'akuma'
  | 'hikari'
  | 'kaze'
  | 'yuki'
  | 'tekko'
  | 'shiori';

export type StageId =
  | 'ninja_temple'
  | 'futuristic_city'
  | 'burning_volcano'
  | 'mystic_forest'
  | 'celestial_arena'
  | 'shadow_palace';

export type QualityPreset = 'auto' | 'low' | 'medium' | 'high';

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
  isProjectile?: boolean;
  isTeleport?: boolean;
  isBeam?: boolean;
  isArea?: boolean;
  isLauncher?: boolean;
  hasArmor?: boolean;
}

export interface FighterStory {
  intro: string;
  rivalId: FighterId;
  chapterTitle: string;
  preFightLines: string[];
  victoryQuote: string;
}

export interface FighterConfig {
  id: FighterId;
  name: string;
  title: string;
  element: string;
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
  ultimateName: string;
  ultimateDesc: string;
  weaponType: 'katana' | 'gauntlets' | 'claws' | 'halberd' | 'dual_blades' | 'fans' | 'hammer' | 'sickles';
  hairStyle: 'spiky' | 'swept' | 'wild' | 'ribbons' | 'ronin_hat' | 'bob' | 'visor' | 'twintails';
  accessory: 'headband' | 'pauldrons' | 'oni_mask' | 'wings' | 'scarf' | 'crystal' | 'armor' | 'bells';
  palette: FighterPalette;
  moves: {
    light: MoveFrameData;
    heavy: MoveFrameData;
    combo: MoveFrameData;
    special: MoveFrameData;
    ultimate: MoveFrameData;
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
  pause: boolean;
  // Just-pressed edge triggers
  justJump: boolean;
  justLight: boolean;
  justHeavy: boolean;
  justSpecial: boolean;
  justUltimate: boolean;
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
  ult: number;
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
  pause: string;
}

export interface GamepadBindings {
  jump: number;     // Cross = 0
  light: number;    // Square = 2
  heavy: number;    // Triangle = 3
  special: number;  // Circle = 1
  ultimate: number; // R2 = 7
  guard: number;    // L1 = 4
  pause: number;    // Options = 9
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

export interface SaveData {
  unlockedFighters: FighterId[];
  tournamentWins: number;
  tournamentCurrentStage: number;
  tournamentActiveFighter: FighterId | null;
  storyCompletedFighters: FighterId[];
  survivalBestStreak: number;
  totalWins: number;
  totalMatches: number;
  totalKos: number;
  settings: GameSettings;
}
