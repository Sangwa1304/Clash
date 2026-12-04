export type AnimationState =
  | 'idle'
  | 'walk'
  | 'walk_back'
  | 'run'
  | 'jump'
  | 'fall'
  | 'landing'
  | 'crouch'
  | 'guard'
  | 'light'
  | 'medium'
  | 'heavy'
  | 'combo'
  | 'special'
  | 'ultimate'
  | 'transform'
  | 'transform_end'
  | 'hit'
  | 'knockback'
  | 'knockdown'
  | 'getup'
  | 'victory'
  | 'defeat';

export type GameMode = 'quick' | 'tournament' | 'story' | 'training' | 'survival' | 'online';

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
  | 'online'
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
  /** Optional external raster spritesheet URL matching the 8x11 grid layout */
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

export type StanceStyle =
  | 'martial'
  | 'swordsman'
  | 'iaijutsu'
  | 'assassin'
  | 'brawler'
  | 'odm_aerial'
  | 'telekinetic'
  | 'gunslinger'
  | 'heavy_colossus'
  | 'mystic_seal';

export type BodyBuild =
  | 'slim'
  | 'athletic'
  | 'muscular'
  | 'hulking'
  | 'petite'
  | 'cyborg'
  | 'armored';

export type OutfitArchetype =
  | 'gi_sash'
  | 'saiyan_armor'
  | 'shinobi_jacket'
  | 'uchiha_robe'
  | 'akatsuki_cloak'
  | 'pirate_vest'
  | 'haramaki_kimono'
  | 'double_suit'
  | 'hoodie_coat'
  | 'shihakusho'
  | 'captain_haori'
  | 'espada_coat'
  | 'jujutsu_uniform'
  | 'cursed_kimono'
  | 'haori_slayer'
  | 'demon_kimono'
  | 'survey_corps'
  | 'trenchcoat_hunter'
  | 'hero_jumpsuit'
  | 'cyborg_armor'
  | 'martial_tight'
  | 'esper_dress'
  | 'draconic_vest'
  | 'valkyrie_armor'
  | 'tavern_vest'
  | 'solar_plate'
  | 'ninja_vest'
  | 'mystic_hakama'
  | 'cyber_suit';

export type FaceMarkType =
  | 'none'
  | 'whiskers'
  | 'cheek_scar'
  | 'forehead_scar'
  | 'eye_scar'
  | 'eyepatch'
  | 'cursed_tattoos'
  | 'titan_marks'
  | 'bamboo_muzzle'
  | 'swirly_brow'
  | 'mustache'
  | 'blindfold'
  | 'sunglasses'
  | 'red_glasses'
  | 'hanafuda'
  | 'crown_symbol'
  | 'oni_mask'
  | 'visor'
  | 'cheek_paint'
  | 'ninja_mask'
  | 'chakra_rods'
  | 'freckles';

export type HairSilhouette =
  | HairStyle
  | 'goku_palm'
  | 'vegeta_flame'
  | 'gohan_beast'
  | 'broly_wild'
  | 'naruto_spiky'
  | 'sasuke_duckbutt'
  | 'madara_mane'
  | 'itachi_low_tail'
  | 'luffy_messy'
  | 'zoro_moss'
  | 'sanji_swoop'
  | 'law_cap'
  | 'ichigo_spiky'
  | 'aizen_slick'
  | 'kenpachi_bells'
  | 'byakuya_kenseikan'
  | 'gojo_fluff'
  | 'sukuna_swept'
  | 'yuji_undercut'
  | 'megumi_urchin'
  | 'tanjiro_forehead'
  | 'nezuko_waves'
  | 'zenitsu_bob'
  | 'giyu_tied'
  | 'eren_tied'
  | 'mikasa_bob'
  | 'levi_undercut'
  | 'alucard_fedora'
  | 'saitama_bald'
  | 'genos_cyborg'
  | 'garou_horns'
  | 'tatsumaki_curls'
  | 'natsu_pink'
  | 'erza_scarlet'
  | 'meliodas_cowlick'
  | 'escanor_noble';

