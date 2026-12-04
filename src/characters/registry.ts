import {
  FighterConfig,
  FighterId,
  FighterVisualProfile,
  MoveFrameData,
  StanceStyle,
  UniverseGroupId,
  VfxTheme,
  WeaponCategory,
  WeaponType,
} from '../core/types';
import { getVisualSpec } from './visual-profiles';

export interface SheetValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  balanceScore: number;
}

export const UNIVERSE_GROUPS: Array<{ id: UniverseGroupId; label: string }> = [
  { id: 'all', label: 'Tous' },
  { id: 'original', label: 'Originaux' },
  { id: 'naruto', label: 'Naruto' },
  { id: 'one_piece', label: 'One Piece' },
  { id: 'dragon_ball', label: 'Dragon Ball' },
  { id: 'my_hero', label: 'My Hero Academia' },
  { id: 'others', label: 'Autres Univers' },
];

export function mapUniverseToGroup(universe?: string): UniverseGroupId {
  switch (universe) {
    case 'original':
      return 'original';
    case 'naruto':
      return 'naruto';
    case 'one_piece':
      return 'one_piece';
    case 'dragon_ball':
      return 'dragon_ball';
    case 'my_hero':
      return 'my_hero';
    default:
      return 'others';
  }
}

const DEFAULT_THROW_MOVE: MoveFrameData = {
  startup: 4,
  active: 4,
  recovery: 14,
  damage: 11,
  knockbackX: 7.4,
  knockbackY: 4.2,
  hitstun: 25,
  blockstun: 0,
  rangeX: 1.38,
  rangeY: 1.32,
  offsetY: 0.92,
  lungeX: 0.3,
  energyGain: 10,
  ultGain: 10,
  isThrow: true,
};

const DEFAULT_AIR_MOVE: MoveFrameData = {
  startup: 4,
  active: 8,
  recovery: 10,
  damage: 8.5,
  knockbackX: 3.4,
  knockbackY: 2.0,
  hitstun: 15,
  blockstun: 8,
  rangeX: 1.6,
  rangeY: 1.35,
  offsetY: 0.85,
  lungeX: 0.25,
  energyGain: 9,
  ultGain: 8,
  guardDamage: 12,
  isAirAttack: true,
  cancelInto: ['special'],
};

export function inferWeaponCategory(weaponType: WeaponType): WeaponCategory {
  switch (weaponType) {
    case 'katana':
    case 'dual_blades':
    case 'halberd':
    case 'sickles':
    case 'kunai':
    case 'greatsword':
    case 'scythe':
    case 'energy_blade':
      return 'blade';
    case 'gauntlets':
    case 'claws':
      return 'fist';
    case 'hammer':
    case 'staff':
    case 'cannon':
      return 'heavy';
    case 'fans':
    case 'orb':
      return 'wind';
  }
}

const SPECIAL_SEQUENCES = [
  ['square', 'square', 'triangle'],
  ['square', 'triangle', 'square'],
  ['triangle', 'square', 'triangle'],
  ['forward+square', 'triangle'],
  ['square', 'forward+triangle'],
  ['back+square', 'triangle'],
] as const;
const ULTIMATE_SEQUENCES = [
  ['circle+triangle', 'square', 'triangle'],
  ['forward+triangle', 'square', 'square'],
  ['square', 'circle+triangle'],
  ['triangle', 'triangle', 'square'],
  ['back+circle', 'triangle', 'square'],
  ['forward+circle+triangle', 'square'],
] as const;
const COUNTER_SEQUENCES = ['back+circle+triangle', 'circle+cross', 'down+circle+triangle', 'back+circle+square', 'forward+circle+cross', 'down+circle+square'] as const;
const PERMUTATION_SEQUENCES = ['back+circle+cross', 'forward+circle+square', 'down+circle+cross', 'forward+circle+cross', 'back+circle+square+cross', 'down+circle+square+cross'] as const;
const THROW_SEQUENCES = ['circle+square', 'forward+circle+square', 'back+circle+square+triangle', 'down+circle+square', 'forward+circle+triangle+square', 'back+circle+square'] as const;
const TRANSFORM_SEQUENCES = ['circle+triangle+cross', 'back+circle+triangle+cross', 'forward+circle+triangle+cross', 'down+circle+triangle+cross', 'circle+square+cross', 'back+circle+square+cross'] as const;

