import type { FighterConfig, MoveFrameData, WeaponType } from '../core/types';
import { createFighterCommandProfile } from './registry';
import type { FighterDefinition, MoveDefinition } from './combat-schema';
import { getVisualSpec } from './visual-profiles';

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

const RESOURCE_TUNING: Record<string, Partial<NonNullable<FighterConfig['resourceProfile']>>> = {
  // Meter and resonance systems
  akira: { kind: 'resonance', maxStacks: 4 },
  hikari: { kind: 'resonance', maxStacks: 4 },
  // Heat / reactor / elemental overdrive
  shinra: { kind: 'heat', onMove: 2.5, overheatAt: 88, overheatRelease: 42 },
  sanji: { kind: 'heat', onMove: 2, overheatAt: 90, overheatRelease: 38 },
  genos: { kind: 'heat', onMove: 3, overheatAt: 82, overheatRelease: 35 },
  natsu: { kind: 'heat', onMove: 2.5, overheatAt: 90, overheatRelease: 40 },
  broly: { kind: 'heat', onMove: 1.5, onDamageTaken: 14, overheatAt: 96, overheatRelease: 48 },
  // Marks / seals earned by confirmed interactions
  kuro: { kind: 'marks', maxStacks: 5 },
  yuna: { kind: 'marks', maxStacks: 5 },
  sasuke: { kind: 'marks', maxStacks: 4 },
  aizen: { kind: 'marks', maxStacks: 5 },
  byakuya: { kind: 'marks', maxStacks: 5 },
  garou: { kind: 'marks', maxStacks: 4 },
  // Discrete charge systems
  raizen: { kind: 'charges', maxStacks: 4, onMove: 1.5 },
  zero: { kind: 'charges', maxStacks: 3 },
  gojo: { kind: 'charges', maxStacks: 3, onGuard: 4 },
  law: { kind: 'charges', maxStacks: 4, regenPerSecond: 2 },
  erza: { kind: 'charges', maxStacks: 4 },
  meliodas: { kind: 'charges', maxStacks: 4, onGuard: 3 },
  // Endurance and propulsion fuel
  takeshi: { kind: 'stamina', onMove: 3, regenPerSecond: 7 },
  zoro: { kind: 'stamina', onMove: 2.5, regenPerSecond: 5 },
  tanjiro: { kind: 'stamina', onMove: 2, regenPerSecond: 6 },
  giyu: { kind: 'stamina', onMove: 1.5, regenPerSecond: 6 },
  mikasa: { kind: 'stamina', onMove: 3, regenPerSecond: 7 },
  levi: { kind: 'stamina', onMove: 3.5, regenPerSecond: 5 },
  zenitsu: { kind: 'stamina', onMove: 2.5, regenPerSecond: 6 },
  eren: { kind: 'stamina', onMove: 2, regenPerSecond: 5 },
  // Rage / latent power from pressure and damage
  gohan: { kind: 'rage', onDamageTaken: 12, maxStacks: 3 },
  kenpachi: { kind: 'rage', onDamageTaken: 14, onHit: 7, maxStacks: 4 },
  saitama: { kind: 'rage', onDamageTaken: 8, onHit: 4, maxStacks: 3 },
  vegeta: { kind: 'rage', onDamageTaken: 9, onHit: 6, maxStacks: 4 },
  luffy: { kind: 'rage', onDamageTaken: 8, onHit: 6, maxStacks: 4 },
  // Focus / timed control
  goku: { kind: 'concentration', onMove: 1.5, regenPerSecond: 5 },
  naruto: { kind: 'concentration', onMove: 2, regenPerSecond: 5 },
  madara: { kind: 'concentration', onMove: 1, regenPerSecond: 4 },
  itachi: { kind: 'concentration', onMove: 1.5, regenPerSecond: 5 },
  ichigo: { kind: 'concentration', onMove: 2, regenPerSecond: 4 },
  sukuna: { kind: 'concentration', onMove: 1.5, regenPerSecond: 4 },
  yuji: { kind: 'concentration', onMove: 2, regenPerSecond: 6 },
  megumi: { kind: 'concentration', onMove: 2, regenPerSecond: 4 },
  nezuko: { kind: 'concentration', onMove: 1, regenPerSecond: 4 },
  alucard: { kind: 'concentration', onMove: 1.5, regenPerSecond: 4 },
  tatsumaki: { kind: 'concentration', onMove: 3, regenPerSecond: 3 },
  escanor: { kind: 'solar', regenPerSecond: 5, maxStacks: 3 },
};

/** Converts the authored 44-fighter schema into the legacy renderer/physics contract. */
export function adaptFighterDefinition(
  definition: FighterDefinition,
  templates: FighterConfig[]
): FighterConfig {
  const universe = universeKey(definition.universe);
  const sameIdTemplate = templates.find((candidate) => candidate.id === definition.id);
  const template = sameIdTemplate
    ?? templates.find((candidate) => (candidate.universe ?? 'original') === universe)
    ?? templates[0];
  const visualSpec = getVisualSpec(definition.id);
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
  const primary = visualSpec?.palette.hexPrimary ?? color(definition.visualIdentity.palette[0], template.palette.hexPrimary);
  const secondary = visualSpec?.palette.hexAccent ?? color(definition.visualIdentity.palette[1], template.palette.hexAccent);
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
    resourceProfile: { ...definition.resource, ...(RESOURCE_TUNING[definition.id] ?? { kind: 'resonance' }) },
    defenseProfile: { ...definition.defense },
    commandProfile: undefined,
    ultimateName: definition.ultimate.name,
    ultimateDesc: definition.ultimate.condition,
    weaponType: visualSpec?.weaponType ?? weaponType(definition, template.weaponType),
    hairStyle: visualSpec?.hairStyle ?? template.hairStyle,
    accessory: visualSpec?.accessory ?? template.accessory,
    palette: visualSpec ? { ...visualSpec.palette } : {
      ...template.palette,
      primary: definition.visualIdentity.palette[0] ?? template.palette.primary,
      secondary: definition.visualIdentity.palette[1] ?? template.palette.secondary,
      accent: definition.visualIdentity.palette[1] ?? template.palette.accent,
      weaponGlow: definition.visualIdentity.palette[0] ?? template.palette.weaponGlow,
      hexPrimary: primary,
      hexAccent: secondary,
    },
    visualProfile: visualSpec?.visualProfile,
    transformation: transformed ? {
      name: transformed.name,
      durationFrames: transformed.durationFrames,
      energyCost: transformed.cost,
      damageMult: Math.min(1.6, 1 + (transformed.statModifiers.power ?? 0) * 0.035),
      speedMult: Math.min(1.4, 1 + (transformed.statModifiers.speed ?? 0) * 0.035),
      defenseMult: Math.max(0.8, 1 - (transformed.statModifiers.defense ?? 0) * 0.02),
      auraColorHex: visualSpec?.visualProfile.transformed?.auraColorHex ?? secondary,
      accentColor: definition.visualIdentity.palette[1] ?? template.palette.accent,
    } : (definition.id === 'hikari' ? sameIdTemplate?.transformation : undefined),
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
