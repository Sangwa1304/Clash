import * as THREE from 'three';
import { SpriteAnimator, SpritesheetBank } from '../animations/spritesheetGenerator';
import { AudioEngine, SoundEffectId } from '../audio/AudioEngine';
import { inferWeaponCategory } from '../characters/registry';
import { ComboSystem } from './ComboSystem';
import {
  AnimationState,
  FighterConfig,
  FighterRuntimeSnapshot,
  GameMode,
  HitboxRect,
  InputState,
  MoveFrameData,
  MoveKey,
  ProjectileVisual,
  VfxTheme,
} from '../core/types';
import { VFXSystem } from '../effects/VFXSystem';
import {
  MatchStatePayload,
  NetCombatEvent,
  NetFighterSnapshot,
  NetProjectileSnapshot,
} from '../multiplayer/protocol';

export const GROUND_Y = -2.45;
export const ARENA_HALF_WIDTH = 9.0;
const FIXED_STEP = 1 / 60;

interface Projectile {
  active: boolean;
  ownerIdx: 0 | 1;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  guardDamage: number;
  knockbackX: number;
  knockbackY: number;
  hitstun: number;
  blockstun: number;
  life: number;
  colorHex: number;
  accentHex: number;
  vfxTheme: VfxTheme;
  projectileStyle: ProjectileVisual;
  trailTick: number;
  isUltimate: boolean;
}

export interface FighterActor {
  index: 0 | 1;
  config: FighterConfig;
  animator: SpriteAnimator;
  group: THREE.Group;
  spriteMesh: THREE.Mesh;
  shadowMesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  grounded: boolean;
  jumpsLeft: number;
  hp: number;
  energy: number;
  resourceStacks: number;
  overheatFrames: number;
  ult: number;
  guardGauge: number;
  guardBroken: boolean;
  transformed: boolean;
  transformFrames: number;
  roundsWon: number;
  state: AnimationState;
  stateFrames: number;
  activeMove: MoveKey | null;
  authoredActionMove: MoveFrameData | null;
  activeSpecialVariant: number;
  pendingSpecialVariant: number | null;
  triggeredHitSlots: Set<number>;
  moveConnected: boolean;
  comboBuffer: boolean;
  bufferedInput: { action: 'light' | 'heavy' | 'special' | 'ultimate' | 'throw' | 'transform' | 'jump'; ttl: number } | null;
  stunFrames: number;
  invulnFrames: number;
  guardFrames: number;
  counterWindowFrames: number;
  parryFrames: number;
  dodgeFrames: number;
  throwEscapeFrames: number;
  crouching: boolean;
  hitFlash: number;
  comboHitsReceived: number;
  comboHitsDealt: number;
  comboResetTimer: number;
  dashTimer: number;
  lastDashDir: number;
  lastTapTime: number;
  lastTapDir: number;
  stepTick: number;
}

export interface CombatEvents {
  onHudUpdate: (p1: FighterRuntimeSnapshot, p2: FighterRuntimeSnapshot, timer: number, round: number) => void;
  onAnnouncement: (text: string, subtext?: string) => void;
  onRoundEnd: (winnerIdx: 0 | 1 | 'draw') => void;
  onMatchEnd: (winnerIdx: 0 | 1, p1Rounds: number, p2Rounds: number) => void;
  onDamageNumber: (x: number, y: number, amount: number, label?: string) => void;
  onRumble: (intensity: number, durationMs: number) => void;
}

const MOVE_TO_ANIM: Record<MoveKey, AnimationState> = {
  light: 'light',
  heavy: 'heavy',
  combo: 'combo',
  special: 'special',
  ultimate: 'ultimate',
  throw: 'heavy',
  airAttack: 'light',
  runAttack: 'combo',
  groundAttack: 'heavy',
};

export class CombatEngine {
  private readonly scene: THREE.Scene;
  private readonly bank: SpritesheetBank;
  private readonly vfx: VFXSystem;
  private readonly audio: AudioEngine;
  private readonly events: CombatEvents;
  private readonly comboSystems: [ComboSystem, ComboSystem] = [new ComboSystem(), new ComboSystem()];

  public actors: [FighterActor, FighterActor] | null = null;
  private projectilePool: Projectile[] = [];
  private readonly sharedProjGeos: Record<ProjectileVisual, THREE.BufferGeometry> = {
    energy_orb: new THREE.CircleGeometry(1, 18),
    crescent_wave: new THREE.RingGeometry(0.45, 1.0, 18, 1, -1.0, 2.0),
    kunai_shard: new THREE.PlaneGeometry(1.75, 0.45),
    fireball: new THREE.CircleGeometry(1.12, 16),
    bullet_tracer: new THREE.PlaneGeometry(2.1, 0.34),
    petal_storm: new THREE.CircleGeometry(0.82, 5),
    spatial_cube: new THREE.PlaneGeometry(1.35, 1.35),
  };
  private debugGroup = new THREE.Group();
  private showHitboxes = false;
  private activeCellSize = 192;

  private mode: GameMode = 'quick';
  private round = 1;
  private roundsToWin = 2;
  private roundTimeMax = 99;
  private roundTimer = 99;
  private secondAccum = 0;

  private accumulator = 0;
  private hitstopFrames = 0;
  private slowMoTimer = 0;
  private slowMoFactor = 1;
  private announcementFrames = 0;

  public phase: 'intro' | 'fight' | 'round_over' | 'match_over' | 'paused' = 'intro';
  private phaseTimer = 0;
  private trainingDummyMode: 'stand' | 'guard' | 'ai' = 'stand';
  private onlineViewerMode = false;
  private onlineLocalSlot: 0 | 1 = 0;
  private onlineMatchEndedEmitted = false;

  public cameraX = 0;
  public cameraZoom = 1;

  constructor(
    scene: THREE.Scene,
    bank: SpritesheetBank,
    vfx: VFXSystem,
    audio: AudioEngine,
    events: CombatEvents
  ) {
    this.scene = scene;
    this.bank = bank;
    this.vfx = vfx;
    this.audio = audio;
    this.events = events;
    this.scene.add(this.debugGroup);
    this.warmProjectilePool();
  }

  private warmProjectilePool(): void {
    for (let i = 0; i < 10; i++) {
      this.createProjectileSlot();
    }
  }

  private createProjectileSlot(): Projectile {
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(this.sharedProjGeos.energy_orb, mat);
    mesh.visible = false;
    mesh.position.z = 3.2;
    this.scene.add(mesh);
    const slot: Projectile = {
      active: false,
      ownerIdx: 0,
      mesh,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      radius: 0.34,
      damage: 15,
      guardDamage: 20,
      knockbackX: 5,
      knockbackY: 2.5,
      hitstun: 20,
      blockstun: 10,
      life: 0,
      colorHex: 0xffffff,
      accentHex: 0xffffff,
      vfxTheme: 'ki_flame',
      projectileStyle: 'energy_orb',
      trailTick: 0,
      isUltimate: false,
    };
    this.projectilePool.push(slot);
    return slot;
  }

  public setShowHitboxes(enabled: boolean): void {
    this.showHitboxes = enabled;
    this.debugGroup.visible = enabled;
  }

  public setTrainingDummyMode(mode: 'stand' | 'guard' | 'ai'): void {
    this.trainingDummyMode = mode;
  }

  public getTrainingDummyMode(): 'stand' | 'guard' | 'ai' {
    return this.trainingDummyMode;
  }

  public getActiveProjectileCount(): number {
    return this.projectilePool.filter((p) => p.active).length;
  }

  public startMatch(
    p1Config: FighterConfig,
    p2Config: FighterConfig,
    mode: GameMode,
    cellSize: number,
    roundsToWin: number,
    roundTime: number
  ): void {
    this.disposeActors();
    this.clearProjectiles();
    this.vfx.clear();

    this.activeCellSize = cellSize;
    this.mode = mode;
    this.onlineViewerMode = false;
    this.onlineMatchEndedEmitted = false;
    this.round = 1;
    this.roundsToWin = mode === 'training' ? 99 : roundsToWin;
    this.roundTimeMax = roundTime;
    this.roundTimer = roundTime;
    this.secondAccum = 0;
    this.hitstopFrames = 0;
    this.slowMoTimer = 0;
    this.slowMoFactor = 1;
    this.announcementFrames = 0;
    this.cameraX = 0;
    this.cameraZoom = 1;

    const a1 = this.createActor(0, p1Config, -3.5, 1, cellSize);
    const a2 = this.createActor(1, p2Config, 3.5, -1, cellSize);
    this.actors = [a1, a2];
    this.comboSystems[0].reset();
    this.comboSystems[1].reset();

    this.startRound();
  }

  public resetTrainingPositions(): void {
    if (!this.actors) return;
    const [a1, a2] = this.actors;
    this.resetActorForRound(a1, -3.5, 1);
    this.resetActorForRound(a2, 3.5, -1);
    if ((a1.config.resourceProfile?.kind ?? 'resonance') === 'resonance') a1.energy = a1.config.resourceProfile?.max ?? 100;
    if ((a2.config.resourceProfile?.kind ?? 'resonance') === 'resonance') a2.energy = a2.config.resourceProfile?.max ?? 100;
    a1.ult = 100;
    a2.ult = 100;
    this.clearProjectiles();
    this.phase = 'fight';
    this.announce('ENTRAÎNEMENT', 'Réinitialisé', 60);
  }

