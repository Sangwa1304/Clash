import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { ANIM_ORDER, ANIM_TRACKS, GRID_COLS, GRID_ROWS, getPoseForFrame } from '../src/animations/chibiPose';
import { SpritesheetBank, drawChibiCharacter } from '../src/animations/spritesheetGenerator';
import { AudioEngine } from '../src/audio/AudioEngine';
import { FIGHTER_ASSET_LIST, FIGHTER_ASSET_REGISTRY } from '../src/assets/fighterAssetsRegistry';
import { FIGHTERS as AUTHORED_FIGHTERS } from '../src/characters/fighter-roster';
import { FIGHTERS as ALL_FIGHTERS, getFighterById } from '../src/characters/roster';
import { FIGHTER_VISUAL_SPECS } from '../src/characters/visual-profiles';
import { CombatEngine, CombatEvents } from '../src/combat/CombatEngine';
import { AnimationState, InputState } from '../src/core/types';
import { VFXSystem } from '../src/effects/VFXSystem';

function createMockCanvas2dContext(): CanvasRenderingContext2D {
  const noop = () => {};
  const gradStub = { addColorStop: noop };
  const target: Record<string, unknown> = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineJoin: 'round',
    lineCap: 'round',
    globalAlpha: 1,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    scale: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    quadraticCurveTo: noop,
    bezierCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    createRadialGradient: () => gradStub,
    createLinearGradient: () => gradStub,
  };
  return target as unknown as CanvasRenderingContext2D;
}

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

