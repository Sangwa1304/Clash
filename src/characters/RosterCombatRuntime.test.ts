import { describe, expect, it } from 'vitest';
import { FIGHTERS } from './fighter-roster';
import { RosterCombatRuntime } from './RosterCombatRuntime';

describe('RosterCombatRuntime', () => {
  it('initializes each fighter with a bounded resource gauge', () => {
    for (const fighter of FIGHTERS) {
      const runtime = new RosterCombatRuntime(fighter);
      const snapshot = runtime.getSnapshot();
      expect(snapshot.fighterId).toBe(fighter.id);
      expect(snapshot.resource).toBeGreaterThanOrEqual(0);
      expect(snapshot.resource).toBeLessThanOrEqual(fighter.resource.max);
    }
  });

  it('rejects unknown, unaffordable and overlapping moves', () => {
    const fighter = FIGHTERS[0];
    const runtime = new RosterCombatRuntime({ ...fighter, resource: { ...fighter.resource, initial: 0 } });
    expect(runtime.tryStartMove('not-a-real-move')).toEqual({ ok: false, reason: 'unknown-move' });
    const costly = fighter.moves.find((move) => move.resourceCost > 0)!;
    expect(runtime.tryStartMove(costly.id)).toEqual({ ok: false, reason: 'insufficient-resource' });

    runtime.gainResource(100);
    expect(runtime.tryStartMove(fighter.moves[0].id).ok).toBe(true);
    expect(runtime.tryStartMove(fighter.moves[1].id)).toEqual({ ok: false, reason: 'busy' });
  });

  it('locks a cooldown until its full frame duration expires', () => {
    const fighter = FIGHTERS.find((entry) => entry.moves.some((move) => move.cooldown))!;
    const move = fighter.moves.find((entry) => entry.cooldown)!;
    const runtime = new RosterCombatRuntime({ ...fighter, resource: { ...fighter.resource, initial: 100 } });
    expect(runtime.tryStartMove(move.id).ok).toBe(true);
    for (let frame = 0; frame < move.frames.startup + move.frames.active + move.frames.recovery; frame += 1) {
      runtime.advanceFrame();
    }
    expect(runtime.tryStartMove(move.id)).toEqual({ ok: false, reason: 'cooldown' });
    for (let frame = 0; frame < (move.cooldown ?? 0); frame += 1) runtime.advanceFrame();
    expect(runtime.getSnapshot().cooldowns[move.id]).toBeUndefined();
  });

  it('activates and expires transformations using frame time', () => {
    const fighter = FIGHTERS.find((entry) => entry.transformation)!;
    const runtime = new RosterCombatRuntime({ ...fighter, resource: { ...fighter.resource, initial: 100 } });
    expect(runtime.activateTransformation()).toBe(true);
    expect(runtime.getSnapshot().transformed).toBe(true);
    for (let frame = 0; frame < fighter.transformation!.durationFrames; frame += 1) runtime.advanceFrame();
    expect(runtime.getSnapshot().transformed).toBe(false);
    runtime.gainResource(100);
    expect(runtime.activateTransformation()).toBe(true);
  });

  it('caps resource gains at the fighter maximum', () => {
    const runtime = new RosterCombatRuntime(FIGHTERS[0]);
    runtime.gainResource(10000);
    expect(runtime.getSnapshot().resource).toBe(FIGHTERS[0].resource.max);
  });
});