  private createActor(
    index: 0 | 1,
    config: FighterConfig,
    x: number,
    facing: 1 | -1,
    cellSize: number
  ): FighterActor {
    const sheet = this.bank.getSpritesheet(config, cellSize);
    const animator = new SpriteAnimator(sheet.texture);
    const group = new THREE.Group();
    group.position.set(x, GROUND_Y, index === 0 ? 0.2 : 0.1);

    const spriteSize = 4.25;
    const geo = new THREE.PlaneGeometry(spriteSize, spriteSize);
    // Align feet cleanly to GROUND_Y (spritesheet groundY = 0.91 -> 0.5 - 0.09 = 0.41)
    geo.translate(0, spriteSize * 0.41, 0);
    const spriteMesh = new THREE.Mesh(geo, animator.getMaterial());
    spriteMesh.scale.x = facing;
    group.add(spriteMesh);

    const shadowGeo = new THREE.CircleGeometry(0.85, 24);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x05030d,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    const shadowMesh = new THREE.Mesh(shadowGeo, shadowMat);
    shadowMesh.scale.y = 0.22;
    shadowMesh.position.set(0, 0.02, -0.05);
    group.add(shadowMesh);

    this.scene.add(group);

    return {
      index,
      config,
      animator,
      group,
      spriteMesh,
      shadowMesh,
      x,
      y: GROUND_Y,
      vx: 0,
      vy: 0,
      facing,
      grounded: true,
      jumpsLeft: config.doubleJump ? 2 : 1,
      hp: config.maxHp,
      energy: this.mode === 'training' && (config.resourceProfile?.kind ?? 'resonance') === 'resonance' ? (config.resourceProfile?.max ?? 100) : (config.resourceProfile?.initial ?? 25),
      resourceStacks: 0,
      overheatFrames: 0,
      ult: this.mode === 'training' ? 100 : 0,
      guardGauge: 100,
      guardBroken: false,
      transformed: false,
      transformFrames: 0,
      roundsWon: 0,
      state: 'idle',
      stateFrames: 0,
      activeMove: null,
      authoredActionMove: null,
      activeSpecialVariant: 0,
      pendingSpecialVariant: null,
      triggeredHitSlots: new Set(),
      moveConnected: false,
      comboBuffer: false,
      bufferedInput: null,
      stunFrames: 0,
      invulnFrames: 0,
      guardFrames: 0,
      counterWindowFrames: 0,
      parryFrames: 0,
      dodgeFrames: 0,
      throwEscapeFrames: 0,
      crouching: false,
      hitFlash: 0,
      comboHitsReceived: 0,
      comboHitsDealt: 0,
      comboResetTimer: 0,
      dashTimer: 0,
      lastDashDir: 0,
      lastTapTime: 0,
      lastTapDir: 0,
      stepTick: 0,
    };
  }

  private resetActorForRound(a: FighterActor, x: number, facing: 1 | -1): void {
    a.x = x;
    a.y = GROUND_Y;
    a.vx = 0;
    a.vy = 0;
    a.facing = facing;
    a.grounded = true;
    a.jumpsLeft = a.config.doubleJump ? 2 : 1;
    a.hp = a.config.maxHp;
    a.resourceStacks = 0;
    a.overheatFrames = 0;
    a.guardGauge = 100;
    a.guardBroken = false;
    a.transformed = false;
    a.transformFrames = 0;
    a.state = 'idle';
    a.stateFrames = 0;
    a.activeMove = null;
    a.authoredActionMove = null;
    a.activeSpecialVariant = 0;
    a.pendingSpecialVariant = null;
    a.triggeredHitSlots.clear();
    a.moveConnected = false;
    a.comboBuffer = false;
    a.bufferedInput = null;
    a.stunFrames = 0;
    a.invulnFrames = 0;
    a.guardFrames = 0;
    a.counterWindowFrames = 0;
    a.parryFrames = 0;
    a.dodgeFrames = 0;
    a.throwEscapeFrames = 0;
    a.crouching = false;
    a.hitFlash = 0;
    a.comboHitsReceived = 0;
    a.comboHitsDealt = 0;
    a.comboResetTimer = 0;
    a.dashTimer = 0;
    a.animator.setTransformTint(null);
    const baseSheet = this.bank.getSpritesheet(a.config, this.activeCellSize, false);
    if (baseSheet?.texture && typeof baseSheet.texture.clone === 'function' && typeof a.animator.setTexture === 'function') {
      a.animator.setTexture(baseSheet.texture);
    }
    a.animator.setState('idle', true);
    a.group.position.set(a.x, a.y, a.index === 0 ? 0.2 : 0.1);
    a.spriteMesh.scale.x = a.facing;
  }

  private announce(title: string, sub = '', durationFrames = 0): void {
    this.announcementFrames = durationFrames;
    this.events.onAnnouncement(title, sub);
  }

  private startRound(): void {
    if (!this.actors) return;
    this.clearProjectiles();
    this.resetActorForRound(this.actors[0], -3.5, 1);
    this.resetActorForRound(this.actors[1], 3.5, -1);

    if (this.mode === 'training') {
      if ((this.actors[0].config.resourceProfile?.kind ?? 'resonance') === 'resonance') this.actors[0].energy = this.actors[0].config.resourceProfile?.max ?? 100;
      this.actors[0].ult = 100;
      this.phase = 'fight';
      this.announce('ENTRAÎNEMENT', 'Libre', 75);
    } else {
      this.roundTimer = this.roundTimeMax;
      this.secondAccum = 0;
      this.phase = 'intro';
      this.phaseTimer = 1.45;
      this.audio.playSfx('round_start');
      this.announce(`ROUND ${this.round}`, 'PRÉPAREZ-VOUS');
    }
    this.emitHud();
  }

  public setPaused(paused: boolean): void {
    if (paused && this.phase === 'fight') {
      this.phase = 'paused';
    } else if (!paused && this.phase === 'paused') {
      this.phase = 'fight';
    }
  }

  public update(rawDt: number, p1Input: InputState, p2Input: InputState): void {
    if (!this.actors || this.phase === 'paused') return;
    if (this.onlineViewerMode) {
      this.updateOnlineViewer(rawDt);
      return;
    }

    const clampedRaw = Math.min(0.05, Math.max(0, rawDt));
    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= clampedRaw;
      if (this.slowMoTimer <= 0) this.slowMoFactor = 1;
    }

    const dt = clampedRaw * this.slowMoFactor;
    this.accumulator += dt;

    while (this.accumulator >= FIXED_STEP) {
      this.fixedTick(p1Input, p2Input);
      this.accumulator -= FIXED_STEP;
    }

    // Freeze animation cleanly during hitstop; sync attack moves 1:1 to move frames
    const [a1, a2] = this.actors;
    const isHitstopFrozen = this.hitstopFrames > 0;
    this.syncActorAnimator(a1, dt, isHitstopFrozen);
    this.syncActorAnimator(a2, dt, isHitstopFrozen);

