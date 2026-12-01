import { describe, it, expect } from 'vitest';
import {
  CharacterRegistry,
  inferWeaponCategory,
  normalizeFighterSheet,
  validateFighterSheet,
} from '../src/characters/registry';
import { ORIGINAL_FIGHTERS } from '../src/characters/sheets/originals';
import { AUTHORED_FIGHTER_COUNT, characterRegistry, getFighterById, getFighterCount } from '../src/characters/roster';
import { FIGHTERS as AUTHORED_FIGHTERS } from '../src/characters/fighter-roster';
import { FighterConfig } from '../src/core/types';

function makeMockFighter(id: string, universe: string, index: number): FighterConfig {
  const base = ORIGINAL_FIGHTERS[index % ORIGINAL_FIGHTERS.length];
  return {
    ...structuredClone(base),
    id,
    name: `TEST_${id.toUpperCase()}`,
    universe,
    story: {
      ...base.story,
      rivalId: base.id,
    },
  };
}

describe('CharacterRegistry & Universal Fighter Data Sheets', () => {
  it('registers the full roster and validates the original fighter sheets', () => {
    expect(AUTHORED_FIGHTER_COUNT).toBe(44);
    expect(getFighterCount()).toBe(67);
    expect(characterRegistry.getUniverses()).toContain('original');

    for (const fighter of ORIGINAL_FIGHTERS) {
      const sheet = getFighterById(fighter.id);
      expect(sheet.id).toBe(fighter.id);
      expect(sheet.moves.throw).toBeDefined();
      expect(sheet.moves.airAttack).toBeDefined();
      expect(sheet.weaponCategory).toBe(inferWeaponCategory(sheet.weaponType));
      expect(sheet.transformation).toBeDefined();

      const check = validateFighterSheet(sheet);
      expect(check.valid).toBe(true);
      expect(check.errors).toEqual([]);
      expect(check.balanceScore).toBeGreaterThanOrEqual(55);
      expect(check.balanceScore).toBeLessThanOrEqual(95);
    }
  });


  it('makes every non-legacy authored fighter playable through the engine contract', () => {
    for (const authored of AUTHORED_FIGHTERS) {
      const playable = getFighterById(authored.id);
      expect(playable.id).toBe(authored.id);
      expect(playable.moves.light.startup).toBeGreaterThan(0);
      expect(playable.moves.heavy.damage).toBeGreaterThan(0);
      expect(playable.moves.special.damage).toBeGreaterThan(0);
      expect(playable.moves.ultimate.damage).toBeGreaterThan(20);
      expect(playable.defenseProfile?.guardReduction).toBe(authored.defense.guardReduction);
      expect(playable.specialVariants).toHaveLength(4);
      expect(playable.specialCosts).toHaveLength(4);
      expect(playable.runAttacks).toHaveLength(2);
      expect(playable.groundAttacks).toHaveLength(2);
      expect(playable.runAttacks?.[0].damage).toBeGreaterThan(0);
      expect(playable.groundAttacks?.[1].startup).toBeGreaterThan(0);
      expect(playable.resourceProfile?.name).toBe(authored.resource.name);
      expect(playable.resourceProfile?.initial).toBe(authored.resource.initial);
      expect(playable.commandProfile?.combos.filter((combo) => combo.action === 'special')).toHaveLength(4);
      expect(playable.palette.hexPrimary).toBeGreaterThanOrEqual(0);
    }
    expect(AUTHORED_FIGHTERS).toHaveLength(44);
    expect(new Set(AUTHORED_FIGHTERS.map((fighter) => fighter.id)).size).toBe(44);
  });

  it('infers weapon categories accurately across all weapon types', () => {
    expect(inferWeaponCategory('katana')).toBe('blade');
    expect(inferWeaponCategory('dual_blades')).toBe('blade');
    expect(inferWeaponCategory('halberd')).toBe('blade');
    expect(inferWeaponCategory('sickles')).toBe('blade');
    expect(inferWeaponCategory('gauntlets')).toBe('fist');
    expect(inferWeaponCategory('claws')).toBe('fist');
    expect(inferWeaponCategory('hammer')).toBe('heavy');
    expect(inferWeaponCategory('fans')).toBe('wind');
  });

  it('normalizes missing optional move fields and cancel routes', () => {
    const raw: FighterConfig = structuredClone(ORIGINAL_FIGHTERS[0]);
    delete raw.moves.throw;
    delete raw.moves.airAttack;
    delete raw.moves.light.cancelInto;
    delete raw.weaponCategory;

    const normalized = normalizeFighterSheet(raw);
    expect(normalized.moves.throw?.isThrow).toBe(true);
    expect(normalized.moves.airAttack?.isAirAttack).toBe(true);
    expect(normalized.moves.light.cancelInto).toEqual(['combo', 'heavy', 'special']);
    expect(normalized.weaponCategory).toBe('blade');
  });

  it('rejects malformed fighter sheets with descriptive errors', () => {
    const bad = structuredClone(ORIGINAL_FIGHTERS[0]);
    bad.id = 'Invalid ID!';
    bad.maxHp = 350;
    bad.moves.light.startup = 0;

    const result = validateFighterSheet(bad);
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThanOrEqual(3);

    const reg = new CharacterRegistry();
    expect(() => reg.register(bad)).toThrow(/Invalid character sheet/);
  });

  it('scales cleanly to 44+ fighters across multiple universes', () => {
    const reg = new CharacterRegistry();
    reg.registerMany(ORIGINAL_FIGHTERS);

    const universes = ['naruto', 'dbz', 'one_piece', 'bleach', 'jjk', 'demon_slayer'];
    for (let i = 0; i < 36; i++) {
      const uni = universes[i % universes.length];
      reg.register(makeMockFighter(`manga_hero_${i + 1}`, uni, i));
    }

    expect(reg.count()).toBe(44);
    expect(reg.getUniverses().length).toBe(7);
    expect(reg.getByUniverse('original').length).toBe(8);
    expect(reg.getByUniverse('naruto').length).toBe(6);
    expect(() => reg.getById('unknown_fighter')).toThrow(/Unknown fighter id/);
    expect(reg.getById('manga_hero_36').id).toBe('manga_hero_36');
  });
});