function fighterSeed(id: string): number {
  let hash = 2166136261;
  for (let i = 0; i < id.length; i++) hash = Math.imul(hash ^ id.charCodeAt(i), 16777619);
  return hash >>> 0;
}

export function createFighterCommandProfile(raw: FighterConfig): FighterConfig['commandProfile'] {
  if (raw.commandProfile?.combos?.length) return raw.commandProfile;
  const seed = fighterSeed(raw.id);
  const variant = seed % SPECIAL_SEQUENCES.length;
  const ultimateVariant = (variant + Math.floor(seed / 7) + 1) % ULTIMATE_SEQUENCES.length;
  const counterVariant = (variant + Math.floor(seed / 11)) % COUNTER_SEQUENCES.length;
  const permutationVariant = (variant + Math.floor(seed / 13) + 2) % PERMUTATION_SEQUENCES.length;
  const throwVariant = (variant + Math.floor(seed / 17) + 1) % THROW_SEQUENCES.length;
  const transformVariant = (variant + Math.floor(seed / 19) + 3) % TRANSFORM_SEQUENCES.length;
  const specialCombos = raw.specialVariants?.length
    ? raw.specialVariants.map((_move, index) => ({
        id: `signature-special-${index + 1}`,
        name: raw.specialNames?.[index] ?? raw.specialName,
        sequence: [...SPECIAL_SEQUENCES[(variant + index) % SPECIAL_SEQUENCES.length]],
        action: 'special' as const,
        windowFrames: 34,
        energyCost: raw.specialCosts?.[index] ?? 25,
        specialVariant: index,
      }))
    : [{
        id: 'signature-special',
        name: raw.specialName,
        sequence: [...SPECIAL_SEQUENCES[variant]],
        action: 'special' as const,
        windowFrames: 34,
        energyCost: 25,
      }];
  return {
    combos: [
      ...specialCombos,
      { id: 'signature-ultimate', name: raw.ultimateName, sequence: [...ULTIMATE_SEQUENCES[ultimateVariant]], action: 'ultimate', windowFrames: 42, ultCost: 100 },
      { id: 'signature-counter', name: 'Contre ' + raw.name, sequence: [COUNTER_SEQUENCES[counterVariant]], action: 'counter', windowFrames: 18, energyCost: 12 },
      { id: 'signature-permutation', name: 'Permutation ' + raw.name, sequence: [PERMUTATION_SEQUENCES[permutationVariant]], action: 'permutation', windowFrames: 18, energyCost: 18 },
      { id: 'signature-throw', name: 'Projection ' + raw.name, sequence: [THROW_SEQUENCES[throwVariant]], action: 'throw', windowFrames: 18 },
      ...(raw.transformation ? [{ id: 'signature-transform', name: raw.transformation.name, sequence: [TRANSFORM_SEQUENCES[transformVariant]], action: 'transform' as const, windowFrames: 20 }] : []),
    ],
  };
}

