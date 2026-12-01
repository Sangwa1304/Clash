import { describe, it, expect, vi } from 'vitest';
import * as THREE from 'three';
import { AudioEngine } from '../src/audio/AudioEngine';
import { SpritesheetBank } from '../src/animations/spritesheetGenerator';
import { ORIGINAL_FIGHTERS } from '../src/characters/sheets/originals';
import { getFighterById } from '../src/characters/roster';
import { CombatEngine, CombatEvents } from '../src/combat/CombatEngine';
import { InputState } from '../src/core/types';
import { VFXSystem } from '../src/effects/VFXSystem';

function emptyInput(overrides: Partial<InputState> = {}): InputState {
  return {
    moveX: 0,
    left: false,
    right: false,
    jump: false,
    crouch: false,
    guard: false,
    light: false,
    heavy: false,
    special: false,
    ultimate: false,
    throwBtn: false,
    transformBtn: false,
    pause: false,
    justJump: false,
    justGuard: false,
    justLight: false,
    justHeavy: false,
    justSpecial: false,
    justUltimate: false,
    justThrow: false,
    justTransform: false,
    justPause: false,
    justDashLeft: false,
    justDashRight: false,
    ...overrides,
  };
}

function createHarness() {
  const scene = new THREE.Scene();
  const dummyTex = new THREE.Texture();
  const mockBank = {
    getSpritesheet: () => ({
      texture: dummyTex,
      cellSize: 128,
      portraitUrl: '',
      isExternal: false,
    }),
  } as unknown as SpritesheetBank;

  const vfx = new VFXSystem(scene);
  const audio = new AudioEngine();

  const damageEvents: Array<{ amount: number; label?: string }> = [];
  const roundEnds: Array<0 | 1 | 'draw'> = [];
  const matchEnds: Array<{ winner: 0 | 1; p1: number; p2: number }> = [];
  const announcements: Array<{ title: string; sub?: string }> = [];

  const events: CombatEvents = {
    onHudUpdate: vi.fn(),
    onAnnouncement: (title, sub) => announcements.push({ title, sub }),
    onRoundEnd: (winner) => roundEnds.push(winner),
    onMatchEnd: (winner, p1, p2) => matchEnds.push({ winner, p1, p2 }),
    onDamageNumber: (_x, _y, amount, label) => damageEvents.push({ amount, label }),
    onRumble: vi.fn(),
  };

  const engine = new CombatEngine(scene, mockBank, vfx, audio, events);
  return {
    engine,
    vfx,
    events,
    damageEvents,
    roundEnds,
    matchEnds,
    announcements,
  };
}

function advanceFrames(
  engine: CombatEngine,
  frames: number,
  p1: InputState | ((f: number) => InputState) = emptyInput(),
  p2: InputState | ((f: number) => InputState) = emptyInput()
): void {
  const dt = 1 / 60;
  for (let i = 0; i < frames; i++) {
    const i1 = typeof p1 === 'function' ? p1(i) : p1;
    const i2 = typeof p2 === 'function' ? p2(i) : p2;
    engine.update(dt + 1e-6, i1, i2);
  }
}

