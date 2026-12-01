import {
  FighterConfig,
  FighterId,
  MoveFrameData,
  UniverseGroupId,
  WeaponCategory,
  WeaponType,
} from '../core/types';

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

export function normalizeFighterSheet(raw: FighterConfig): FighterConfig {
  const throwMove = raw.moves.throw ?? { ...DEFAULT_THROW_MOVE };
  const airAttack = raw.moves.airAttack ?? { ...DEFAULT_AIR_MOVE };
  return {
    ...raw,
    universe: raw.universe ?? 'original',
    weaponCategory: raw.weaponCategory ?? inferWeaponCategory(raw.weaponType),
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
