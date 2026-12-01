import type { FighterConfig, MoveFrameData, WeaponType } from '../core/types';
import { createFighterCommandProfile } from './registry';
import type { FighterDefinition, MoveDefinition } from './combat-schema';

const UNIVERSE_ALIASES: Record<string, string> = {
  original: 'original',
  'dragon ball': 'dragon_ball',
  'one piece': 'one_piece',
  naruto: 'naruto',
  'my hero academia': 'my_hero',
};

function universeKey(value: string): string {
  return UNIVERSE_ALIASES[value.trim().toLowerCase()] ?? value.trim().toLowerCase().replace(/\s+/g, '_');
}

function color(value: string, fallback: number): number {
  const match = /^#?([0-9a-f]{6})$/i.exec(value);
  return match ? Number.parseInt(match[1], 16) : fallback;
}

function weaponType(fighter: FighterDefinition, fallback: WeaponType): WeaponType {
  const text = fighter.weapons.primary.join(' ').toLowerCase();
  if (!text) return fallback;
  if (/gun|pistol|rifle|cannon/.test(text)) return 'cannon';
  if (/fan/.test(text)) return 'fans';
  if (/staff|bo/.test(text)) return 'staff';
  if (/hammer|axe/.test(text)) return 'hammer';
  if (/scythe/.test(text)) return 'scythe';
  if (/sword|katana|blade|sabre|zanpakuto|zangetsu/.test(text)) return 'katana';
  if (/claw/.test(text)) return 'claws';
  if (/gauntlet|fist/.test(text)) return 'gauntlets';
  if (/kunai|shuriken|dagger/.test(text)) return 'kunai';
  return fallback;
}

function frameMove(move: MoveDefinition, base: MoveFrameData): MoveFrameData {
  const damage = Math.max(3, Math.min(48, move.damage / 5));
  return {
    ...base,
    startup: move.frames.startup,
    active: move.frames.active,
    recovery: move.frames.recovery,
    damage,
    hitstun: Math.max(10, move.hitstun),
    blockstun: Math.max(0, move.blockstun),
    rangeX: Math.max(1.1, Math.min(6, move.range)),
    rangeY: move.kind === 'launcher' ? 2.0 : 1.45,
    knockbackX: Math.max(2, move.knockback * 7),
    knockbackY: move.kind === 'launcher' ? 4.2 : 2.2,
    energyGain: move.resourceCost > 0 ? 0 : 8,
    ultGain: move.kind === 'ultimate' ? 0 : 8,
    guardDamage: Math.max(8, Math.round(damage * 1.4)),
    isProjectile: move.kind === 'projectile',
    isLauncher: move.kind === 'launcher',
    isThrow: move.kind === 'throw',
    invulnStartup: move.kind === 'counter' || move.kind === 'mobility',
  };
}