export function createDefaultVisualProfile(raw: FighterConfig): FighterVisualProfile {
  if (raw.visualProfile) return raw.visualProfile;
  const cat = raw.weaponCategory ?? inferWeaponCategory(raw.weaponType);
  const stanceStyle: StanceStyle =
    cat === 'blade'
      ? raw.weaponType === 'kunai' || raw.weaponType === 'sickles'
        ? 'assassin'
        : 'swordsman'
      : cat === 'wind'
      ? 'telekinetic'
      : raw.weight >= 1.18
      ? 'heavy_colossus'
      : 'martial';

  const el = raw.element.toLowerCase();
  const theme: VfxTheme =
    el.includes('foudre') || el.includes('éclair')
      ? 'lightning'
      : el.includes('feu') || el.includes('flamme') || el.includes('chaleur')
      ? 'crimson_fire'
      : el.includes('glace') || el.includes('eau')
      ? 'water_wave'
      : el.includes('ombre') || el.includes('ténèbres') || el.includes('néant')
      ? 'shadow_void'
      : el.includes('lumière') || el.includes('soleil')
      ? 'solar_gold'
      : cat === 'blade'
      ? 'blade_wind'
      : 'ki_flame';

  return {
    bodyBuild: raw.weight >= 1.18 ? 'hulking' : raw.weight <= 0.88 ? 'slim' : 'athletic',
    outfitStyle:
      raw.accessory === 'cloak'
        ? 'uchiha_robe'
        : raw.accessory === 'armor' || raw.accessory === 'pauldrons'
        ? 'valkyrie_armor'
        : raw.hairStyle === 'visor'
        ? 'cyber_suit'
        : 'gi_sash',
    hairVariant: raw.hairStyle,
    faceMark: raw.accessory === 'oni_mask' ? 'oni_mask' : raw.accessory === 'blindfold' ? 'blindfold' : 'none',
    weaponVariant: 'default',
    stanceStyle,
    headgear:
      raw.accessory === 'straw_hat'
        ? 'straw_hat'
        : raw.accessory === 'blindfold'
        ? 'blindfold'
        : raw.accessory === 'goggles'
        ? 'goggles'
        : raw.accessory === 'headband'
        ? 'leaf_headband'
        : 'none',
    vfx: {
      theme,
      projectileStyle: cat === 'blade' ? 'crescent_wave' : raw.weaponType === 'kunai' ? 'kunai_shard' : 'energy_orb',
      slashStyle: theme === 'lightning' ? 'lightning' : theme === 'crimson_fire' ? 'flame' : cat === 'blade' ? 'arc' : 'impact',
      primaryHex: raw.palette.hexPrimary,
      accentHex: raw.palette.hexAccent,
      trailHex: raw.palette.hexAccent,
    },
    transformed: raw.transformation
      ? {
          auraColorHex: raw.transformation.auraColorHex,
          weaponGlow: raw.transformation.accentColor,
        }
      : undefined,
  };
}

export function normalizeFighterSheet(raw: FighterConfig): FighterConfig {
  const throwMove = raw.moves.throw ?? { ...DEFAULT_THROW_MOVE };
  const airAttack = raw.moves.airAttack ?? { ...DEFAULT_AIR_MOVE };
  const weaponCategory = raw.weaponCategory ?? inferWeaponCategory(raw.weaponType);
  const spec = getVisualSpec(raw.id);
  const withCat: FighterConfig = {
    ...raw,
    weaponCategory,
    weaponType: spec?.weaponType ?? raw.weaponType,
    hairStyle: spec?.hairStyle ?? raw.hairStyle,
    accessory: spec?.accessory ?? raw.accessory,
    palette: spec?.palette ? { ...spec.palette } : raw.palette,
  };
  return {
    ...withCat,
    universe: raw.universe ?? 'original',
    commandProfile: createFighterCommandProfile(withCat),
    visualProfile: raw.visualProfile ?? spec?.visualProfile ?? createDefaultVisualProfile(withCat),
    moves: {
      ...raw.moves,
      light: {
        ...raw.moves.light,
        guardDamage: raw.moves.light.guardDamage ?? 9,
        cancelInto: raw.moves.light.cancelInto ?? ['combo', 'heavy', 'special'],
      },
      heavy: {
        ...raw.moves.heavy,
        guardDamage: raw.moves.heavy.guardDamage ?? 24,
        cancelInto: raw.moves.heavy.cancelInto ?? ['special', 'ultimate'],
      },
      combo: {
        ...raw.moves.combo,
        guardDamage: raw.moves.combo.guardDamage ?? 18,
        cancelInto: raw.moves.combo.cancelInto ?? ['special', 'ultimate'],
      },
      special: {
        ...raw.moves.special,
        guardDamage: raw.moves.special.guardDamage ?? 22,
      },
      ultimate: {
        ...raw.moves.ultimate,
        guardDamage: raw.moves.ultimate.guardDamage ?? 48,
      },
      throw: throwMove,
      airAttack,
    },
  };
}