describe('Fighter Visual Assets, Animations & VFX Coverage (44 Authored / 67 Total)', () => {
  it('assigns explicit bespoke 3D figurine visualProfile and VFX configs to all 67 playable fighters', () => {
    expect(AUTHORED_FIGHTERS.length).toBe(44);
    expect(ALL_FIGHTERS.length).toBe(67);

    for (const fighter of ALL_FIGHTERS) {
      expect(FIGHTER_VISUAL_SPECS[fighter.id], `${fighter.id} missing explicit FIGHTER_VISUAL_SPECS entry`).toBeDefined();
      expect(fighter.visualProfile, `${fighter.id} missing visualProfile`).toBeDefined();
      expect(fighter.visualProfile?.figurineFinish, `${fighter.id} missing figurineFinish`).toBeTruthy();
      expect(fighter.visualProfile?.stanceStyle).toBeTruthy();
      expect(fighter.visualProfile?.vfx.theme).toBeTruthy();
      expect(fighter.visualProfile?.vfx.projectileStyle).toBeTruthy();
      expect(fighter.visualProfile?.vfx.slashStyle).toBeTruthy();
    }
  });

  it('guarantees unique visual identities (no accidental clones) across all 67 playable fighters', () => {
    const signatures = new Set<string>();
    for (const def of ALL_FIGHTERS) {
      const f = getFighterById(def.id);
      const vp = f.visualProfile!;
      const sig = [
        vp.bodyBuild,
        vp.outfitStyle,
        vp.hairVariant,
        vp.faceMark,
        vp.weaponVariant,
        vp.headgear ?? 'none',
        vp.figurineFinish ?? 'satin_action',
        f.palette.primary,
        f.palette.hair,
      ].join('|');
      expect(signatures.has(sig), `Duplicate visual signature for ${f.id}: ${sig}`).toBe(false);
      signatures.add(sig);

      if (f.transformation) {
        expect(vp.transformed, `${f.id} has transformation but no transformed visual override`).toBeDefined();
      }
    }
  });

  it('maintains synchronized per-fighter directories and 176 JSON asset files on disk', () => {
    expect(FIGHTER_ASSET_LIST.length).toBe(44);
    const allStates: AnimationState[] = ANIM_ORDER.map((a) => a.state);
    expect(allStates).toContain('walk_back');
    expect(allStates).toContain('medium');
    expect(allStates).toContain('transform_end');

    const totalSlots = ANIM_ORDER.reduce((sum, item) => sum + item.frames, 0);
    expect(totalSlots).toBeLessThanOrEqual(GRID_COLS * GRID_ROWS);

    for (const entry of FIGHTER_ASSET_LIST) {
      const root = path.resolve(process.cwd(), entry.paths.rootDir);
      expect(fs.existsSync(root), `Missing directory ${root}`).toBe(true);

      const meta = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.paths.metadataFile), 'utf8'));
      const spriteSpec = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.paths.spriteSpecFile), 'utf8'));
      const anims = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.paths.animationsFile), 'utf8'));
      const vfx = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), entry.paths.vfxProfileFile), 'utf8'));

      expect(meta.id).toBe(entry.id);
      expect(meta.status.sprites).toBe('complete');
      expect(spriteSpec.atlasGrid.cols).toBe(GRID_COLS);
      expect(spriteSpec.atlasGrid.rows).toBe(GRID_ROWS);
      expect(spriteSpec.anchorNormalized).toEqual([0.5, 0.91]);
      expect(anims.totalStates).toBe(ANIM_ORDER.length);
      expect(anims.totalFrames).toBe(totalSlots);
      expect(vfx.vfx.theme).toBe(FIGHTER_ASSET_REGISTRY[entry.id].vfx.vfx.theme);
    }
  });

  it('produces stance-differentiated smooth poses across all 23 animation states', () => {
    const idleFrames = ANIM_TRACKS.idle.frameCount;
    const martialIdle = getPoseForFrame('idle', 0, idleFrames, 'martial');
    const telekineticIdle = getPoseForFrame('idle', 0, idleFrames, 'telekinetic');
    const gunslingerIdle = getPoseForFrame('idle', 0, idleFrames, 'gunslinger');
    const iaijutsuIdle = getPoseForFrame('idle', 0, idleFrames, 'iaijutsu');

    expect(telekineticIdle.bodyY).toBeGreaterThan(martialIdle.bodyY);
    expect(gunslingerIdle.frontArmAngle).not.toBeCloseTo(martialIdle.frontArmAngle);
    expect(iaijutsuIdle.torsoTilt).toBeGreaterThan(martialIdle.torsoTilt);

    for (const track of ANIM_ORDER) {
      expect(ANIM_TRACKS[track.state]).toBeDefined();
      for (let f = 0; f < track.frames; f++) {
        const pose = getPoseForFrame(track.state, f, track.frames, 'swordsman');
        expect(Number.isFinite(pose.torsoTilt)).toBe(true);
        expect(Number.isFinite(pose.frontArmAngle)).toBe(true);
      }
    }
  });

  it('renders 3D chibi base and transformed poses cleanly for all 67 playable fighters', () => {
    const ctx = createMockCanvas2dContext();
    const idleFrames = ANIM_TRACKS.idle.frameCount;
    const specialFrames = ANIM_TRACKS.special.frameCount;
    for (const def of ALL_FIGHTERS) {
      const fighter = getFighterById(def.id);
      const stance = fighter.visualProfile!.stanceStyle;
      const idlePose = getPoseForFrame('idle', 0, idleFrames, stance);
      const specialPose = getPoseForFrame('special', Math.floor(specialFrames / 2), specialFrames, stance);
      expect(() => drawChibiCharacter(ctx, fighter, idlePose, 168, false)).not.toThrow();
      expect(() => drawChibiCharacter(ctx, fighter, specialPose, 168, Boolean(fighter.transformation))).not.toThrow();
    }
  });

  it('integrates transformed sheet swapping, walk_back/medium states, and themed VFX in CombatEngine', () => {
    const scene = new THREE.Scene();
    const baseTex = new THREE.Texture();
    const tfTex = new THREE.Texture();
    const getSheetSpy = vi.fn((_f, _cell, transformed = false) => ({
      texture: transformed ? tfTex : baseTex,
      cellSize: 128,
      portraitUrl: '',
      isExternal: false,
    }));
    const mockBank = { getSpritesheet: getSheetSpy } as unknown as SpritesheetBank;
    const vfx = new VFXSystem(scene);
    const audio = new AudioEngine();
    const slashSpy = vi.spyOn(vfx, 'spawnSlashArc');
    const burstSpy = vi.spyOn(vfx, 'spawnThemedBurst');
    const victorySpy = vi.spyOn(vfx, 'spawnVictoryVFX');

    const events: CombatEvents = {
      onHudUpdate: vi.fn(),
      onAnnouncement: vi.fn(),
      onRoundEnd: vi.fn(),
      onMatchEnd: vi.fn(),
      onDamageNumber: vi.fn(),
      onRumble: vi.fn(),
    };

    const engine = new CombatEngine(scene, mockBank, vfx, audio, events);
    const ichigo = { ...getFighterById('ichigo'), commandProfile: undefined };
    const naruto = { ...getFighterById('naruto'), commandProfile: undefined };

    engine.startMatch(ichigo, naruto, 'training', 128, 2, 99);
    const p1 = engine.actors![0];
    const p2 = engine.actors![1];
    const setTexSpy = vi.spyOn(p1.animator, 'setTexture');

    // Walk backward -> walk_back animation state
    p1.x = -1;
    p2.x = 1;
    p1.facing = 1;
    engine.update(1 / 60 + 1e-6, emptyInput({ moveX: -0.4, left: true }), emptyInput());
    expect(p1.state).toBe('walk_back');

    // Light melee triggers fighter slashStyle ('crescent' for Ichigo)
    p1.vx = 0;
    engine.update(1 / 60 + 1e-6, emptyInput({ light: true, justLight: true }), emptyInput());
    for (let i = 0; i < ichigo.moves.light.startup + 2; i++) {
      engine.update(1 / 60 + 1e-6, emptyInput(), emptyInput());
    }
    expect(slashSpy).toHaveBeenCalledWith(
      expect.any(Number),
      expect.any(Number),
      1,
      ichigo.palette.hexAccent,
      1.05,
      'crescent'
    );

    // Transformation triggers transformed spritesheet swap and themed burst, then reverts to base + transform_end
    p1.activeMove = null;
    p1.state = 'idle';
    p1.energy = 100;
    engine.update(1 / 60 + 1e-6, emptyInput({ justTransform: true, transformBtn: true }), emptyInput());
    expect(p1.transformed).toBe(true);
    expect(getSheetSpy).toHaveBeenCalledWith(ichigo, 128, true);
    expect(setTexSpy).toHaveBeenCalledWith(tfTex);
    expect(burstSpy).toHaveBeenCalled();

    p1.transformFrames = 1;
    p1.activeMove = null;
    p1.state = 'idle';
    engine.update(1 / 60 + 1e-6, emptyInput(), emptyInput());
    expect(p1.transformed).toBe(false);
    expect(setTexSpy).toHaveBeenCalledWith(baseTex);
    expect(p1.state).toBe('transform_end');

    // Victory triggers themed victory VFX
    engine.startMatch(ichigo, naruto, 'quick', 128, 1, 99);
    for (let i = 0; i < 95; i++) engine.update(1 / 60 + 1e-6, emptyInput(), emptyInput());
    engine.actors![0].x = -0.6;
    engine.actors![1].x = 0.6;
    engine.actors![1].hp = 3;
    engine.update(1 / 60 + 1e-6, emptyInput({ heavy: true, justHeavy: true }), emptyInput());
    for (let i = 0; i < 20; i++) engine.update(1 / 60 + 1e-6, emptyInput(), emptyInput());
    expect(victorySpy).toHaveBeenCalled();

    engine.dispose();
    vfx.dispose();
  });
});