/** Converts the authored 44-fighter schema into the legacy renderer/physics contract. */
export function adaptFighterDefinition(
  definition: FighterDefinition,
  templates: FighterConfig[]
): FighterConfig {
  const universe = universeKey(definition.universe);
  const template = templates.find((candidate) => (candidate.universe ?? 'original') === universe)
    ?? templates[0];
  const moves = definition.moves;
  const find = (suffix: string): MoveDefinition => moves.find((move) => move.id.endsWith(suffix)) ?? moves[0];
  const light = find('-l1');
  const combo = find('-l3');
  const heavy = find('-h1');
  const special = find('-sp2');
  const ultimate = find('-ultimate');
  const air = find('-air1');
  const ultimateFrameMove = {
    ...ultimate,
    damage: definition.ultimate.damage,
    range: definition.ultimate.range,
    frames: {
      startup: definition.ultimate.startup,
      active: definition.ultimate.active,
      recovery: definition.ultimate.recovery,
    },
    resourceCost: definition.ultimate.cost,
  };
  const primary = color(definition.visualIdentity.palette[0], template.palette.hexPrimary);
  const secondary = color(definition.visualIdentity.palette[1], template.palette.hexAccent);
  const transformed = definition.transformation;

  const adapted: FighterConfig = {
    ...template,
    id: definition.id,
    name: definition.name,
    title: definition.archetype,
    universe,
    archetype: definition.archetype,
    shortBio: `${definition.name} — ${definition.martialStyle.join(', ')}. ${definition.strengths.join('. ')}.`,
    maxHp: Math.max(70, Math.min(160, Math.round(definition.stats.hp / 10))),
    walkSpeed: Math.max(4.2, Math.min(7.2, 4.2 + definition.stats.speed * 0.22)),
    runSpeed: Math.max(6.5, Math.min(11, 5.8 + definition.stats.speed * 0.38)),
    jumpForce: 11 + definition.stats.mobility * 0.12,
    doubleJump: definition.stats.mobility >= 7,
    weight: Math.max(0.7, Math.min(1.7, 1.35 - definition.stats.mobility * 0.06)),
    powerRating: Math.max(1, Math.min(5, Math.round(definition.stats.power / 2))),
    speedRating: Math.max(1, Math.min(5, Math.round(definition.stats.speed / 2))),
    defenseRating: Math.max(1, Math.min(5, Math.round(definition.stats.defense / 2))),
    techniqueRating: Math.max(1, Math.min(5, Math.round(definition.stats.combo / 2))),
    specialName: special.name,
    specialDesc: `${special.name} — ${definition.resource.mechanic}`,
    specialNames: [0, 1, 2, 3].map((index) => find(`-sp${index + 1}`).name),
    specialVariants: [0, 1, 2, 3].map((index) => frameMove(find(`-sp${index + 1}`), template.moves.special)),
    specialCosts: [0, 1, 2, 3].map((index) => find(`-sp${index + 1}`).resourceCost),
    runAttacks: [frameMove(find('-run1'), template.moves.heavy), frameMove(find('-run2'), template.moves.heavy)],
    groundAttacks: [frameMove(find('-ground1'), template.moves.heavy), frameMove(find('-ground2'), template.moves.special)],
    resourceProfile: { ...definition.resource },
    defenseProfile: { ...definition.defense },
    commandProfile: undefined,
    ultimateName: definition.ultimate.name,
    ultimateDesc: definition.ultimate.condition,
    weaponType: weaponType(definition, template.weaponType),
    palette: {
      ...template.palette,
      primary: definition.visualIdentity.palette[0] ?? template.palette.primary,
      secondary: definition.visualIdentity.palette[1] ?? template.palette.secondary,
      accent: definition.visualIdentity.palette[1] ?? template.palette.accent,
      weaponGlow: definition.visualIdentity.palette[0] ?? template.palette.weaponGlow,
      hexPrimary: primary,
      hexAccent: secondary,
    },
    transformation: transformed ? {
      name: transformed.name,
      durationFrames: transformed.durationFrames,
      energyCost: transformed.cost,
      damageMult: Math.min(1.6, 1 + (transformed.statModifiers.power ?? 0) * 0.035),
      speedMult: Math.min(1.4, 1 + (transformed.statModifiers.speed ?? 0) * 0.035),
      defenseMult: Math.max(0.8, 1 - (transformed.statModifiers.defense ?? 0) * 0.02),
      auraColorHex: secondary,
      accentColor: definition.visualIdentity.palette[1] ?? template.palette.accent,
    } : template.transformation,
    moves: {
      ...template.moves,
      light: frameMove(light, template.moves.light),
      heavy: frameMove(heavy, template.moves.heavy),
      combo: frameMove(combo, template.moves.combo),
      special: frameMove(special, template.moves.special),
      ultimate: frameMove(ultimateFrameMove, template.moves.ultimate),
      airAttack: frameMove(air, template.moves.airAttack ?? template.moves.light),
    },
    story: {
      ...template.story,
      intro: `${definition.name} entre dans le tournoi depuis l'univers ${definition.universe}.`,
      chapterTitle: definition.name,
      victoryQuote: `« ${definition.signatureCombo} »`,
    },
  };
  adapted.commandProfile = createFighterCommandProfile(adapted);
  return adapted;
}