export type WeaponVisualVariant =
  | 'default'
  | 'santoryu'
  | 'zangetsu_cleaver'
  | 'nozarashi_jagged'
  | 'senbonzakura_blade'
  | 'gunbai_fan'
  | 'kikoku_odachi'
  | 'odm_twin_blades'
  | 'casull_jackal'
  | 'rhitta_axe'
  | 'lostvayne'
  | 'dragon_claws'
  | 'nichirin_black'
  | 'nichirin_lightning'
  | 'nichirin_blue'
  | 'prismatic_lance'
  | 'talisman_fan'
  | 'kusanagi'
  | 'cyborg_incinerator'
  | 'cursed_fists';

export type VfxTheme =
  | 'ki_flame'
  | 'lightning'
  | 'shadow_void'
  | 'crimson_fire'
  | 'blade_wind'
  | 'petal_sakura'
  | 'water_wave'
  | 'psychic_prism'
  | 'earth_impact'
  | 'solar_gold'
  | 'blood_crimson'
  | 'cursed_black';

export type ProjectileVisual =
  | 'energy_orb'
  | 'crescent_wave'
  | 'kunai_shard'
  | 'fireball'
  | 'bullet_tracer'
  | 'petal_storm'
  | 'spatial_cube';

export type SlashVisualStyle =
  | 'arc'
  | 'cross'
  | 'crescent'
  | 'water'
  | 'lightning'
  | 'flame'
  | 'petals'
  | 'impact';

export interface FighterVfxProfile {
  theme: VfxTheme;
  projectileStyle: ProjectileVisual;
  slashStyle: SlashVisualStyle;
  primaryHex: number;
  accentHex: number;
  trailHex: number;
}

export type FigurineFinish = 'vinyl_matte' | 'satin_action' | 'metallic_armor' | 'porcelain_gloss';

export interface TransformedVisualOverride {
  hairColor?: string;
  hairTip?: string;
  hairVariant?: HairSilhouette;
  eyeColor?: string;
  outfitStyle?: OutfitArchetype;
  outfitPrimary?: string;
  outfitSecondary?: string;
  outfitDark?: string;
  weaponGlow?: string;
  faceMark?: FaceMarkType;
  headgear?: FighterVisualProfile['headgear'];
  figurineFinish?: FigurineFinish;
  auraColorHex?: number;
  auraRing?: boolean;
  hollowMaskHalf?: boolean;
  chakraCloak?: boolean;
  hakiArms?: boolean;
  dragonScales?: boolean;
}

export interface FighterVisualProfile {
  bodyBuild: BodyBuild;
  outfitStyle: OutfitArchetype;
  hairVariant: HairSilhouette;
  faceMark: FaceMarkType;
  weaponVariant: WeaponVisualVariant;
  stanceStyle: StanceStyle;
  figurineFinish?: FigurineFinish;
  eyeStyle?: 'normal' | 'sharingan' | 'rinnegan' | 'six_eyes' | 'demon' | 'cyborg' | 'sage' | 'slit';
  chestPattern?: 'none' | 'x_scar' | 'undershirt' | 'haori_checker' | 'haori_triangles' | 'haori_half' | 'akatsuki_clouds' | 'wings_crest' | 'dragon_sin' | 'core_glow' | 'ripped_wrap' | 'cursed_marks' | 'uchiha_crest' | 'uzumaki_swirl';
  headgear?: 'none' | 'leaf_headband' | 'straw_hat' | 'spotted_cap' | 'fedora' | 'blindfold' | 'hairpins' | 'crown_band' | 'oni_horn_mask' | 'tactical_visor' | 'goggles' | 'ronin_hat';
  vfx: FighterVfxProfile;
  transformed?: TransformedVisualOverride;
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
  visualProfile?: FighterVisualProfile;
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
  onlinePlayerName?: string;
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
