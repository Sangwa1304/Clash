import { describe, expect, it } from 'vitest';
import { ComboSystem } from '../src/combat/ComboSystem';
import { FighterComboDefinition, InputState } from '../src/core/types';
import { FIGHTERS, getFighterById, getFighterCount } from '../src/characters/roster';

function frame(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0, left: false, right: false, jump: false, crouch: false, guard: false,
    light: false, heavy: false, special: false, ultimate: false, throwBtn: false, transformBtn: false,
    pause: false, justJump: false, justGuard: false, justLight: false, justHeavy: false,
    justSpecial: false, justUltimate: false, justThrow: false, justTransform: false,
    justPause: false, justDashLeft: false, justDashRight: false, ...overrides,
  };
}

const definitions: FighterComboDefinition[] = [
  { id: 'special', name: 'Signature', sequence: ['square', 'square', 'triangle'], action: 'special', windowFrames: 12, energyCost: 25 },
  { id: 'counter', name: 'Counter', sequence: ['back+circle+triangle'], action: 'counter', windowFrames: 8, energyCost: 10 },
  { id: 'ultimate', name: 'Ultimate', sequence: ['circle+triangle', 'square', 'triangle'], action: 'ultimate', windowFrames: 20, ultCost: 100 },
];

describe('ComboSystem — normalized character commands', () => {
  it('recognizes successive button sequences inside the timing window', () => {
    const system = new ComboSystem();
    expect(system.update(definitions, frame({ justLight: true }), 1, 100, 100).matched).toBe(false);
    expect(system.update(definitions, frame({ justLight: true }), 1, 100, 100).matched).toBe(false);
    const result = system.update(definitions, frame({ justHeavy: true }), 1, 100, 100);
    expect(result.action).toBe('special');
    expect(result.combo?.id).toBe('special');
  });

  it('recognizes simultaneous face buttons and directional chords', () => {
    const system = new ComboSystem();
    const result = system.update(definitions, frame({ moveX: -1, justGuard: true, justHeavy: true }), 1, 100, 0);
    expect(result.action).toBe('counter');
  });

  it('blocks a command when its character resource requirement is not met', () => {
    const system = new ComboSystem();
    system.update(definitions, frame({ justLight: true }), 1, 0, 0);
    system.update(definitions, frame({ justLight: true }), 1, 0, 0);
    const result = system.update(definitions, frame({ justHeavy: true }), 1, 0, 0);
    expect(result.matched).toBe(true);
    expect(result.blocked).toBe(true);
    expect(result.action).toBeNull();
  });


  it('resolves all four authored special routes to their own move variant', () => {
    const fighter = getFighterById('akira');
    const specials = fighter.commandProfile!.combos.filter((combo) => combo.action === 'special');
    expect(specials).toHaveLength(4);

    for (const special of specials) {
      const system = new ComboSystem();
      let resolution = system.update([special], frame(), 1, 100, 100);
      for (let step = 0; step < special.sequence.length; step += 1) {
        const token = special.sequence[step];
        const parts = token.split('+');
        resolution = system.update([special], frame({
          moveX: parts.includes('forward') ? 1 : parts.includes('back') ? -1 : 0,
          crouch: parts.includes('down'),
          justLight: parts.includes('square'),
          justHeavy: parts.includes('triangle'),
          justGuard: parts.includes('circle'),
          justJump: parts.includes('cross'),
        }), 1, 100, 100);
        if (step < special.sequence.length - 1) expect(resolution.pending).toBe(true);
      }
      expect(resolution.action).toBe('special');
      expect(resolution.combo?.specialVariant).toBe(special.specialVariant);
    }
  });

  it('uses distinct character command profiles across the registered roster', () => {
    expect(FIGHTERS).toHaveLength(getFighterCount());
    expect(getFighterCount()).toBeGreaterThanOrEqual(44);
    const profiles = FIGHTERS.map((fighter) => fighter.commandProfile);
    expect(profiles.every((profile) => (profile?.combos.length ?? 0) >= 5)).toBe(true);
    const signatureSequences = new Set(profiles.map((profile) => profile!.combos[0].sequence.join(',')));
    expect(signatureSequences.size).toBeGreaterThan(1);
    for (const fighter of FIGHTERS) {
      expect(fighter.commandProfile?.combos.some((combo) => combo.action === 'ultimate')).toBe(true);
      expect(fighter.commandProfile?.combos.some((combo) => combo.action === 'counter')).toBe(true);
      expect(fighter.commandProfile?.combos.some((combo) => combo.action === 'permutation')).toBe(true);
    }
  });
});