    const midX = THREE.MathUtils.clamp((a1.x + a2.x) * 0.5, -3.4, 3.4);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, midX, 1 - Math.exp(-8 * clampedRaw));

    const dist = Math.abs(a1.x - a2.x);
    const targetZoom = THREE.MathUtils.clamp(1.08 - dist * 0.015 + this.vfx.zoomBoost, 0.88, 1.24);
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, targetZoom, 1 - Math.exp(-7 * clampedRaw));

    if (this.showHitboxes) {
      this.renderDebugBoxes();
    }
  }

  private syncActorAnimator(a: FighterActor, dt: number, frozen: boolean): void {
    if (a.activeMove) {
      const move = this.getMoveData(a, a.activeMove);
      const total = move.startup + move.active + move.recovery;
      a.animator.syncToProgress(a.stateFrames / Math.max(1, total));
    } else {
      a.animator.update(dt, frozen);
    }
    a.animator.setHitFlash(a.hitFlash);
  }

  private getResourceKind(a: FighterActor): NonNullable<FighterConfig['resourceProfile']>['kind'] {
    return a.config.resourceProfile?.kind ?? 'resonance';
  }

  private gainEnergy(a: FighterActor, amount: number, source: 'hit' | 'guard' | 'damage' | 'passive' = 'hit'): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    const profile = a.config.resourceProfile;
    const max = profile?.max ?? 100;
    const kind = this.getResourceKind(a);
    const adjusted = source === 'damage' ? (profile?.onDamageTaken ?? amount) : amount;
    a.energy = Math.min(max, a.energy + adjusted);

    if ((kind === 'marks' || kind === 'rage') && (source === 'hit' || source === 'guard' || source === 'damage')) {
      a.resourceStacks = Math.min(profile?.maxStacks ?? 4, a.resourceStacks + 1);
    }
    if (kind === 'heat' && a.energy >= (profile?.overheatAt ?? 90)) {
      a.overheatFrames = Math.max(a.overheatFrames, 120);
    }
  }

  private getSpecialCost(a: FighterActor): number {
    const variant = a.pendingSpecialVariant ?? a.activeSpecialVariant;
    const baseCost = a.config.specialCosts?.[variant] ?? 25;
    if (this.getResourceKind(a) === 'marks' && a.resourceStacks > 0) {
      return Math.max(8, baseCost - a.resourceStacks * 2);
    }
    if (this.getResourceKind(a) === 'rage' && a.resourceStacks > 0) {
      return Math.max(8, baseCost - a.resourceStacks * 3);
    }
    if (this.getResourceKind(a) === 'solar' && a.energy >= (a.config.resourceProfile?.max ?? 100) * 0.9) {
      return Math.max(8, Math.round(baseCost * 0.8));
    }
    return baseCost;
  }

  private canUseSpecial(a: FighterActor): boolean {
    if (this.getResourceKind(a) === 'heat') {
      const profile = a.config.resourceProfile;
      return a.overheatFrames <= 0 && a.energy < (profile?.overheatAt ?? 90);
    }
    return a.energy >= this.getSpecialCost(a);
  }

  private spendResource(a: FighterActor, amount: number): void {
    if (this.getResourceKind(a) === 'heat') {
      this.gainEnergy(a, amount, 'hit');
      return;
    }
    a.energy = Math.max(0, a.energy - amount);
  }

  private updateResource(a: FighterActor): void {
    const profile = a.config.resourceProfile;
    const kind = this.getResourceKind(a);
    const regen = (profile?.regenPerSecond ?? 4) / 60;
    if (kind === 'heat') {
      a.energy = Math.max(0, a.energy - regen);
      if (a.overheatFrames > 0) {
        a.overheatFrames--;
        if (a.overheatFrames === 0 && a.energy > (profile?.overheatRelease ?? 40)) a.overheatFrames = 1;
      }
      if (a.energy <= (profile?.overheatRelease ?? 40)) a.overheatFrames = 0;
      else if (a.overheatFrames === 0 && a.energy >= (profile?.overheatAt ?? 90)) a.overheatFrames = 120;
      return;
    }
    if (kind === 'concentration' && a.activeMove) {
      a.energy = Math.max(0, a.energy - (profile?.onMove ?? 1) / 60);
      return;
    }
    if (kind === 'stamina' && a.activeMove) return;
    if (kind === 'charges' && a.dashTimer > 0) {
      this.gainEnergy(a, (profile?.onMove ?? 1) / 60, 'passive');
      return;
    }
    this.gainEnergy(a, regen * (kind === 'solar' ? 1.25 : 1), 'passive');
  }

  private getResourceStacks(a: FighterActor): number {
    const profile = a.config.resourceProfile;
    const kind = this.getResourceKind(a);
    if (kind === 'charges' || kind === 'solar') {
      const maxStacks = profile?.maxStacks ?? 4;
      return Math.min(maxStacks, Math.floor(a.energy / Math.max(1, (profile?.max ?? 100) / maxStacks)));
    }
    return a.resourceStacks;
  }

  private getMoveData(a: FighterActor, key: MoveKey): MoveFrameData {
    if (key === 'runAttack' || key === 'groundAttack') return a.authoredActionMove ?? a.config.moves.heavy;
    if (key === 'special' && a.config.specialVariants?.length) {
      return a.config.specialVariants[a.activeSpecialVariant] ?? a.config.specialVariants[0];
    }
    return a.config.moves[key] ?? a.config.moves.light;
  }

  private fixedTick(p1Input: InputState, p2Input: InputState): void {
    if (!this.actors) return;
    const [a1, a2] = this.actors;

    if (this.announcementFrames > 0) {
      this.announcementFrames--;
      if (this.announcementFrames === 0 && this.phase === 'fight') {
        this.events.onAnnouncement('');
      }
    }

    if (this.phase === 'intro') {
      this.phaseTimer -= FIXED_STEP;
      if (this.phaseTimer <= 0.4 && this.phaseTimer + FIXED_STEP > 0.4) {
        this.announce('FIGHT !');
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fight';
        this.announce('');
      }
      this.syncActorTransforms(a1);
      this.syncActorTransforms(a2);
      return;
    }

    if (this.phase === 'round_over') {
      this.phaseTimer -= FIXED_STEP;
      this.updateActorPhysicsOnly(a1);
      this.updateActorPhysicsOnly(a2);
      if (this.phaseTimer <= 0) {
        if (a1.roundsWon >= this.roundsToWin || a2.roundsWon >= this.roundsToWin) {
          this.phase = 'match_over';
          const winner: 0 | 1 = a1.roundsWon >= this.roundsToWin ? 0 : 1;
          this.audio.playSfx(winner === 0 ? 'victory' : 'defeat');
          this.events.onMatchEnd(winner, a1.roundsWon, a2.roundsWon);
        } else {
          this.round++;
          this.startRound();
        }
      }
      this.emitHud();
      return;
    }

    if (this.phase === 'match_over') {
      this.updateActorPhysicsOnly(a1);
      this.updateActorPhysicsOnly(a2);
      return;
    }

    const effectiveP2: InputState =
      this.mode === 'training' && this.trainingDummyMode !== 'ai'
        ? {
            moveX: 0,
            left: false,
            right: false,
            jump: false,
            crouch: false,
            guard: this.trainingDummyMode === 'guard',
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
          }
        : p2Input;

    if (this.hitstopFrames > 0) {
      // Capture player button presses even during hitstop freeze so cancels never feel dropped
      this.queueBufferedInput(a1, p1Input);
      this.queueBufferedInput(a2, effectiveP2);
      if (a1.activeMove === 'light' && p1Input.justLight) a1.comboBuffer = true;
      if (a2.activeMove === 'light' && effectiveP2.justLight) a2.comboBuffer = true;
      this.hitstopFrames--;
      return;
    }

    // Active Fight tick

    this.stepFighter(a1, a2, p1Input);
    this.stepFighter(a2, a1, effectiveP2);
    this.resolvePushbox(a1, a2);
    this.resolveMeleeHits(a1, a2);
    this.resolveMeleeHits(a2, a1);
    this.stepProjectiles(a1, a2);

    // Passive energy, guard gauge recovery & training auto-regen
    for (const a of [a1, a2]) {
      this.updateResource(a);
      if (a.state !== 'guard' && !a.guardBroken) {
        a.guardGauge = Math.min(100, a.guardGauge + 0.22);
      }
    }

    if (this.mode === 'training') {
      if (a2.stunFrames === 0 && a2.state !== 'hit' && a2.state !== 'knockback') {
        a2.hp = Math.min(a2.config.maxHp, a2.hp + 0.35);
      }
      if ((a1.config.resourceProfile?.kind ?? 'resonance') === 'resonance') a1.energy = a1.config.resourceProfile?.max ?? 100;
      a1.ult = Math.max(a1.ult, 100);
    } else {
      this.secondAccum += FIXED_STEP;
      if (this.secondAccum >= 1) {
        this.secondAccum -= 1;
        this.roundTimer = Math.max(0, this.roundTimer - 1);
        if (this.roundTimer === 0) {
          this.handleTimeOver();
        }
      }
    }

    this.emitHud();
  }

  private queueBufferedInput(a: FighterActor, input: InputState): void {
    if (a.bufferedInput) {
      a.bufferedInput.ttl--;
      if (a.bufferedInput.ttl <= 0) a.bufferedInput = null;
    }

    if (input.justUltimate) a.bufferedInput = { action: 'ultimate', ttl: 6 };
    else if (input.justTransform) a.bufferedInput = { action: 'transform', ttl: 6 };
    else if (input.justThrow) a.bufferedInput = { action: 'throw', ttl: 6 };
    else if (input.justSpecial) a.bufferedInput = { action: 'special', ttl: 6 };
    else if (input.justHeavy) a.bufferedInput = { action: 'heavy', ttl: 6 };
    else if (input.justLight) a.bufferedInput = { action: 'light', ttl: 6 };
    else if (input.justJump) a.bufferedInput = { action: 'jump', ttl: 5 };
  }

  private stepFighter(a: FighterActor, opp: FighterActor, input: InputState): void {
    // Throw escape: tap Throw during the opponent's throw startup/active frames at close range.
    if (input.justThrow && opp.activeMove === 'throw') {
      const incomingThrow = this.getMoveData(opp, 'throw');
      const inThrowWindow = opp.stateFrames <= incomingThrow.startup + incomingThrow.active;
      if (inThrowWindow && Math.abs(a.x - opp.x) <= 1.8) {
        a.throwEscapeFrames = 8;
        input.justThrow = false;
        input.throwBtn = false;
        this.announce('ÉCHAPPÉE DE PROJECTION !', a.config.name, 20);
      }
    }

    // A fresh guard press opens a short, independent parry window.
    if (input.justGuard && a.grounded && !a.guardBroken && !['hit', 'knockback', 'knockdown'].includes(a.state)) {
      a.parryFrames = 8;
    }

    const resolution = this.comboSystems[a.index].update(
      a.config.commandProfile?.combos ?? [], input, a.facing, a.energy, a.ult
    );
    if (resolution.matched) {
      // A matched command owns this input frame; never also fire the base face-button move.
      input.justLight = false;
      input.justHeavy = false;
      input.justGuard = false;
      input.justJump = false;
      input.guard = false;
      input.jump = false;
      if (resolution.action === 'special') {
        a.pendingSpecialVariant = resolution.combo?.specialVariant ?? 0;
        input.justSpecial = true;
        input.special = true;
        this.announce(resolution.combo?.name.toUpperCase() ?? a.config.specialName.toUpperCase(), a.config.name, 28);
      } else if (resolution.action === 'ultimate') {
        input.justUltimate = true;
        input.ultimate = true;
      } else if (resolution.action === 'throw') {
        input.justThrow = true;
        input.throwBtn = true;
      } else if (resolution.action === 'transform') {
        input.justTransform = true;
        input.transformBtn = true;
      } else if (resolution.action === 'counter' && !resolution.blocked) {
        this.spendResource(a, resolution.energyCost);
        a.counterWindowFrames = Math.max(a.counterWindowFrames, 24);
        a.invulnFrames = Math.max(a.invulnFrames, 3);
        this.vfx.spawnShockwave(a.x, a.y + 1, 0xfacc15, 1.65);
        this.audio.playSfx('parry');
        this.announce('CONTRE PRÉPARÉ', a.config.name, 24);
      } else if (resolution.action === 'permutation' && !resolution.blocked && a.grounded && !['hit', 'knockback', 'knockdown', 'getup'].includes(a.state)) {
        this.spendResource(a, resolution.energyCost);
        a.x = THREE.MathUtils.clamp(opp.x - a.facing * 1.35, -ARENA_HALF_WIDTH + 0.5, ARENA_HALF_WIDTH - 0.5);
        a.facing = opp.x >= a.x ? 1 : -1;
        a.invulnFrames = Math.max(a.invulnFrames, 12);
        a.counterWindowFrames = Math.max(a.counterWindowFrames, 10);
        a.vx = 0;
        this.setActorState(a, 'special', true);
        this.audio.playSfx('teleport');
        this.vfx.spawnShockwave(a.x, a.y + 1, a.config.palette.hexPrimary, 2.0);
        this.vfx.spawnHitSparks(a.x, a.y + 1, a.config.palette.hexAccent, 12, 6);
        this.announce(resolution.combo?.name.toUpperCase() ?? 'PERMUTATION', a.config.name, 24);
      }
    } else if (resolution.pending) {
      // Hold command prefixes in the combo buffer instead of firing their first normal attack.
      input.justLight = false;
      input.justHeavy = false;
      input.justGuard = false;
      input.justJump = false;
      input.light = false;
      input.heavy = false;
      input.guard = false;
      input.jump = false;
    }
    a.stateFrames++;
    if (a.invulnFrames > 0) a.invulnFrames--;
    if (a.counterWindowFrames > 0) a.counterWindowFrames--;
    if (a.parryFrames > 0) a.parryFrames--;
    if (a.dodgeFrames > 0) a.dodgeFrames--;
    if (a.throwEscapeFrames > 0) a.throwEscapeFrames--;
    if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - FIXED_STEP * 6);
    if (a.comboResetTimer > 0) {
      a.comboResetTimer--;
      if (a.comboResetTimer === 0) {
        a.comboHitsReceived = 0;
        a.comboHitsDealt = 0;
      }
    }

    if (a.transformed) {
      a.transformFrames--;
      if (a.transformFrames % 24 === 0 && a.config.transformation) {
        const vpVfx = a.config.visualProfile?.vfx;
        if (vpVfx) {
          this.vfx.spawnAuraTick(
            a.x,
            a.y + 0.15,
            vpVfx.theme,
            a.config.transformation.auraColorHex,
            vpVfx.accentHex,
            true
          );
        } else {
          this.vfx.spawnHitSparks(a.x, a.y + 0.9, a.config.transformation.auraColorHex, 3, 2.8);
        }
      }
      if (a.transformFrames <= 0) {
        a.transformed = false;
        a.animator.setTransformTint(null);
        const baseSheet = this.bank.getSpritesheet(a.config, this.activeCellSize, false);
        if (baseSheet?.texture && typeof baseSheet.texture.clone === 'function' && typeof a.animator.setTexture === 'function') {
          a.animator.setTexture(baseSheet.texture);
        }
        if (a.grounded && !a.activeMove && a.stunFrames <= 0) {
          this.setActorState(a, 'transform_end', true);
        }
        this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.transformation?.auraColorHex ?? a.config.palette.hexAccent, 2.4);
        this.vfx.spawnHitSparks(a.x, a.y + 1.0, a.config.palette.hexAccent, 8, 4.5);
      }
    }

    this.queueBufferedInput(a, input);

    // Stun / Knockback / Knockdown / Getup states
    if (a.state === 'hit') {
      a.stunFrames--;
      a.vx *= 0.86;
      if (a.stunFrames <= 0) {
        a.guardBroken = false;
        if (a.guardGauge <= 0) a.guardGauge = 60;
        this.setActorState(a, a.grounded ? 'idle' : 'fall');
      }
      this.applyPhysics(a);
      return;
    }

    if (a.state === 'knockback') {
      a.stunFrames--;
      this.applyPhysics(a);
      if (a.grounded && a.stateFrames > 4) {
        this.setActorState(a, 'knockdown');
        this.audio.playSfx('knockdown');
        this.vfx.spawnDustPuff(a.x, GROUND_Y, 0, 8);
        this.vfx.triggerImpact(0.16, 0, 0);
      }
      return;
    }

    if (a.state === 'knockdown') {
      a.vx *= 0.8;
      if (a.stateFrames >= 24) {
        this.setActorState(a, 'getup');
        a.invulnFrames = 18;
      }
      this.applyPhysics(a);
      return;
    }

    if (a.state === 'getup') {
      a.vx = 0;
      if (input.justLight || input.justHeavy) {
        const slot = input.justHeavy ? 1 : 0;
        const move = a.config.groundAttacks?.[slot];
        if (move) {
          this.startAttack(a, opp, 'groundAttack', move);
          this.applyPhysics(a);
          return;
        }
      }
      if (a.stateFrames >= 16) {
        this.setActorState(a, 'idle');
      }
      this.applyPhysics(a);
      return;
    }

    if (a.state === 'landing') {
      a.vx *= 0.75;
      if (a.stateFrames >= 7) {
        this.setActorState(a, 'idle');
      }
      this.applyPhysics(a);
      return;
    }

    // Active Attack States
    if (a.activeMove) {
      const move = this.getMoveData(a, a.activeMove);
      const total = move.startup + move.active + move.recovery;

      // Allow Light -> Combo buffer
      if (a.activeMove === 'light' && input.justLight && a.stateFrames >= 3) {
        a.comboBuffer = true;
      }

      if (a.stateFrames === move.startup) {
        this.onMoveActiveStart(a, opp, a.activeMove, move);
      }

      // Formal Cancel Routes once move has connected
      if (a.moveConnected && move.cancelInto && a.stateFrames >= move.startup) {
        const cancelled = this.tryCancelMove(a, opp, move.cancelInto, input);
        if (cancelled) return;
      }

      const prevSide = a.x <= opp.x ? -1 : 1;
      a.vx *= a.activeMove === 'airAttack' ? 0.96 : 0.85;
      this.applyPhysics(a);

      // Prevent grounded melee lunges from tunneling cleanly past a grounded opponent
      if (!move.isTeleport && !move.isArea && a.grounded && opp.grounded) {
        const crossed = (a.x - opp.x) * prevSide < 0;
        if (crossed) {
          a.x = THREE.MathUtils.clamp(opp.x + prevSide * 1.15, -ARENA_HALF_WIDTH, ARENA_HALF_WIDTH);
          a.vx = 0;
          this.syncActorTransforms(a);
        }
      }

      // Cancel airAttack cleanly on landing
      if (a.activeMove === 'airAttack' && a.grounded) {
        a.activeMove = null;
        a.authoredActionMove = null;
        this.setActorState(a, 'landing');
        return;
      }

      if (a.activeMove === 'light' && a.comboBuffer && a.stateFrames >= move.startup + move.active) {
        a.comboBuffer = false;
        this.startAttack(a, opp, 'combo');
        return;
      }

      if (a.stateFrames >= total) {
        a.activeMove = null;
        a.authoredActionMove = null;
        this.setActorState(a, a.grounded ? 'idle' : 'fall');
      }
      return;
    }

    // Auto-face opponent when idle/moving on ground
    if (a.grounded) {
      a.facing = opp.x >= a.x ? 1 : -1;
    }

    // Transformation activation (uses buffered or direct input)
    if (this.tryTriggerTransform(a, input)) {
      this.applyPhysics(a);
      return;
    }

    // Throw / Projection (beats guard!)
    const wantsThrow = input.justThrow || a.bufferedInput?.action === 'throw';
    if (wantsThrow && a.grounded) {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'throw');
      this.applyPhysics(a);
      return;
    }

    // Guarding
    if (input.guard && a.grounded && !a.guardBroken) {
      if (a.state !== 'guard') {
        a.guardFrames = 0;
      }
      a.guardFrames++;
      a.vx *= 0.72;
      a.crouching = input.crouch;
      this.setActorState(a, 'guard');
      this.applyPhysics(a);
      return;
    } else {
      a.guardFrames = 0;
    }

    // Aerial Attack
    if (!a.grounded && (input.justLight || input.justHeavy)) {
      this.startAttack(a, opp, 'airAttack');
      this.applyPhysics(a);
      return;
    }

    // Authored running attacks: light selects the fast route, heavy the launcher route.
    const moveDirForAttack = Math.abs(input.moveX) > 0.15 ? input.moveX : input.right ? 1 : input.left ? -1 : 0;
    const isRunningAttack = a.grounded && (a.dashTimer > 0 || Math.abs(moveDirForAttack) > 0.85);
    if (isRunningAttack && (input.justLight || input.justHeavy)) {
      const move = a.config.runAttacks?.[input.justHeavy ? 1 : 0];
      if (move) {
        this.startAttack(a, opp, 'runAttack', move);
        this.applyPhysics(a);
        return;
      }
    }

    // Grounded Attack Triggers (with 6-frame input buffer consumption)
    const buffered = a.bufferedInput?.action;
    if ((input.justUltimate || buffered === 'ultimate') && a.ult >= 100) {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'ultimate');
      this.applyPhysics(a);
      return;
    }
    if ((input.justSpecial || buffered === 'special') && this.canUseSpecial(a)) {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'special');
      this.applyPhysics(a);
      return;
    }
    if (input.justHeavy || buffered === 'heavy') {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'heavy');
      this.applyPhysics(a);
      return;
    }
    if (input.justLight || buffered === 'light') {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'light');
      this.applyPhysics(a);
      return;
    }

    // Crouch
    a.crouching = input.crouch && a.grounded;
    if (a.crouching) {
      a.vx *= 0.72;
      this.setActorState(a, 'crouch');
      this.applyPhysics(a);
      return;
    }

    // Jump / Double jump
    if ((input.justJump || buffered === 'jump') && a.jumpsLeft > 0) {
      a.bufferedInput = null;
      const wasGrounded = a.grounded;
      a.vy = a.config.jumpForce * (wasGrounded ? 1 : 0.9);
      a.grounded = false;
      a.jumpsLeft--;
      this.setActorState(a, 'jump');
      this.audio.playSfx('jump');
      this.vfx.spawnDustPuff(a.x, a.y, -a.facing, wasGrounded ? 6 : 4);
    }

    // Horizontal Movement + Dash
    if (input.justDashLeft || input.justDashRight) {
      const dir = input.justDashRight ? 1 : -1;
      a.dashTimer = 18;
      a.lastDashDir = dir;
      // A backward dash is a true evasive dodge with a short invulnerability window.
      if (dir === -a.facing && a.grounded && !a.guardBroken) {
        a.dodgeFrames = Math.max(a.dodgeFrames, 8);
        a.invulnFrames = Math.max(a.invulnFrames, 8);
        a.vx = dir * a.config.runSpeed * 1.35;
        this.announce('ESQUIVE !', a.config.name, 12);
      }
      this.audio.playSfx('dash');
      this.vfx.spawnDustPuff(a.x, a.y, -dir, 5);
    }

    const moveDir = Math.abs(input.moveX) > 0.15 ? input.moveX : input.right ? 1 : input.left ? -1 : 0;
    const isRunning = a.dashTimer > 0 || Math.abs(moveDir) > 0.85;
    if (a.dashTimer > 0) a.dashTimer--;

    const speedMult = a.transformed && a.config.transformation ? a.config.transformation.speedMult : 1;

    if (Math.abs(moveDir) > 0.1) {
      const speed = (isRunning ? a.config.runSpeed : a.config.walkSpeed) * speedMult;
      a.vx = moveDir * speed;
      if (a.grounded) {
        const isWalkingBack = !isRunning && moveDir * a.facing < 0;
        this.setActorState(a, isRunning ? 'run' : isWalkingBack ? 'walk_back' : 'walk');
        a.stepTick++;
        if (a.stepTick % (isRunning ? 12 : 18) === 0) {
          this.audio.playSfx('step');
        }
      }
    } else {
      a.vx *= a.grounded ? 0.65 : 0.92;
      if (
        a.grounded &&
        Math.abs(a.vx) < 0.25 &&
        !(a.state === 'transform' && a.stateFrames < 14) &&
        !(a.state === 'transform_end' && a.stateFrames < 10)
      ) {
        a.vx = 0;
        this.setActorState(a, 'idle');
      }
    }

    this.applyPhysics(a);

    if (!a.grounded && a.vy < -0.5 && a.state !== 'fall') {
      this.setActorState(a, 'fall');
    }
  }

  private tryTriggerTransform(a: FighterActor, input: InputState): boolean {
    const tf = a.config.transformation;
    if (!tf || a.transformed || !a.grounded) return false;
    const wantsTf = input.justTransform || a.bufferedInput?.action === 'transform';
    if (!wantsTf) return false;
    if (this.getResourceKind(a) === 'heat' ? !this.canUseSpecial(a) : a.energy < tf.energyCost && this.mode !== 'training') return false;

    a.bufferedInput = null;
    if (this.mode !== 'training') {
      this.spendResource(a, tf.energyCost);
    }
    a.transformed = true;
    a.transformFrames = tf.durationFrames;
    a.invulnFrames = 18;
    const tfSheet = this.bank.getSpritesheet(a.config, this.activeCellSize, true);
    if (tfSheet?.texture && typeof tfSheet.texture.clone === 'function' && typeof a.animator.setTexture === 'function') {
      a.animator.setTexture(tfSheet.texture);
    }
    a.animator.setTransformTint(tf.auraColorHex);
    this.setActorState(a, 'transform', true);
    this.audio.playSfx('transform');
    this.vfx.spawnUltimateBurst(a.x, a.y + 1.0, tf.auraColorHex);
    if (a.config.visualProfile?.vfx) {
      const vpVfx = a.config.visualProfile.vfx;
      this.vfx.spawnThemedBurst(a.x, a.y + 1.0, vpVfx.theme, tf.auraColorHex, vpVfx.accentHex, 1.35);
    }
    this.announce(tf.name.toUpperCase(), a.config.name, 65);
    return true;
  }

  private tryCancelMove(
    a: FighterActor,
    opp: FighterActor,
    cancelInto: MoveKey[],
    input: InputState
  ): boolean {
    const buf = a.bufferedInput?.action;
    if (cancelInto.includes('ultimate') && (input.justUltimate || buf === 'ultimate') && a.ult >= 100) {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'ultimate');
      return true;
    }
    if (cancelInto.includes('special') && (input.justSpecial || buf === 'special') && this.canUseSpecial(a)) {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'special');
      return true;
    }
    if (cancelInto.includes('heavy') && (input.justHeavy || buf === 'heavy') && a.activeMove !== 'heavy') {
      a.bufferedInput = null;
      this.startAttack(a, opp, 'heavy');
      return true;
    }
    if (cancelInto.includes('combo') && (input.justLight || buf === 'light') && a.activeMove === 'light') {
      a.bufferedInput = null;
      a.comboBuffer = false;
      this.startAttack(a, opp, 'combo');
      return true;
    }
    return false;
  }

  private startAttack(a: FighterActor, opp: FighterActor, moveKey: MoveKey, authoredMove?: MoveFrameData): void {
    a.facing = opp.x >= a.x ? 1 : -1;
    a.activeMove = moveKey;
    a.authoredActionMove = authoredMove ?? null;
    if (moveKey === 'special') {
      a.activeSpecialVariant = a.pendingSpecialVariant ?? 0;
      a.pendingSpecialVariant = null;
    }
    a.triggeredHitSlots.clear();
    a.moveConnected = false;
    a.comboBuffer = false;
    const resolvedAnim =
      moveKey === 'runAttack' && authoredMove && authoredMove === a.config.runAttacks?.[0]
        ? 'medium'
        : MOVE_TO_ANIM[moveKey];
    this.setActorState(a, resolvedAnim, true);

    const move = this.getMoveData(a, moveKey);
    if (move.invulnStartup) {
      a.invulnFrames = Math.max(a.invulnFrames, move.startup);
    }

    const weaponCat = a.config.weaponCategory ?? inferWeaponCategory(a.config.weaponType);

    if (moveKey === 'special') {
      this.spendResource(a, this.getSpecialCost(a));
      if (this.getResourceKind(a) === 'marks' && a.resourceStacks > 0) a.resourceStacks--;
      if (this.getResourceKind(a) === 'rage' && a.resourceStacks > 0) a.resourceStacks = 0;
      this.audio.playSfx('charge');
      this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.palette.hexPrimary, 1.8);
    } else if (moveKey === 'ultimate') {
      a.ult = 0;
      a.invulnFrames = 26;
      this.slowMoTimer = 0.42;
      this.slowMoFactor = 0.28;
      this.audio.playSfx('ultimate');
      this.vfx.spawnUltimateBurst(a.x, a.y + 1.1, a.config.palette.hexPrimary);
      this.announce(`${a.config.ultimateName.toUpperCase()} !`, a.config.name, 58);
    } else if (moveKey === 'throw') {
      this.audio.playSfx('dash');
    } else {
      const resourceKind = this.getResourceKind(a);
      const actionCost = a.config.resourceProfile?.onMove ?? 0;
      if (resourceKind === 'heat') this.gainEnergy(a, actionCost, 'hit');
      else if (resourceKind === 'stamina' || resourceKind === 'concentration') a.energy = Math.max(0, a.energy - actionCost);
      this.audio.playWeaponSfx(weaponCat, moveKey === 'heavy');
    }
  }

  private onMoveActiveStart(
    a: FighterActor,
    opp: FighterActor,
    moveKey: MoveKey,
    move: MoveFrameData
  ): void {
    if (move.lungeX) {
      a.vx = a.facing * move.lungeX * 14;
    }

    if (moveKey === 'light' || moveKey === 'heavy' || moveKey === 'combo' || moveKey === 'airAttack' || moveKey === 'runAttack' || moveKey === 'groundAttack') {
      this.vfx.spawnSlashArc(
        a.x,
        a.y + move.offsetY,
        a.facing,
        a.config.palette.hexAccent,
        moveKey === 'heavy' ? 1.45 : 1.05,
        a.config.visualProfile?.vfx.slashStyle ?? 'arc'
      );
    }

    if (move.isTeleport) {
      this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.palette.hexPrimary, 2.0);
      this.audio.playSfx('teleport');
      const targetX = THREE.MathUtils.clamp(
        opp.x + a.facing * 1.35,
        -ARENA_HALF_WIDTH + 0.5,
        ARENA_HALF_WIDTH - 0.5
      );
      a.x = targetX;
      a.facing = opp.x >= a.x ? 1 : -1;
      this.vfx.spawnHitSparks(a.x, a.y + 1.0, a.config.palette.hexPrimary, 10, 6);
    }

    if (move.isProjectile) {
      this.spawnProjectile(a, move, moveKey === 'ultimate');
    } else if (move.isBeam) {
      this.audio.playSfx('beam');
      this.vfx.spawnBeam(a.x, a.y + move.offsetY, a.facing, move.rangeX, a.config.palette.hexPrimary);
      this.vfx.spawnShockwave(a.x + a.facing * 1.2, a.y + move.offsetY, a.config.palette.hexAccent, 3.2);
      this.vfx.spawnHitSparks(a.x + a.facing * 3.5, a.y + move.offsetY, 0xffffff, 20, 9);
    } else if (move.isArea) {
      const sfx =
        a.config.element === 'Foudre'
          ? 'lightning'
          : a.config.element === 'Feu'
          ? 'fire'
          : 'explosion';
      this.audio.playSfx(sfx);
      this.vfx.spawnShockwave(a.x, a.y + 0.9, a.config.palette.hexPrimary, moveKey === 'ultimate' ? 4.8 : 2.8);
      if (a.config.visualProfile?.vfx) {
        const vpVfx = a.config.visualProfile.vfx;
        this.vfx.spawnThemedBurst(a.x, a.y + 1.0, vpVfx.theme, vpVfx.primaryHex, vpVfx.accentHex, moveKey === 'ultimate' ? 1.5 : 1.05);
      } else {
        this.vfx.spawnHitSparks(a.x, a.y + 1.0, a.config.palette.hexAccent, 18, 8.5);
      }
    }
  }

  private spawnProjectile(a: FighterActor, move: MoveFrameData, isUltimate: boolean): void {
    const vpVfx = a.config.visualProfile?.vfx;
    const colorHex = vpVfx?.primaryHex ?? a.config.palette.hexPrimary;
    const accentHex = vpVfx?.accentHex ?? a.config.palette.hexAccent;
    const vfxTheme: VfxTheme = vpVfx?.theme ?? 'ki_flame';
    const projStyle: ProjectileVisual = vpVfx?.projectileStyle ?? 'energy_orb';
    const count = Math.max(1, move.projectileCount ?? 1);
    const spread = move.projectileSpread ?? 0.14;
    const angles =
      count === 1
        ? [0]
        : Array.from({ length: count }, (_, idx) => (idx - (count - 1) * 0.5) * spread);
    const dmgMult = a.transformed && a.config.transformation ? a.config.transformation.damageMult : 1;
    const radius = move.projectileRadius ?? (isUltimate ? 0.58 : count > 1 ? 0.22 : 0.34);
    const speed = move.projectileSpeed ?? (isUltimate ? 15.5 : 11.2);
    const perProjDmg = (count > 1 ? move.damage / (count * 0.75) : move.damage) * dmgMult;

    this.audio.playSfx(a.config.element === 'Feu' ? 'fire' : 'projectile');

    for (const ang of angles) {
      const slot = this.projectilePool.find((p) => !p.active) ?? this.createProjectileSlot();
      const startX = a.x + a.facing * 0.95;
      const startY = a.y + 1.05;

      slot.mesh.geometry = this.sharedProjGeos[projStyle] ?? this.sharedProjGeos.energy_orb;
      (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      slot.mesh.scale.set(a.facing * radius, radius, 1);
      slot.mesh.rotation.z = ang * a.facing;
      slot.mesh.position.set(startX, startY, 3.2);
      slot.mesh.visible = true;

      slot.active = true;
      slot.ownerIdx = a.index;
      slot.x = startX;
      slot.y = startY;
      slot.vx = Math.cos(ang) * a.facing * speed;
      slot.vy = Math.sin(ang) * speed;
      slot.radius = radius;
      slot.damage = perProjDmg;
      slot.guardDamage = move.guardDamage ?? 20;
      slot.knockbackX = move.knockbackX;
      slot.knockbackY = move.knockbackY;
      slot.hitstun = move.hitstun;
      slot.blockstun = move.blockstun;
      slot.life = 1.8;
      slot.colorHex = colorHex;
      slot.accentHex = accentHex;
      slot.vfxTheme = vfxTheme;
      slot.projectileStyle = projStyle;
      slot.trailTick = 0;
      slot.isUltimate = isUltimate;
    }
  }

  private resolveMeleeHits(attacker: FighterActor, defender: FighterActor): void {
    if (!attacker.activeMove) return;
    const move = this.getMoveData(attacker, attacker.activeMove);
    if (move.isProjectile) return;

    if (attacker.stateFrames < move.startup || attacker.stateFrames >= move.startup + move.active) {
      return;
    }

    // Multi-hit hitFrames resolution
    let hitSlot = 0;
    if (move.hitFrames && move.hitFrames.length > 0) {
      let matchedSlot = -1;
      for (let idx = 0; idx < move.hitFrames.length; idx++) {
        if (attacker.stateFrames >= move.hitFrames[idx] && !attacker.triggeredHitSlots.has(idx)) {
          matchedSlot = idx;
          break;
        }
      }
      if (matchedSlot === -1) return;
      hitSlot = matchedSlot;
    } else if (attacker.triggeredHitSlots.has(0)) {
      return;
    }

    const hitbox = this.getActiveHitbox(attacker, move);
    const hurtbox = this.getHurtbox(defender);

    if (this.rectsOverlap(hitbox, hurtbox)) {
      attacker.triggeredHitSlots.add(hitSlot);
      attacker.moveConnected = true;

      const hitCount = move.hitFrames?.length ?? 1;
      const isFinalHit = hitSlot === hitCount - 1;
      const perHitDamage = move.damage / hitCount;
      const perHitGuardDmg = (move.guardDamage ?? 16) / hitCount;

      this.applyHit(
        attacker,
        defender,
        perHitDamage,
        perHitGuardDmg,
        isFinalHit ? move.knockbackX : move.knockbackX * 0.25,
        isFinalHit ? move.knockbackY : 0.8,
        move.hitstun,
        move.blockstun,
        isFinalHit && (attacker.activeMove === 'heavy' || attacker.activeMove === 'ultimate' || Boolean(move.isLauncher)),
        attacker.activeMove === 'ultimate',
        Boolean(move.isThrow),
        attacker.config.resourceProfile?.onHit ?? move.energyGain,
        !defender.grounded && (attacker.activeMove === 'heavy' || attacker.activeMove === 'runAttack' || Boolean(move.isLauncher))
      );

      if (hitSlot === 0) {
        attacker.ult = Math.min(100, attacker.ult + move.ultGain);
      }
    }
  }

  private stepProjectiles(a1: FighterActor, a2: FighterActor): void {
    const actors = [a1, a2];

    // Projectile-vs-Projectile Clash
    for (let i = 0; i < this.projectilePool.length; i++) {
      const p1 = this.projectilePool[i];
      if (!p1.active) continue;
      for (let j = i + 1; j < this.projectilePool.length; j++) {
        const p2 = this.projectilePool[j];
        if (!p2.active || p1.ownerIdx === p2.ownerIdx) continue;
        const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
        if (dist <= p1.radius + p2.radius) {
          const midX = (p1.x + p2.x) * 0.5;
          const midY = (p1.y + p2.y) * 0.5;
          this.vfx.spawnHitSparks(midX, midY, 0xffffff, 14, 7.5);
          this.vfx.spawnShockwave(midX, midY, 0xfacc15, 2.2);
          this.audio.playSfx('parry');
          if (!p1.isUltimate || p2.isUltimate) {
            p1.active = false;
            p1.mesh.visible = false;
          }
          if (!p2.isUltimate || p1.isUltimate) {
            p2.active = false;
            p2.mesh.visible = false;
          }
        }
      }
    }

    for (const p of this.projectilePool) {
      if (!p.active) continue;
      p.x += p.vx * FIXED_STEP;
      p.y += p.vy * FIXED_STEP;
      p.life -= FIXED_STEP;
      p.trailTick++;
      p.mesh.position.set(p.x, p.y, 3.2);
      if (p.trailTick % 2 === 0) {
        this.vfx.spawnProjectileTrail(p.x, p.y, p.vfxTheme, p.colorHex, p.accentHex);
      }

      const defender = actors[p.ownerIdx === 0 ? 1 : 0];
      const attacker = actors[p.ownerIdx];
      const hurtbox = this.getHurtbox(defender);
      const projRect: HitboxRect = {
        x: p.x - p.radius,
        y: p.y - p.radius,
        w: p.radius * 2,
        h: p.radius * 2,
      };

      if (this.rectsOverlap(projRect, hurtbox)) {
        this.applyHit(
          attacker,
          defender,
          p.damage,
          p.guardDamage,
          p.knockbackX,
          p.knockbackY,
          p.hitstun,
          p.blockstun,
          p.isUltimate,
          p.isUltimate,
          false,
          attacker.config.resourceProfile?.onHit ?? 0
        );
        this.vfx.spawnHitSparks(p.x, p.y, p.colorHex, p.isUltimate ? 22 : 12, 8);
        if (p.isUltimate) this.vfx.spawnShockwave(p.x, p.y, p.colorHex, 3.8);
        p.active = false;
        p.mesh.visible = false;
        continue;
      }

      if (p.life <= 0 || Math.abs(p.x) > ARENA_HALF_WIDTH + 3.5) {
        p.active = false;
        p.mesh.visible = false;
      }
    }
  }

  private applyHit(
    attacker: FighterActor,
    defender: FighterActor,
    rawDamage: number,
    guardDamage: number,
    kbX: number,
    kbY: number,
    hitstun: number,
    blockstun: number,
    launchOrHeavy: boolean,
    isUltimate: boolean,
    isThrow: boolean,
    attackerResourceGain = 0,
    isAntiAir = false
  ): void {
    if (defender.invulnFrames > 0 || defender.state === 'knockdown') return;

    if (isThrow && defender.throwEscapeFrames > 0) {
      defender.throwEscapeFrames = 0;
      attacker.activeMove = null;
      attacker.authoredActionMove = null;
      defender.activeMove = null;
      defender.authoredActionMove = null;
      defender.counterWindowFrames = 18;
      attacker.stunFrames = 8;
      defender.stunFrames = 5;
      this.setActorState(attacker, 'hit', true);
      this.setActorState(defender, 'hit', true);
      this.hitstopFrames = 4;
      this.gainEnergy(defender, 10);
      this.audio.playSfx('parry');
      this.vfx.spawnShockwave(defender.x, defender.y + 1, 0x38bdf8, 1.8);
      this.events.onDamageNumber(defender.x, defender.y + 2.2, 0, 'PROJECTION ÉCHAPPÉE !');
      return;
    }

    const pushDir = attacker.x <= defender.x ? 1 : -1;
    const isGuarding = !isThrow && defender.state === 'guard' && defender.facing !== pushDir && !defender.guardBroken;

    if (isGuarding) {
      const isParry = defender.parryFrames > 0 || defender.guardFrames <= 8;
      if (isParry) {
        defender.parryFrames = 0;
        defender.counterWindowFrames = 24;
        defender.vx = pushDir * kbX * 0.35;
        defender.stunFrames = 2;
        this.gainEnergy(defender, 18);
        this.hitstopFrames = 5;
        this.audio.playSfx('parry');
        this.vfx.spawnShockwave(defender.x + defender.facing * 0.4, defender.y + 1.0, 0xfacc15, 1.8);
        this.events.onDamageNumber(defender.x, defender.y + 2.2, 0, 'PARADE !');
        return;
      }

      const guardReduction = defender.config.defenseProfile?.guardReduction;
      const chipRatio = guardReduction === undefined ? 0.18 : 1 - THREE.MathUtils.clamp(guardReduction, 0, 100) / 100;
      const chip = rawDamage * chipRatio;
      defender.hp = Math.max(1, defender.hp - chip);
      defender.guardGauge = Math.max(0, defender.guardGauge - guardDamage);
      defender.vx = pushDir * kbX * 0.7;
      this.gainEnergy(defender, defender.config.resourceProfile?.onGuard ?? 6, 'guard');

      if (defender.guardGauge <= 0) {
        // Guard Break!
        defender.guardBroken = true;
        defender.stunFrames = 36;
        defender.hitFlash = 1;
        this.setActorState(defender, 'hit', true);
        this.hitstopFrames = 7;
        this.audio.playSfx('guard_break');
        this.vfx.spawnShockwave(defender.x, defender.y + 1.0, 0xef4444, 2.8);
        this.events.onDamageNumber(defender.x, defender.y + 2.3, Math.round(chip), 'BRISE-GARDE !');
        return;
      }

      defender.stunFrames = blockstun;
      this.hitstopFrames = 2;
      this.audio.playSfx('block');
      this.vfx.spawnShockwave(defender.x + defender.facing * 0.4, defender.y + 1.0, 0x94a3b8, 1.5);
      this.events.onDamageNumber(defender.x, defender.y + 2.2, Math.round(chip), 'GARDE');
      return;
    }

    // Confirmed hits feed the attacker's fighter-specific resource profile (melee or projectile).
    this.gainEnergy(attacker, attackerResourceGain, 'hit');

    // Counter-hit detection (interrupting startup/active or parry riposte window)
    const defMove = defender.activeMove ? this.getMoveData(defender, defender.activeMove) : null;
    const defenderInAttackFrames =
      Boolean(defMove) && defender.stateFrames < defMove!.startup + defMove!.active;
    const isCounterHit = defenderInAttackFrames || attacker.counterWindowFrames > 0;
    if (attacker.counterWindowFrames > 0) attacker.counterWindowFrames = 0;

    // Transformation attack & defense modifiers + combo scaling
    const atkMult = attacker.transformed && attacker.config.transformation ? attacker.config.transformation.damageMult : 1;
    const defMult = defender.transformed && defender.config.transformation ? defender.config.transformation.defenseMult : 1;
    const counterMult = isCounterHit ? 1.25 : 1;
    const antiAirMult = isAntiAir ? 1.2 : 1;
    const scale = Math.max(0.45, 1 - defender.comboHitsReceived * 0.08);
    const dmg = rawDamage * atkMult * defMult * counterMult * antiAirMult * scale;

    // Hyper-armor check (beaten by Ultimate & Throws)
    const hasArmor = Boolean(defMove?.hasArmor) && !isUltimate && !isThrow;

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.hitFlash = 1;
    this.gainEnergy(defender, defender.config.resourceProfile?.onDamageTaken ?? 7, 'damage');
    defender.ult = Math.min(100, defender.ult + 9);
    attacker.ult = Math.min(100, attacker.ult + 6);

    defender.comboHitsReceived++;
    attacker.comboHitsDealt++;
    defender.comboResetTimer = 75;
    attacker.comboResetTimer = 75;

    const popLabel = isThrow
      ? 'PROJECTION !'
      : isAntiAir
      ? 'ANTI-AÉRIEN !'
      : isCounterHit
      ? 'CONTRE !'
      : attacker.comboHitsDealt >= 2
      ? `${attacker.comboHitsDealt} HITS`
      : undefined;

    this.events.onDamageNumber(defender.x, defender.y + 2.2, Math.round(dmg), popLabel);

    if (!hasArmor) {
      defender.activeMove = null;
      const weightInv = isThrow ? 1 : 1 / defender.config.weight;
      const effectiveHitstun = hitstun + (isCounterHit ? 4 : 0);
      defender.vx = pushDir * kbX * weightInv;
      if (launchOrHeavy || isThrow || kbY >= 3.2 || !defender.grounded) {
        defender.vy = Math.max(defender.vy, kbY * weightInv);
        defender.grounded = false;
        defender.stunFrames = Math.max(effectiveHitstun, 24);
        this.setActorState(defender, 'knockback', true);
      } else {
        defender.stunFrames = effectiveHitstun;
        this.setActorState(defender, 'hit', true);
      }
    }

    this.hitstopFrames = isUltimate ? 9 : isThrow || isCounterHit || launchOrHeavy ? 5 : 2;
    this.audio.playSfx(
      isUltimate
        ? 'explosion'
        : isThrow
        ? 'throw'
        : isCounterHit
        ? 'counter'
        : launchOrHeavy
        ? 'heavy_hit'
        : 'light_hit'
    );
    this.vfx.spawnHitSparks(
      defender.x,
      defender.y + 1.05,
      isCounterHit ? 0xfacc15 : attacker.config.palette.hexAccent,
      isUltimate ? 24 : launchOrHeavy || isCounterHit ? 15 : 9,
      launchOrHeavy ? 8.5 : 6
    );
    this.vfx.triggerImpact(
      isUltimate ? 0.36 : launchOrHeavy || isThrow ? 0.2 : 0.08,
      isUltimate ? 0.35 : isCounterHit ? 0.14 : 0.1,
      isUltimate ? 0.14 : 0.03
    );
    this.events.onRumble(isUltimate ? 0.9 : launchOrHeavy ? 0.55 : 0.22, isUltimate ? 260 : 120);

    if (defender.hp <= 0) {
      if (this.mode === 'training') {
        defender.hp = defender.config.maxHp;
      } else {
        this.handleKO(attacker, defender);
      }
    }
  }

  private handleKO(winner: FighterActor, loser: FighterActor): void {
    loser.hp = 0;
    loser.activeMove = null;
    loser.vx = -loser.facing * 6;
    loser.vy = 5.5;
    loser.grounded = false;
    this.setActorState(loser, 'defeat', true);
    this.setActorState(winner, 'victory', true);
    winner.roundsWon++;

    this.slowMoTimer = 0.75;
    this.slowMoFactor = 0.32;
    this.audio.playSfx('ko');
    this.vfx.spawnUltimateBurst(loser.x, loser.y + 1.1, winner.config.palette.hexPrimary);
    if (winner.config.visualProfile?.vfx) {
      const vpVfx = winner.config.visualProfile.vfx;
      this.vfx.spawnVictoryVFX(winner.x, winner.y, vpVfx.theme, vpVfx.primaryHex, vpVfx.accentHex);
    }
    this.phase = 'round_over';
    this.phaseTimer = 2.4;
    this.announce('K.O. !', `${winner.config.name} REMPORTE LE ROUND`);
    this.events.onRoundEnd(winner.index);
  }

  private handleTimeOver(): void {
    if (!this.actors) return;
    const [a1, a2] = this.actors;
    const p1Pct = a1.hp / a1.config.maxHp;
    const p2Pct = a2.hp / a2.config.maxHp;
    this.phase = 'round_over';
    this.phaseTimer = 2.2;
    if (Math.abs(p1Pct - p2Pct) < 0.001) {
      this.announce('TEMPS ÉCOULÉ', 'ÉGALITÉ');
      this.events.onRoundEnd('draw');
    } else {
      const winner = p1Pct > p2Pct ? a1 : a2;
      const loser = winner === a1 ? a2 : a1;
      winner.roundsWon++;
      this.setActorState(winner, 'victory', true);
      this.setActorState(loser, 'defeat', true);
      if (winner.config.visualProfile?.vfx) {
        const vpVfx = winner.config.visualProfile.vfx;
        this.vfx.spawnVictoryVFX(winner.x, winner.y, vpVfx.theme, vpVfx.primaryHex, vpVfx.accentHex);
      }
      this.announce('TEMPS ÉCOULÉ', `${winner.config.name} GAGNE`);
      this.events.onRoundEnd(winner.index);
    }
  }

  private applyPhysics(a: FighterActor): void {
    a.vy -= 28 * FIXED_STEP;
    a.x += a.vx * FIXED_STEP;
    a.y += a.vy * FIXED_STEP;

    if (a.y <= GROUND_Y) {
      const wasAirborne = !a.grounded;
      a.y = GROUND_Y;
      a.vy = 0;
      a.grounded = true;
      a.jumpsLeft = a.config.doubleJump ? 2 : 1;
      if (wasAirborne && a.state === 'fall') {
        this.setActorState(a, 'landing');
        this.audio.playSfx('land');
        this.vfx.spawnDustPuff(a.x, GROUND_Y, 0, 5);
      }
    }

    a.x = THREE.MathUtils.clamp(a.x, -ARENA_HALF_WIDTH, ARENA_HALF_WIDTH);
    this.syncActorTransforms(a);
  }

  private updateActorPhysicsOnly(a: FighterActor): void {
    a.vx *= 0.88;
    this.applyPhysics(a);
  }

  private syncActorTransforms(a: FighterActor): void {
    a.group.position.set(a.x, a.y, a.index === 0 ? 0.2 : 0.1);

    let scaleY = 1;
    let scaleX = 1;
    let tiltZ = 0;

    if (a.state === 'idle' || a.state === 'victory') {
      const pulse = Math.sin(a.stateFrames * 0.14);
      scaleY = 1 + pulse * 0.016;
      scaleX = 1 - pulse * 0.01;
    } else if (a.state === 'walk' || a.state === 'walk_back' || a.state === 'run') {
      const stepFreq = a.state === 'run' ? 0.34 : 0.24;
      const stepBounce = Math.abs(Math.sin(a.stateFrames * stepFreq));
      scaleY = 0.985 + stepBounce * 0.032;
      scaleX = 1.012 - stepBounce * 0.02;
      tiltZ = THREE.MathUtils.clamp(-a.vx * 0.0085, -0.08, 0.08);
    } else if (a.state === 'landing') {
      const decay = Math.max(0, 1 - a.stateFrames / 6);
      scaleY = 1 - 0.065 * decay;
      scaleX = 1 + 0.065 * decay;
    } else if (!a.grounded) {
      const stretch = THREE.MathUtils.clamp(Math.abs(a.vy) * 0.004, 0, 0.055);
      scaleY = 1 + stretch;
      scaleX = 1 - stretch * 0.55;
      tiltZ = THREE.MathUtils.clamp(-a.vx * 0.006, -0.07, 0.07);
    } else if (a.state === 'hit' || a.state === 'knockback') {
      tiltZ = a.facing * (0.045 * Math.sin(a.stateFrames * 0.9));
    }

    a.spriteMesh.scale.set(a.facing * scaleX, scaleY, 1);
    a.spriteMesh.rotation.z = tiltZ;

    const heightAboveGround = Math.max(0, a.y - GROUND_Y);
    const shadowScale = Math.max(0.45, 1 - heightAboveGround * 0.12);
    a.shadowMesh.position.y = -heightAboveGround + 0.02;
    a.shadowMesh.scale.set(shadowScale, shadowScale * 0.22, 1);
  }

  private resolvePushbox(a1: FighterActor, a2: FighterActor): void {
    const dx = a2.x - a1.x;
    const dy = Math.abs(a2.y - a1.y);
    const minSep = 1.15;
    if (dy < 1.5 && Math.abs(dx) < minSep) {
      const overlap = (minSep - Math.abs(dx)) * 0.5;
      const dir = dx >= 0 ? 1 : -1;
      a1.x = THREE.MathUtils.clamp(a1.x - dir * overlap, -ARENA_HALF_WIDTH, ARENA_HALF_WIDTH);
      a2.x = THREE.MathUtils.clamp(a2.x + dir * overlap, -ARENA_HALF_WIDTH, ARENA_HALF_WIDTH);
      this.syncActorTransforms(a1);
      this.syncActorTransforms(a2);
    }
  }

  private setActorState(a: FighterActor, state: AnimationState, force = false): void {
    if (a.state !== state || force) {
      a.state = state;
      a.stateFrames = 0;
      a.animator.setState(state, force);
    }
  }

  public getHurtbox(a: FighterActor): HitboxRect {
    const w = 1.05;
    const h = a.crouching ? 1.2 : 1.9;
    return {
      x: a.x - w * 0.5,
      y: a.y,
      w,
      h,
    };
  }

  public getActiveHitbox(a: FighterActor, move: MoveFrameData): HitboxRect {
    const startX = move.isArea
      ? a.x - move.rangeX * 0.5
      : a.facing === 1
      ? a.x - 0.12
      : a.x + 0.12 - move.rangeX;
    return {
      x: startX,
      y: a.y + move.offsetY - move.rangeY * 0.5,
      w: move.rangeX,
      h: move.rangeY,
    };
  }

  private rectsOverlap(r1: HitboxRect, r2: HitboxRect): boolean {
    return (
      r1.x < r2.x + r2.w &&
      r1.x + r1.w > r2.x &&
      r1.y < r2.y + r2.h &&
      r1.y + r1.h > r2.y
    );
  }

  private renderDebugBoxes(): void {
    while (this.debugGroup.children.length > 0) {
      const c = this.debugGroup.children[0] as THREE.Mesh;
      this.debugGroup.remove(c);
      c.geometry.dispose();
      (c.material as THREE.Material).dispose();
    }
    if (!this.actors) return;

    const addRect = (r: HitboxRect, color: number) => {
      const geo = new THREE.EdgesGeometry(new THREE.PlaneGeometry(r.w, r.h));
      const mat = new THREE.LineBasicMaterial({ color });
      const line = new THREE.LineSegments(geo, mat);
      line.position.set(r.x + r.w * 0.5, r.y + r.h * 0.5, 4.5);
      this.debugGroup.add(line);
    };

    for (const a of this.actors) {
      addRect(this.getHurtbox(a), 0x38bdf8);
      if (a.activeMove) {
        const move = this.getMoveData(a, a.activeMove);
        if (a.stateFrames >= move.startup && a.stateFrames < move.startup + move.active) {
          addRect(this.getActiveHitbox(a, move), 0xff4b5c);
        }
      }
    }
  }

  private buildRuntimeSnapshot(a: FighterActor): FighterRuntimeSnapshot {
    let hitbox: HitboxRect | null = null;
    if (a.activeMove) {
      const move = this.getMoveData(a, a.activeMove);
      if (a.stateFrames >= move.startup && a.stateFrames < move.startup + move.active) {
        hitbox = this.getActiveHitbox(a, move);
      }
    }
    const tfTotal = a.config.transformation?.durationFrames ?? 1;
    return {
      id: a.config.id,
      name: a.config.name,
      hp: a.hp,
      maxHp: a.config.maxHp,
      energy: a.energy,
      resourceMax: a.config.resourceProfile?.max ?? 100,
      resourceKind: this.getResourceKind(a) ?? 'resonance',
      resourceStacks: this.getResourceStacks(a),
      resourceOverheated:
        this.getResourceKind(a) === 'heat' &&
        (a.overheatFrames > 0 || a.energy >= (a.config.resourceProfile?.overheatAt ?? 90)),
      ult: a.ult,
      guardGauge: a.guardGauge,
      guardBroken: a.guardBroken,
      transformed: a.transformed,
      transformName: a.transformed ? a.config.transformation?.name : undefined,
      transformRatio: a.transformed ? Math.max(0, a.transformFrames / tfTotal) : 0,
      comboCount: a.comboHitsDealt,
      state: a.state,
      x: a.x,
      y: a.y,
      facing: a.facing,
      guarding: a.state === 'guard',
      roundsWon: a.roundsWon,
      hurtbox: this.getHurtbox(a),
      hitbox,
    };
  }

  private emitHud(): void {
    if (!this.actors) return;
    this.events.onHudUpdate(
      this.buildRuntimeSnapshot(this.actors[0]),
      this.buildRuntimeSnapshot(this.actors[1]),
      this.roundTimer,
      this.round
    );
  }

  public startOnlineViewer(
    p1Config: FighterConfig,
    p2Config: FighterConfig,
    cellSize: number,
    roundsToWin: number,
    roundTime: number,
    localSlot: 0 | 1
  ): void {
    this.startMatch(p1Config, p2Config, 'online', cellSize, roundsToWin, roundTime);
    this.onlineViewerMode = true;
    this.onlineLocalSlot = localSlot;
    this.onlineMatchEndedEmitted = false;
  }

  public getOnlineSnapshot(roomId: string, tick: number, events: NetCombatEvent[]): MatchStatePayload | null {
    if (!this.actors) return null;
    const toNetFighter = (a: FighterActor): NetFighterSnapshot => ({
      ...this.buildRuntimeSnapshot(a),
      vx: Number(a.vx.toFixed(3)),
      vy: Number(a.vy.toFixed(3)),
      stateFrames: a.stateFrames,
      activeMove: a.activeMove,
      activeSpecialVariant: a.activeSpecialVariant,
      hitFlash: Number(a.hitFlash.toFixed(2)),
      crouching: a.crouching,
    });

    const projectiles: NetProjectileSnapshot[] = [];
    for (const p of this.projectilePool) {
      if (!p.active) continue;
      projectiles.push({
        x: Number(p.x.toFixed(3)),
        y: Number(p.y.toFixed(3)),
        vx: Number(p.vx.toFixed(3)),
        vy: Number(p.vy.toFixed(3)),
        radius: p.radius,
        colorHex: p.colorHex,
        vfxTheme: p.vfxTheme,
        projectileStyle: p.projectileStyle,
        isUltimate: p.isUltimate,
        ownerIdx: p.ownerIdx,
      });
    }

    return {
      roomId,
      tick,
      phase: this.phase,
      round: this.round,
      roundTimer: this.roundTimer,
      roundsToWin: this.roundsToWin,
      cameraX: Number(this.cameraX.toFixed(3)),
      cameraZoom: Number(this.cameraZoom.toFixed(3)),
      fighters: [toNetFighter(this.actors[0]), toNetFighter(this.actors[1])],
      projectiles,
      events,
    };
  }

  public updateOnlineViewer(rawDt: number): void {
    if (!this.actors || !this.onlineViewerMode) return;
    const clampedRaw = Math.min(0.05, Math.max(0, rawDt));
    const [a1, a2] = this.actors;
    for (const a of [a1, a2]) {
      if (this.phase === 'fight') {
        a.x = THREE.MathUtils.clamp(a.x + a.vx * clampedRaw * 0.45, -ARENA_HALF_WIDTH, ARENA_HALF_WIDTH);
        a.y = Math.max(GROUND_Y, a.y + a.vy * clampedRaw * 0.45);
        this.syncActorTransforms(a);
      }
      this.syncActorAnimator(a, clampedRaw, false);
    }
    const midX = THREE.MathUtils.clamp((a1.x + a2.x) * 0.5, -3.4, 3.4);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, midX, 1 - Math.exp(-10 * clampedRaw));
    const dist = Math.abs(a1.x - a2.x);
    const targetZoom = THREE.MathUtils.clamp(1.08 - dist * 0.015 + this.vfx.zoomBoost, 0.88, 1.24);
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, targetZoom, 1 - Math.exp(-8 * clampedRaw));
    if (this.showHitboxes) {
      this.renderDebugBoxes();
    }
  }

  public applyOnlineSnapshot(snap: MatchStatePayload): void {
    if (!this.actors || !this.onlineViewerMode) return;
    this.phase = snap.phase;
    this.round = snap.round;
    this.roundTimer = snap.roundTimer;
    this.roundsToWin = snap.roundsToWin;

    for (const idx of [0, 1] as const) {
      const a = this.actors[idx];
      const f = snap.fighters[idx];
      const prevState = a.state;
      const prevMove = a.activeMove;
      const wasTransformed = a.transformed;

      if (Math.hypot(a.x - f.x, a.y - f.y) > 1.8) {
        a.x = f.x;
        a.y = f.y;
      } else {
        a.x = THREE.MathUtils.lerp(a.x, f.x, 0.7);
        a.y = THREE.MathUtils.lerp(a.y, f.y, 0.7);
      }
      a.vx = f.vx;
      a.vy = f.vy;
      a.facing = f.facing;
      a.grounded = a.y <= GROUND_Y + 0.04;
      a.hp = f.hp;
      a.energy = f.energy;
      a.resourceStacks = f.resourceStacks;
      a.overheatFrames = f.resourceOverheated ? 10 : 0;
      a.ult = f.ult;
      a.guardGauge = f.guardGauge;
      a.guardBroken = f.guardBroken;
      a.roundsWon = f.roundsWon;
      a.comboHitsDealt = f.comboCount;
      a.hitFlash = f.hitFlash;
      a.crouching = f.crouching;
      a.activeMove = f.activeMove;
      a.activeSpecialVariant = f.activeSpecialVariant;
      a.stateFrames = f.stateFrames;

      if (f.transformed !== wasTransformed) {
        a.transformed = f.transformed;
        const sheet = this.bank.getSpritesheet(a.config, this.activeCellSize, f.transformed);
        if (sheet?.texture && typeof sheet.texture.clone === 'function' && typeof a.animator.setTexture === 'function') {
          a.animator.setTexture(sheet.texture);
        }
        if (f.transformed && a.config.transformation) {
          a.animator.setTransformTint(a.config.transformation.auraColorHex);
          this.vfx.spawnUltimateBurst(a.x, a.y + 1.0, a.config.transformation.auraColorHex);
        } else {
          a.animator.setTransformTint(null);
          this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.palette.hexAccent, 2.2);
        }
      }

      const forceAttackReset = Boolean(f.activeMove && (f.activeMove !== prevMove || f.stateFrames <= 2));
      if (f.state !== prevState || forceAttackReset) {
        a.state = f.state;
        a.animator.setState(f.state, forceAttackReset);
        if (f.activeMove && forceAttackReset) {
          const move = this.getMoveData(a, f.activeMove);
          if (f.activeMove === 'ultimate') {
            this.vfx.spawnUltimateBurst(a.x, a.y + 1.1, a.config.palette.hexPrimary);
          } else if (move.isBeam) {
            this.vfx.spawnBeam(a.x, a.y + move.offsetY, a.facing, move.rangeX, a.config.palette.hexPrimary);
          } else if (f.activeMove !== 'special') {
            this.vfx.spawnSlashArc(
              a.x,
              a.y + move.offsetY,
              a.facing,
              a.config.palette.hexAccent,
              f.activeMove === 'heavy' ? 1.45 : 1.05,
              a.config.visualProfile?.vfx.slashStyle ?? 'arc'
            );
          }
        }
      }
      this.syncActorTransforms(a);
    }

    // Sync active projectiles
    for (let i = 0; i < this.projectilePool.length; i++) {
      const slot = this.projectilePool[i];
      if (i < snap.projectiles.length) {
        const np = snap.projectiles[i];
        slot.active = true;
        slot.ownerIdx = np.ownerIdx;
        slot.x = np.x;
        slot.y = np.y;
        slot.vx = np.vx;
        slot.vy = np.vy;
        slot.radius = np.radius;
        slot.colorHex = np.colorHex;
        slot.vfxTheme = np.vfxTheme;
        slot.projectileStyle = np.projectileStyle;
        slot.isUltimate = np.isUltimate;
        slot.mesh.geometry = this.sharedProjGeos[np.projectileStyle] ?? this.sharedProjGeos.energy_orb;
        (slot.mesh.material as THREE.MeshBasicMaterial).color.setHex(np.colorHex);
        slot.mesh.scale.set((np.vx >= 0 ? 1 : -1) * np.radius, np.radius, 1);
        slot.mesh.position.set(np.x, np.y, 3.2);
        slot.mesh.visible = true;
        if (snap.tick % 2 === 0) {
          this.vfx.spawnProjectileTrail(np.x, np.y, np.vfxTheme, np.colorHex, np.colorHex);
        }
      } else {
        slot.active = false;
        slot.mesh.visible = false;
      }
    }

    for (const ev of snap.events) {
      if (ev.type === 'sfx') {
        this.audio.playSfx(ev.sfx as SoundEffectId);
      } else if (ev.type === 'damage') {
        this.events.onDamageNumber(ev.x, ev.y, ev.amount, ev.label);
        if (ev.amount > 0) {
          this.vfx.spawnHitSparks(ev.x, Math.max(GROUND_Y + 0.5, ev.y - 1.15), 0xfacc15, 11, 7);
          this.vfx.triggerImpact(ev.amount >= 18 ? 0.2 : 0.08, 0.1, 0.04);
        } else if (ev.label === 'PARADE !') {
          this.vfx.spawnShockwave(ev.x, Math.max(GROUND_Y + 0.8, ev.y - 1.1), 0xfacc15, 1.8);
        }
      } else if (ev.type === 'announcement') {
        this.events.onAnnouncement(ev.title, ev.sub ?? '');
      } else if (ev.type === 'rumble' && ev.slot === this.onlineLocalSlot) {
        this.events.onRumble(ev.intensity, ev.durationMs);
      } else if (ev.type === 'round_end') {
        this.events.onRoundEnd(ev.winnerIdx);
      } else if (ev.type === 'match_end' && !this.onlineMatchEndedEmitted) {
        this.onlineMatchEndedEmitted = true;
        this.events.onMatchEnd(ev.winnerIdx, ev.p1Rounds, ev.p2Rounds);
      }
    }

    this.emitHud();
  }

  private clearProjectiles(): void {
    for (const p of this.projectilePool) {
      p.active = false;
      p.mesh.visible = false;
    }
  }

  public disposeActors(): void {
    if (!this.actors) return;
    for (const a of this.actors) {
      this.scene.remove(a.group);
      a.spriteMesh.geometry.dispose();
      a.shadowMesh.geometry.dispose();
      (a.shadowMesh.material as THREE.Material).dispose();
      a.animator.dispose();
    }
    this.actors = null;
  }

  public dispose(): void {
    this.disposeActors();
    this.clearProjectiles();
    for (const p of this.projectilePool) {
      this.scene.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectilePool = [];
    for (const geo of Object.values(this.sharedProjGeos)) {
      geo.dispose();
    }
  }
}