export function validateFighterSheet(sheet: FighterConfig): SheetValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!sheet.id || !/^[a-z0-9_]+$/.test(sheet.id)) {
    errors.push(`Invalid fighter id "${sheet.id}" (lowercase alphanumeric + underscores only)`);
  }
  if (!sheet.name || sheet.name.trim().length < 2) {
    errors.push('Fighter name must be at least 2 characters');
  }
  if (sheet.maxHp < 70 || sheet.maxHp > 160) {
    errors.push(`maxHp (${sheet.maxHp}) out of balanced range [70..160]`);
  }
  if (sheet.walkSpeed <= 0 || sheet.runSpeed < sheet.walkSpeed) {
    errors.push('Invalid walkSpeed / runSpeed values');
  }
  if (sheet.weight < 0.7 || sheet.weight > 1.7) {
    errors.push(`weight (${sheet.weight}) out of balanced range [0.7..1.7]`);
  }

  const requiredMoves: Array<'light' | 'heavy' | 'combo' | 'special' | 'ultimate'> = [
    'light',
    'heavy',
    'combo',
    'special',
    'ultimate',
  ];

  for (const key of requiredMoves) {
    const m = sheet.moves[key];
    if (!m) {
      errors.push(`Missing move "${key}"`);
      continue;
    }
    if (m.startup < 1 || m.active < 1 || m.recovery < 1) {
      errors.push(`Move "${key}" must have positive startup/active/recovery frames`);
    }
    if (m.damage <= 0 || m.rangeX <= 0 || m.rangeY <= 0) {
      errors.push(`Move "${key}" must have positive damage and hitbox range`);
    }
    if (m.hitFrames) {
      for (const hf of m.hitFrames) {
        if (hf < m.startup || hf >= m.startup + m.active) {
          warnings.push(`Move "${key}" hitFrame ${hf} lies outside active window [${m.startup}, ${m.startup + m.active})`);
        }
      }
    }
  }

  if (sheet.transformation) {
    if (sheet.transformation.damageMult < 1 || sheet.transformation.damageMult > 1.6) {
      warnings.push('Transformation damageMult outside recommended [1.0..1.6]');
    }
    if (sheet.transformation.durationFrames < 180) {
      warnings.push('Transformation durationFrames shorter than 3 seconds');
    }
  }

  const statRatingsSum =
    sheet.powerRating + sheet.speedRating + sheet.defenseRating + sheet.techniqueRating;
  const balanceScore = Math.round((statRatingsSum / 20) * 100);
  if (statRatingsSum < 11 || statRatingsSum > 19) {
    warnings.push(`Stat ratings sum (${statRatingsSum}) outside standard budget [11..19]`);
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    balanceScore,
  };
}

export class CharacterRegistry {
  private fighters: FighterConfig[] = [];
  private byId = new Map<FighterId, FighterConfig>();

  public register(raw: FighterConfig): FighterConfig {
    const normalized = normalizeFighterSheet(raw);
    const check = validateFighterSheet(normalized);
    if (!check.valid) {
      throw new Error(`Invalid character sheet "${raw.id}": ${check.errors.join('; ')}`);
    }

    const existingIdx = this.fighters.findIndex((f) => f.id === normalized.id);
    if (existingIdx >= 0) {
      this.fighters[existingIdx] = normalized;
    } else {
      this.fighters.push(normalized);
    }
    this.byId.set(normalized.id, normalized);
    return normalized;
  }

  public registerMany(sheets: FighterConfig[]): FighterConfig[] {
    return sheets.map((s) => this.register(s));
  }

  public getAll(): FighterConfig[] {
    return this.fighters;
  }

  public getById(id: FighterId): FighterConfig {
    const found = this.byId.get(id);
    if (!found) {
      throw new Error(`Unknown fighter id: "${id}"`);
    }
    return found;
  }

  public findById(id: FighterId): FighterConfig | undefined {
    return this.byId.get(id);
  }

  public has(id: FighterId): boolean {
    return this.byId.has(id);
  }

  public getByUniverse(universe: string): FighterConfig[] {
    return this.fighters.filter((f) => (f.universe ?? 'original') === universe);
  }

  public getByUniverseGroup(group: UniverseGroupId): FighterConfig[] {
    if (group === 'all') return this.fighters;
    return this.fighters.filter((f) => mapUniverseToGroup(f.universe) === group);
  }

  public getUniverses(): string[] {
    return Array.from(new Set(this.fighters.map((f) => f.universe ?? 'original')));
  }

  public count(): number {
    return this.fighters.length;
  }
}
