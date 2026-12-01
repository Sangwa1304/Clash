import { describe, expect, it } from "vitest";
import { FIGHTERS, FIGHTER_BY_ID } from "./fighter-roster";

describe("Anime Clash fighter roster", () => {
  it("contains exactly 44 unique fighters", () => {
    expect(FIGHTERS).toHaveLength(44);
    expect(new Set(FIGHTERS.map(f => f.id)).size).toBe(44);
  });
  it("gives every fighter a unique move id and 17 authored move slots", () => {
    for (const fighter of FIGHTERS) {
      expect(fighter.moves).toHaveLength(17);
      expect(new Set(fighter.moves.map(m => m.id)).size).toBe(17);
    }
    const all = FIGHTERS.flatMap(f => f.moves.map(m => m.id));
    expect(new Set(all).size).toBe(all.length);
  });
  it("keeps frame data, resources and combat stats valid", () => {
    for (const fighter of FIGHTERS) {
      expect(fighter.stats.hp).toBeGreaterThan(0);
      for (const stat of [fighter.stats.power,fighter.stats.speed,fighter.stats.defense,
        fighter.stats.range,fighter.stats.mobility,fighter.stats.combo,fighter.stats.difficulty]) {
        expect(stat).toBeGreaterThanOrEqual(1);
        expect(stat).toBeLessThanOrEqual(10);
      }
      expect(fighter.resource.max).toBe(100);
      for (const move of fighter.moves) {
        expect(move.frames.startup).toBeGreaterThanOrEqual(1);
        expect(move.frames.active).toBeGreaterThanOrEqual(1);
        expect(move.frames.recovery).toBeGreaterThanOrEqual(1);
        expect(move.resourceCost).toBeGreaterThanOrEqual(0);
      }
    }
  });
  it("exposes stable id lookup", () => {
    expect(FIGHTER_BY_ID.goku.name).toBe("Goku");
    expect(FIGHTER_BY_ID.gojo.name).toBe("Satoru Gojo");
    expect(FIGHTER_BY_ID.akuma).toBeUndefined();
  });
});