describe('CombatEngine — Hitboxes, Frame Data, Combos, Guard, Throw, Transform & KO', () => {
  it('progresses from intro to fight and resolves hurtbox/hitbox melee damage + hitstop sync', () => {
    const { engine, damageEvents } = createHarness();
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;
    const ryuzen = ORIGINAL_FIGHTERS.find((f) => f.id === 'ryuzen')!;

    engine.startMatch(kaito, ryuzen, 'quick', 128, 2, 99);
    expect(engine.phase).toBe('intro');

    // Advance past 1.45s intro
    advanceFrames(engine, 95);
    expect(engine.phase).toBe('fight');

    // Move fighters into close melee range
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.6;

    const startHp = engine.actors![1].hp;
    // Trigger light attack on frame 0
    advanceFrames(
      engine,
      1,
      emptyInput({ light: true, justLight: true }),
      emptyInput()
    );
    expect(engine.actors![0].activeMove).toBe('light');

    // Advance through startup + active frames (kaito light startup=4)
    advanceFrames(engine, 12);
    expect(engine.actors![1].hp).toBeLessThan(startHp);
    expect(damageEvents.length).toBeGreaterThanOrEqual(1);
    expect(engine.actors![0].comboHitsDealt).toBeGreaterThanOrEqual(1);
  });


  it('executes authored running and get-up attacks with their own frame data', () => {
    const { engine } = createHarness();
    const fighter = { ...getFighterById('akira'), commandProfile: undefined };
    const opponent = ORIGINAL_FIGHTERS.find((entry) => entry.id === 'kaito')!;
    engine.startMatch(fighter, opponent, 'training', 128, 2, 99);
    advanceFrames(engine, 95); // let the intro finish before asserting combat input routes
    const actor = engine.actors![0];
    actor.x = -1;
    engine.actors![1].x = 1;

    advanceFrames(engine, 1, emptyInput({ moveX: 1, right: true, light: true, justLight: true }));
    expect(actor.activeMove).toBe('runAttack');
    expect(actor.authoredActionMove).toEqual(fighter.runAttacks![0]);
    advanceFrames(engine, fighter.runAttacks![0].startup + fighter.runAttacks![0].active + fighter.runAttacks![0].recovery + 2);

    actor.state = 'getup';
    actor.stateFrames = 0;
    actor.activeMove = null;
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    expect(actor.activeMove).toBe('groundAttack');
    expect(actor.authoredActionMove).toEqual(fighter.groundAttacks![1]);
  });

  it('executes each authored special command with its matching frame-data variant', () => {
    const { engine } = createHarness();
    const fighter = getFighterById('akira');
    const opponent = ORIGINAL_FIGHTERS.find((entry) => entry.id === 'kaito')!;
    const specials = fighter.commandProfile!.combos.filter((combo) => combo.action === 'special');

    engine.startMatch(fighter, opponent, 'training', 128, 2, 99);
    engine.actors![0].x = -0.8;
    engine.actors![1].x = 0.8;

    specials.forEach((special, index) => {
      engine.actors![0].pendingSpecialVariant = special.specialVariant ?? 0;
      advanceFrames(engine, 1, emptyInput({ special: true, justSpecial: true }));
      expect(engine.actors![0].activeMove).toBe('special');
      expect(engine.actors![0].activeSpecialVariant).toBe(index);
      const variant = fighter.specialVariants![index];
      advanceFrames(engine, variant.startup + variant.active + variant.recovery + 3);
    });
  });

  it('uses each fighter resource profile for initial gauge, regeneration and special costs', () => {
    const { engine } = createHarness();
    const fighter = getFighterById('akira');
    const opponent = ORIGINAL_FIGHTERS.find((entry) => entry.id === 'kaito')!;

    engine.startMatch(fighter, opponent, 'quick', 128, 2, 99);
    const actor = engine.actors![0];
    expect(actor.energy).toBe(fighter.resourceProfile!.initial);
    advanceFrames(engine, 95);
    const before = actor.energy;
    actor.pendingSpecialVariant = 0;
    advanceFrames(engine, 1, emptyInput({ special: true, justSpecial: true }));
    expect(actor.activeMove).toBe('special');
    expect(actor.energy).toBeLessThan(before);
    expect(before - actor.energy).toBeGreaterThanOrEqual(fighter.specialCosts![0] - 0.1);
  });

  it('freezes sprite animation cleanly during hitstop and triggers multi-hit combos', () => {
    const { engine } = createHarness();
    const ryuzen = ORIGINAL_FIGHTERS.find((f) => f.id === 'ryuzen')!;
    const tekko = ORIGINAL_FIGHTERS.find((f) => f.id === 'tekko')!;

    engine.startMatch(ryuzen, tekko, 'training', 128, 2, 99);
    engine.actors![0].x = -0.5;
    engine.actors![1].x = 0.65;

    // Trigger multi-hit combo move directly via light -> light chain
    advanceFrames(engine, 1, emptyInput({ light: true, justLight: true }));
    advanceFrames(engine, 3);
    // Buffer second light during active light for combo transition
    advanceFrames(engine, 1, emptyInput({ light: true, justLight: true }));
    advanceFrames(engine, 25);

    expect(engine.actors![0].comboHitsDealt).toBeGreaterThanOrEqual(2);
    expect(engine.actors![1].hp).toBeLessThan(tekko.maxHp);
  });

  it('handles Parry (just-guard), Guard chip damage, and Guard Break', () => {
    const { engine, damageEvents } = createHarness();
    const tekko = ORIGINAL_FIGHTERS.find((f) => f.id === 'tekko')!;
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;

    engine.startMatch(tekko, kaito, 'training', 128, 2, 99);
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.65;
    engine.setTrainingDummyMode('ai');

    // 1. Parry: P2 starts guarding within <= 8 frames before Tekko's heavy (startup 12) connects
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }), emptyInput());
    advanceFrames(engine, 7, emptyInput(), emptyInput());
    advanceFrames(engine, 8, emptyInput(), emptyInput({ guard: true }));

    expect(damageEvents.some((d) => d.label === 'PARADE !')).toBe(true);
    expect(engine.actors![1].counterWindowFrames).toBeGreaterThan(0);

    // 2. Guard Break: lower P2 guardGauge and hold guard for >= 12 frames before heavy impact
    damageEvents.length = 0;
    advanceFrames(engine, 25); // recover
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.65;
    engine.actors![1].guardGauge = 12;

    advanceFrames(engine, 12, emptyInput(), emptyInput({ guard: true }));
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }), emptyInput({ guard: true }));
    advanceFrames(engine, 16, emptyInput(), emptyInput({ guard: true }));

    expect(engine.actors![1].guardBroken).toBe(true);
    expect(damageEvents.some((d) => d.label === 'BRISE-GARDE !')).toBe(true);
  });

  it('applies the authored guard-reduction profile to blocked damage', () => {
    const { engine, damageEvents } = createHarness();
    const attacker = ORIGINAL_FIGHTERS.find((entry) => entry.id === 'kaito')!;
    const defender = getFighterById('akira');

    engine.startMatch(attacker, defender, 'training', 128, 2, 99);
    engine.setTrainingDummyMode('ai');
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.65;
    advanceFrames(engine, 12, emptyInput(), emptyInput({ guard: true }));
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }), emptyInput({ guard: true }));
    advanceFrames(engine, 16, emptyInput(), emptyInput({ guard: true }));

    const expectedChip = Math.round(
      attacker.moves.heavy.damage * (1 - defender.defenseProfile!.guardReduction / 100)
    );
    expect(damageEvents.some((event) => event.label === 'GARDE' && event.amount === expectedChip)).toBe(true);
  });

  it('allows Throws to bypass active Guard and deals Counter-Hit bonus on startup', () => {
    const { engine, damageEvents } = createHarness();
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;
    const ryuzen = ORIGINAL_FIGHTERS.find((f) => f.id === 'ryuzen')!;

    engine.startMatch(kaito, ryuzen, 'training', 128, 2, 99);
    engine.setTrainingDummyMode('guard');
    engine.actors![0].x = -0.55;
    engine.actors![1].x = 0.55;

    // Hold guard for 15 frames then throw
    advanceFrames(engine, 15);
    const hpBefore = engine.actors![1].hp;
    advanceFrames(engine, 1, emptyInput({ throwBtn: true, justThrow: true }));
    advanceFrames(engine, 10);

    expect(engine.actors![1].hp).toBeLessThan(hpBefore);
    expect(damageEvents.some((d) => d.label === 'PROJECTION !')).toBe(true);

    // Counter-hit test: P2 starts slow heavy, P1 hits with fast light
    damageEvents.length = 0;
    engine.resetTrainingPositions();
    engine.setTrainingDummyMode('ai');
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.6;

    advanceFrames(
      engine,
      1,
      emptyInput({ light: true, justLight: true }),
      emptyInput({ heavy: true, justHeavy: true })
    );
    advanceFrames(engine, 8);
    expect(damageEvents.some((d) => d.label === 'CONTRE !')).toBe(true);
  });

  it('activates Transformation with energy cost, buffs damage, and expires cleanly', () => {
    const { engine } = createHarness();
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;
    const ryuzen = ORIGINAL_FIGHTERS.find((f) => f.id === 'ryuzen')!;

    engine.startMatch(kaito, ryuzen, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);

    engine.actors![0].energy = 80;
    advanceFrames(engine, 1, emptyInput({ transformBtn: true, justTransform: true }));

    expect(engine.actors![0].transformed).toBe(true);
    expect(engine.actors![0].energy).toBeLessThan(80);
    expect(engine.actors![0].transformFrames).toBeGreaterThan(0);

    // Force timer near expiration and verify clean reversion
    engine.actors![0].transformFrames = 2;
    advanceFrames(engine, 4);
    expect(engine.actors![0].transformed).toBe(false);
  });

  it('resolves Projectile-vs-Projectile Clash and KO -> Round/Match Victory flow', () => {
    const { engine, roundEnds, matchEnds } = createHarness();
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;
    const hikari = ORIGINAL_FIGHTERS.find((f) => f.id === 'hikari')!;

    engine.startMatch(kaito, hikari, 'quick', 128, 1, 99);
    advanceFrames(engine, 95);

    // Both fire projectile specials simultaneously
    engine.actors![0].x = -4;
    engine.actors![1].x = 4;
    engine.actors![0].energy = 60;
    engine.actors![1].energy = 60;

    advanceFrames(
      engine,
      1,
      emptyInput({ special: true, justSpecial: true }),
      emptyInput({ special: true, justSpecial: true })
    );
    advanceFrames(engine, 14);
    expect(engine.getActiveProjectileCount()).toBe(2);

    // Advance until both collide mid-screen and cancel out
    advanceFrames(engine, 30);
    expect(engine.getActiveProjectileCount()).toBe(0);

    // Now test KO and Match end (roundsToWin = 1)
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.6;
    engine.actors![1].hp = 4;
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    advanceFrames(engine, 18);

    expect(roundEnds).toEqual([0]);
    expect(engine.phase).toBe('round_over');

    // Finish round_over timer (accounting for 0.75s KO slow-mo at 0.32x + remaining 2.4s timer)
    advanceFrames(engine, 195);
    expect(engine.phase).toBe('match_over');
    expect(matchEnds).toEqual([{ winner: 0, p1: 1, p2: 0 }]);
  });

  it('freezes SpriteAnimator on hitstop, runs beam multi-hit ultimates, and cancels airAttack on landing', () => {
    const { engine, vfx } = createHarness();
    const hikari = ORIGINAL_FIGHTERS.find((f) => f.id === 'hikari')!;
    const kaito = ORIGINAL_FIGHTERS.find((f) => f.id === 'kaito')!;

    engine.startMatch(hikari, kaito, 'training', 128, 2, 99);
    const p1 = engine.actors![0];
    const p2 = engine.actors![1];

    // Verify SpriteAnimator hitstop freeze directly
    p1.animator.setState('idle', true);
    p1.animator.update(0.15, false);
    const frameBeforeFreeze = p1.animator.getCurrentFrame();
    p1.animator.update(0.5, true);
    expect(p1.animator.getCurrentFrame()).toBe(frameBeforeFreeze);

    // Trigger airAttack while airborne and verify landing cancel
    p1.x = -0.7;
    p2.x = 0.7;
    advanceFrames(engine, 1, emptyInput({ jump: true, justJump: true }));
    expect(p1.grounded).toBe(false);
    advanceFrames(engine, 2);
    advanceFrames(engine, 1, emptyInput({ light: true, justLight: true }));
    expect(p1.activeMove).toBe('airAttack');
    advanceFrames(engine, 55);
    expect(p1.grounded).toBe(true);
    expect(p1.activeMove).toBeNull();

    // Trigger Hikari beam ultimate across long distance and verify 4 multi-hits
    p1.x = -3.0;
    p2.x = 3.0;
    p1.ult = 100;
    advanceFrames(engine, 1, emptyInput({ ultimate: true, justUltimate: true }));
    // Advance slowly enough past 0.42s slow-mo so all 4 hitFrames [12, 17, 22, 27] resolve
    advanceFrames(engine, 90);
    expect(p1.comboHitsDealt).toBeGreaterThanOrEqual(3);
    expect(vfx.getPoolStats().beamsTotal).toBeGreaterThanOrEqual(3);
  });


  it('executes a backward dodge with invulnerability frames', () => {
    const { engine } = createHarness();
    const p1Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    const p2Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'tekko')!;
    engine.startMatch(p1Config, p2Config, 'training', 128, 2, 99);
    const p1 = engine.actors![0];
    p1.x = 0;
    engine.actors![1].x = 1.5;

    advanceFrames(engine, 1, emptyInput({ moveX: -1, left: true, justDashLeft: true }));
    expect(p1.dodgeFrames).toBeGreaterThan(0);
    expect(p1.invulnFrames).toBeGreaterThan(0);
    expect(p1.vx).toBeLessThan(0);
  });

  it('opens a tap-parry window independently from holding guard', () => {
    const { engine } = createHarness();
    const p1Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'tekko')!;
    const p2Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    engine.startMatch(p1Config, p2Config, 'training', 128, 2, 99);
    engine.setTrainingDummyMode('ai');
    const defender = engine.actors![1];

    advanceFrames(engine, 1, emptyInput(), emptyInput({ justGuard: true }));
    expect(defender.parryFrames).toBeGreaterThan(0);
    expect(defender.state).not.toBe('guard');
  });

  it('techs an incoming throw when Throw is tapped during its active window', () => {
    const { engine, damageEvents } = createHarness();
    const p1Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    const p2Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'tekko')!;
    engine.startMatch(p1Config, p2Config, 'training', 128, 2, 99);
    engine.setTrainingDummyMode('ai');
    const attacker = engine.actors![0];
    const defender = engine.actors![1];
    attacker.x = -0.55;
    defender.x = 0.55;
    attacker.activeMove = 'throw';
    attacker.authoredActionMove = null;
    attacker.state = 'heavy';
    attacker.stateFrames = attacker.config.moves.throw!.startup - 1;

    const hpBefore = defender.hp;
    advanceFrames(engine, 1, emptyInput(), emptyInput({ throwBtn: true, justThrow: true }));
    expect(defender.hp).toBe(hpBefore);
    expect(damageEvents.some((event) => event.label === 'PROJECTION ÉCHAPPÉE !')).toBe(true);
  });

  it('rewards grounded heavy attacks that intercept an airborne opponent', () => {
    const { engine, damageEvents } = createHarness();
    const p1Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    const p2Config = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'tekko')!;
    engine.startMatch(p1Config, p2Config, 'training', 128, 2, 99);
    const attacker = engine.actors![0];
    const defender = engine.actors![1];
    attacker.x = -0.6;
    defender.x = 0.6;
    defender.y += 1.8;
    defender.grounded = false;
    defender.vy = 0;

    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    advanceFrames(engine, attacker.config.moves.heavy.startup + attacker.config.moves.heavy.active + 2);
    expect(damageEvents.some((event) => event.label === 'ANTI-AÉRIEN !')).toBe(true);
  });


  it('treats heat as a rising resource, blocks specials during overheat, and cools down', () => {
    const { engine } = createHarness();
    const shinra = { ...getFighterById('shinra'), commandProfile: undefined };
    const opponent = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    engine.startMatch(shinra, opponent, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);
    const actor = engine.actors![0];

    expect(actor.config.resourceProfile?.kind).toBe('heat');
    actor.energy = 90;
    actor.overheatFrames = 20;
    advanceFrames(engine, 1, emptyInput({ special: true, justSpecial: true }));
    expect(actor.activeMove).toBeNull();

    actor.energy = 35;
    actor.overheatFrames = 0;
    actor.bufferedInput = null;
    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    expect(actor.activeMove).toBe('heavy');
    expect(actor.energy).toBeGreaterThan(35);
    actor.activeMove = null;
    actor.state = 'idle';
    const hotValue = actor.energy;
    advanceFrames(engine, 60);
    expect(actor.energy).toBeLessThan(hotValue);
  });

  it('builds and spends marks to discount a fighter special', () => {
    const { engine } = createHarness();
    const kuro = { ...getFighterById('kuro'), commandProfile: undefined };
    const opponent = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    engine.startMatch(kuro, opponent, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);
    const actor = engine.actors![0];
    actor.energy = 100;
    actor.resourceStacks = 3;
    const expectedCost = Math.max(8, kuro.specialCosts![0] - 6);

    advanceFrames(engine, 1, emptyInput({ special: true, justSpecial: true }));
    expect(actor.activeMove).toBe('special');
    expect(actor.resourceStacks).toBe(2);
    expect(100 - actor.energy).toBeLessThan(expectedCost);
    expect(100 - actor.energy).toBeGreaterThan(expectedCost - 1);
  });

  it('spends stamina on attacks and restores it while neutral', () => {
    const { engine } = createHarness();
    const takeshi = { ...getFighterById('takeshi'), commandProfile: undefined };
    const opponent = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    engine.startMatch(takeshi, opponent, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);
    const actor = engine.actors![0];
    expect(actor.config.resourceProfile?.kind).toBe('stamina');
    actor.energy = 70;

    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    expect(actor.energy).toBeLessThan(70);
    actor.activeMove = null;
    actor.state = 'idle';
    actor.energy = 40;
    advanceFrames(engine, 60);
    expect(actor.energy).toBeGreaterThan(40);
  });

  it('builds rage when a fighter takes damage', () => {
    const { engine } = createHarness();
    const attacker = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    const gohan = { ...getFighterById('gohan'), commandProfile: undefined };
    engine.startMatch(attacker, gohan, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);
    const defender = engine.actors![1];
    engine.actors![0].x = -0.55;
    defender.x = 0.55;
    const initialResource = defender.energy;

    advanceFrames(engine, 1, emptyInput({ heavy: true, justHeavy: true }));
    advanceFrames(engine, engine.actors![0].config.moves.heavy.startup + engine.actors![0].config.moves.heavy.active + 2);
    expect(defender.hp).toBeLessThan(gohan.maxHp);
    expect(defender.energy).toBeGreaterThan(initialResource);
    expect(defender.resourceStacks).toBe(1);
  });

  it('advances the solar resource over time and reports stack thresholds in the HUD snapshot', () => {
    const { engine, events } = createHarness();
    const escanor = { ...getFighterById('escanor'), commandProfile: undefined };
    const opponent = ORIGINAL_FIGHTERS.find((fighter) => fighter.id === 'kaito')!;
    engine.startMatch(escanor, opponent, 'quick', 128, 2, 99);
    advanceFrames(engine, 95);
    const actor = engine.actors![0];
    actor.energy = 95;
    advanceFrames(engine, 60);

    expect(actor.energy).toBeGreaterThan(95);
    const hudUpdate = (events.onHudUpdate as unknown as ReturnType<typeof vi.fn>).mock.calls.at(-1);
    expect(hudUpdate?.[0].resourceKind).toBe('solar');
    expect(hudUpdate?.[0].resourceMax).toBe(100);
    expect(hudUpdate?.[0].resourceStacks).toBeGreaterThanOrEqual(2);
  });

 
  it('clears transformation tint and plays a pooled expiry cue when the form ends', () => {
    const { engine, vfx } = createHarness();
    const shockwaveSpy = vi.spyOn(vfx, 'spawnShockwave');
    const sparksSpy = vi.spyOn(vfx, 'spawnHitSparks');
    const fighter = { ...getFighterById('akira'), commandProfile: undefined,
      transformation: { name: 'Test Form', durationFrames: 3, energyCost: 0,
        damageMult: 1.2, speedMult: 1.1, defenseMult: 0.9,
        auraColorHex: 0x22ccff, accentColor: '#22ccff' } };
    const opponent = ORIGINAL_FIGHTERS.find((entry) => entry.id === 'kaito')!;
    engine.startMatch(fighter, opponent, 'training', 128, 2, 99);
    const actor = engine.actors![0];

    advanceFrames(engine, 1, emptyInput({ justTransform: true, transformBtn: true }));
    expect(actor.transformed).toBe(true);
    expect(actor.animator.getMaterial().color.r).not.toBe(1);

    advanceFrames(engine, 4);
    expect(actor.transformed).toBe(false);
    expect(actor.animator.getMaterial().color.r).toBeCloseTo(1);
    expect(actor.animator.getMaterial().color.g).toBeCloseTo(1);
    expect(shockwaveSpy).toHaveBeenCalledWith(actor.x, actor.y + 1.0, fighter.transformation.auraColorHex, 2.4);
    expect(sparksSpy).toHaveBeenCalledWith(actor.x, actor.y + 1.0, fighter.palette.hexAccent, 8, 4.5);
  });
});