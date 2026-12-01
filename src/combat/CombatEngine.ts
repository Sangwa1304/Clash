import * as THREE from 'three';
import { SpriteAnimator, SpritesheetBank } from '../animations/spritesheetGenerator';
import { AudioEngine } from '../audio/AudioEngine';
import {
  AnimationState,
  FighterConfig,
  FighterRuntimeSnapshot,
  GameMode,
  HitboxRect,
  InputState,
  MoveFrameData,
} from '../core/types';
import { VFXSystem } from '../effects/VFXSystem';

export const GROUND_Y = -2.45;
export const ARENA_HALF_WIDTH = 9.0;
const FIXED_STEP = 1 / 60;

interface Projectile {
  ownerIdx: 0 | 1;
  mesh: THREE.Mesh;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  damage: number;
  knockbackX: number;
  knockbackY: number;
  hitstun: number;
  blockstun: number;
  life: number;
  colorHex: number;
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
  ult: number;
  roundsWon: number;
  state: AnimationState;
  stateFrames: number;
  activeMove: 'light' | 'heavy' | 'combo' | 'special' | 'ultimate' | null;
  moveHasHit: boolean;
  comboBuffer: boolean;
  stunFrames: number;
  invulnFrames: number;
  guardFrames: number;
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

export class CombatEngine {
  private readonly scene: THREE.Scene;
  private readonly bank: SpritesheetBank;
  private readonly vfx: VFXSystem;
  private readonly audio: AudioEngine;
  private readonly events: CombatEvents;

  public actors: [FighterActor, FighterActor] | null = null;
  private projectiles: Projectile[] = [];
  private debugGroup = new THREE.Group();
  private showHitboxes = false;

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

  public phase: 'intro' | 'fight' | 'round_over' | 'match_over' | 'paused' = 'intro';
  private phaseTimer = 0;
  private trainingDummyMode: 'stand' | 'guard' | 'ai' = 'stand';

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

    this.mode = mode;
    this.round = 1;
    this.roundsToWin = mode === 'training' ? 99 : roundsToWin;
    this.roundTimeMax = roundTime;
    this.roundTimer = roundTime;
    this.secondAccum = 0;
    this.hitstopFrames = 0;
    this.slowMoTimer = 0;
    this.slowMoFactor = 1;
    this.cameraX = 0;
    this.cameraZoom = 1;

    const a1 = this.createActor(0, p1Config, -3.5, 1, cellSize);
    const a2 = this.createActor(1, p2Config, 3.5, -1, cellSize);
    this.actors = [a1, a2];

    this.startRound();
  }

  public resetTrainingPositions(): void {
    if (!this.actors) return;
    const [a1, a2] = this.actors;
    this.resetActorForRound(a1, -3.5, 1);
    this.resetActorForRound(a2, 3.5, -1);
    a1.energy = 100;
    a1.ult = 100;
    a2.energy = 100;
    a2.ult = 100;
    this.clearProjectiles();
    this.phase = 'fight';
    this.events.onAnnouncement('ENTRAÎNEMENT', 'Réinitialisé');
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
    // Shift geometry up so y=0 is right under the character's feet (groundY in cell is 0.88 from top -> 0.12 from bottom)
    geo.translate(0, spriteSize * 0.38, 0);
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
      energy: this.mode === 'training' ? 100 : 25,
      ult: this.mode === 'training' ? 100 : 0,
      roundsWon: 0,
      state: 'idle',
      stateFrames: 0,
      activeMove: null,
      moveHasHit: false,
      comboBuffer: false,
      stunFrames: 0,
      invulnFrames: 0,
      guardFrames: 0,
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
    a.state = 'idle';
    a.stateFrames = 0;
    a.activeMove = null;
    a.moveHasHit = false;
    a.comboBuffer = false;
    a.stunFrames = 0;
    a.invulnFrames = 0;
    a.guardFrames = 0;
    a.crouching = false;
    a.hitFlash = 0;
    a.comboHitsReceived = 0;
    a.comboHitsDealt = 0;
    a.comboResetTimer = 0;
    a.dashTimer = 0;
    a.animator.setState('idle', true);
    a.group.position.set(a.x, a.y, a.index === 0 ? 0.2 : 0.1);
    a.spriteMesh.scale.x = a.facing;
  }

  private startRound(): void {
    if (!this.actors) return;
    this.clearProjectiles();
    this.resetActorForRound(this.actors[0], -3.5, 1);
    this.resetActorForRound(this.actors[1], 3.5, -1);

    if (this.mode === 'training') {
      this.actors[0].energy = 100;
      this.actors[0].ult = 100;
      this.phase = 'fight';
      this.events.onAnnouncement('ENTRAÎNEMENT', 'Libre');
    } else {
      this.roundTimer = this.roundTimeMax;
      this.secondAccum = 0;
      this.phase = 'intro';
      this.phaseTimer = 1.45;
      this.audio.playSfx('round_start');
      this.events.onAnnouncement(`ROUND ${this.round}`, 'PRÉPAREZ-VOUS');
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

    if (this.slowMoTimer > 0) {
      this.slowMoTimer -= rawDt;
      if (this.slowMoTimer <= 0) this.slowMoFactor = 1;
    }

    const dt = rawDt * this.slowMoFactor;
    this.accumulator += dt;

    while (this.accumulator >= FIXED_STEP) {
      this.fixedTick(p1Input, p2Input);
      this.accumulator -= FIXED_STEP;
    }

    // Smoothly animate sprite UVs & visual camera tracking
    const [a1, a2] = this.actors;
    a1.animator.update(dt);
    a2.animator.update(dt);
    a1.animator.setHitFlash(a1.hitFlash);
    a2.animator.setHitFlash(a2.hitFlash);

    const midX = THREE.MathUtils.clamp((a1.x + a2.x) * 0.5, -3.4, 3.4);
    this.cameraX = THREE.MathUtils.lerp(this.cameraX, midX, 1 - Math.exp(-8 * rawDt));

    const dist = Math.abs(a1.x - a2.x);
    const targetZoom = THREE.MathUtils.clamp(1.08 - dist * 0.015 + this.vfx.zoomBoost, 0.88, 1.24);
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, targetZoom, 1 - Math.exp(-7 * rawDt));

    if (this.showHitboxes) {
      this.renderDebugBoxes();
    }
  }

  private fixedTick(p1Input: InputState, p2Input: InputState): void {
    if (!this.actors) return;
    const [a1, a2] = this.actors;

    if (this.phase === 'intro') {
      this.phaseTimer -= FIXED_STEP;
      if (this.phaseTimer <= 0.4 && this.phaseTimer + FIXED_STEP > 0.4) {
        this.events.onAnnouncement('FIGHT !');
      }
      if (this.phaseTimer <= 0) {
        this.phase = 'fight';
        this.events.onAnnouncement('');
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

    if (this.hitstopFrames > 0) {
      this.hitstopFrames--;
      return;
    }

    // Active Fight tick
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
            pause: false,
            justJump: false,
            justLight: false,
            justHeavy: false,
            justSpecial: false,
            justUltimate: false,
            justPause: false,
            justDashLeft: false,
            justDashRight: false,
          }
        : p2Input;

    this.stepFighter(a1, a2, p1Input);
    this.stepFighter(a2, a1, effectiveP2);
    this.resolvePushbox(a1, a2);
    this.resolveMeleeHits(a1, a2);
    this.resolveMeleeHits(a2, a1);
    this.stepProjectiles(a1, a2);

    // Passive energy & training auto-regen
    a1.energy = Math.min(100, a1.energy + 0.035);
    a2.energy = Math.min(100, a2.energy + 0.035);

    if (this.mode === 'training') {
      if (a2.stunFrames === 0 && a2.state !== 'hit' && a2.state !== 'knockback') {
        a2.hp = Math.min(a2.config.maxHp, a2.hp + 0.35);
      }
      a1.energy = Math.max(a1.energy, 100);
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

  private stepFighter(a: FighterActor, opp: FighterActor, input: InputState): void {
    a.stateFrames++;
    if (a.invulnFrames > 0) a.invulnFrames--;
    if (a.hitFlash > 0) a.hitFlash = Math.max(0, a.hitFlash - FIXED_STEP * 6);
    if (a.comboResetTimer > 0) {
      a.comboResetTimer--;
      if (a.comboResetTimer === 0) {
        a.comboHitsReceived = 0;
        a.comboHitsDealt = 0;
      }
    }

    // Stun / Knockback / Knockdown / Getup states
    if (a.state === 'hit') {
      a.stunFrames--;
      a.vx *= 0.86;
      if (a.stunFrames <= 0) {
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
      const move = a.config.moves[a.activeMove];
      const total = move.startup + move.active + move.recovery;

      // Allow Light -> Combo buffer
      if (a.activeMove === 'light' && input.justLight && a.stateFrames >= 3) {
        a.comboBuffer = true;
      }

      if (a.stateFrames === move.startup) {
        this.onMoveActiveStart(a, opp, a.activeMove, move);
      }

      a.vx *= 0.85;
      this.applyPhysics(a);

      if (a.activeMove === 'light' && a.comboBuffer && a.stateFrames >= move.startup + move.active) {
        a.comboBuffer = false;
        this.startAttack(a, opp, 'combo');
        return;
      }

      if (a.stateFrames >= total) {
        a.activeMove = null;
        this.setActorState(a, a.grounded ? 'idle' : 'fall');
      }
      return;
    }

    // Auto-face opponent when idle/moving on ground
    if (a.grounded) {
      a.facing = opp.x >= a.x ? 1 : -1;
    }

    // Guarding
    if (input.guard && a.grounded) {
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

    // Attack triggers
    if (input.justUltimate && a.ult >= 100) {
      this.startAttack(a, opp, 'ultimate');
      this.applyPhysics(a);
      return;
    }
    if (input.justSpecial && a.energy >= 25) {
      this.startAttack(a, opp, 'special');
      this.applyPhysics(a);
      return;
    }
    if (input.justHeavy) {
      this.startAttack(a, opp, 'heavy');
      this.applyPhysics(a);
      return;
    }
    if (input.justLight) {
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
    if (input.justJump && a.jumpsLeft > 0) {
      const wasGrounded = a.grounded;
      a.vy = a.config.jumpForce * (wasGrounded ? 1 : 0.9);
      a.grounded = false;
      a.jumpsLeft--;
      this.setActorState(a, 'jump');
      this.audio.playSfx('jump');
      this.vfx.spawnDustPuff(a.x, a.y, -a.facing, wasGrounded ? 6 : 4);
    }

    // Horizontal Movement + Dash Detection
    const now = performance.now();
    if (input.justDashLeft || input.justDashRight) {
      const dir = input.justDashRight ? 1 : -1;
      a.dashTimer = 18;
      a.lastDashDir = dir;
      this.audio.playSfx('dash');
      this.vfx.spawnDustPuff(a.x, a.y, -dir, 5);
    } else if ((input.left || input.right) && Math.abs(input.moveX) > 0.2) {
      const dir = input.moveX > 0 ? 1 : -1;
      if (dir !== a.lastTapDir && now - a.lastTapTime < 220) {
        // double-tap edge handled via InputManager justDash, keep smooth run
      }
      a.lastTapDir = dir;
      a.lastTapTime = now;
    }

    const moveDir = Math.abs(input.moveX) > 0.15 ? input.moveX : input.right ? 1 : input.left ? -1 : 0;
    const isRunning = a.dashTimer > 0 || Math.abs(moveDir) > 0.85;
    if (a.dashTimer > 0) a.dashTimer--;

    if (Math.abs(moveDir) > 0.1) {
      const speed = isRunning ? a.config.runSpeed : a.config.walkSpeed;
      a.vx = moveDir * speed;
      if (a.grounded) {
        this.setActorState(a, isRunning ? 'run' : 'walk');
        a.stepTick++;
        if (a.stepTick % (isRunning ? 12 : 18) === 0) {
          this.audio.playSfx('step');
        }
      }
    } else {
      a.vx *= a.grounded ? 0.65 : 0.92;
      if (a.grounded && Math.abs(a.vx) < 0.25) {
        a.vx = 0;
        this.setActorState(a, 'idle');
      }
    }

    this.applyPhysics(a);

    if (!a.grounded && a.vy < -0.5 && a.state !== 'fall') {
      this.setActorState(a, 'fall');
    }
  }

  private startAttack(
    a: FighterActor,
    opp: FighterActor,
    moveKey: 'light' | 'heavy' | 'combo' | 'special' | 'ultimate'
  ): void {
    a.facing = opp.x >= a.x ? 1 : -1;
    a.activeMove = moveKey;
    a.moveHasHit = false;
    a.comboBuffer = false;
    this.setActorState(a, moveKey, true);

    if (moveKey === 'special') {
      a.energy = Math.max(0, a.energy - 25);
      this.audio.playSfx('charge');
      this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.palette.hexPrimary, 1.8);
    } else if (moveKey === 'ultimate') {
      a.ult = 0;
      a.invulnFrames = 26;
      this.slowMoTimer = 0.42;
      this.slowMoFactor = 0.28;
      this.audio.playSfx('ultimate');
      this.vfx.spawnUltimateBurst(a.x, a.y + 1.1, a.config.palette.hexPrimary);
      this.events.onAnnouncement(`${a.config.ultimateName.toUpperCase()} !`, a.config.name);
      setTimeout(() => {
        if (this.phase === 'fight') this.events.onAnnouncement('');
      }, 950);
    } else {
      this.audio.playSfx('sword_slash');
    }
  }

  private onMoveActiveStart(
    a: FighterActor,
    opp: FighterActor,
    moveKey: 'light' | 'heavy' | 'combo' | 'special' | 'ultimate',
    move: MoveFrameData
  ): void {
    if (move.lungeX) {
      a.vx = a.facing * move.lungeX * 14;
    }

    if (moveKey === 'light' || moveKey === 'heavy' || moveKey === 'combo') {
      this.vfx.spawnSlashArc(
        a.x,
        a.y + move.offsetY,
        a.facing,
        a.config.palette.hexAccent,
        moveKey === 'heavy' ? 1.45 : 1.05
      );
    }

    if (move.isTeleport) {
      this.vfx.spawnShockwave(a.x, a.y + 1.0, a.config.palette.hexPrimary, 2.0);
      this.audio.playSfx('teleport');
      const targetX = THREE.MathUtils.clamp(opp.x + a.facing * 1.35, -ARENA_HALF_WIDTH + 0.5, ARENA_HALF_WIDTH - 0.5);
      a.x = targetX;
      a.facing = opp.x >= a.x ? 1 : -1;
      this.vfx.spawnHitSparks(a.x, a.y + 1.0, a.config.palette.hexPrimary, 10, 6);
    }

    if (move.isProjectile) {
      this.spawnProjectile(a, move, moveKey === 'ultimate');
    } else if (move.isBeam) {
      this.audio.playSfx('explosion');
      this.vfx.spawnShockwave(a.x + a.facing * 2.5, a.y + 1.1, a.config.palette.hexAccent, 3.8);
      this.vfx.spawnHitSparks(a.x + a.facing * 3.5, a.y + 1.1, 0xffffff, 20, 9);
    } else if (move.isArea) {
      const sfx =
        a.config.element === 'Foudre'
          ? 'lightning'
          : a.config.element === 'Feu'
          ? 'fire'
          : 'explosion';
      this.audio.playSfx(sfx);
      this.vfx.spawnShockwave(a.x, a.y + 0.9, a.config.palette.hexPrimary, moveKey === 'ultimate' ? 4.8 : 2.8);
      this.vfx.spawnHitSparks(a.x, a.y + 1.0, a.config.palette.hexAccent, 18, 8.5);
    }
  }

  private spawnProjectile(a: FighterActor, move: MoveFrameData, isUltimate: boolean): void {
    const colorHex = a.config.palette.hexPrimary;
    const isSpread = a.config.id === 'yuki' && !isUltimate;
    const angles = isSpread ? [-0.14, 0, 0.14] : [0];

    this.audio.playSfx(a.config.element === 'Feu' ? 'fire' : 'projectile');

    for (const ang of angles) {
      const radius = isUltimate ? 0.58 : isSpread ? 0.22 : 0.34;
      const geo = new THREE.CircleGeometry(radius, 18);
      const mat = new THREE.MeshBasicMaterial({ color: colorHex });
      const mesh = new THREE.Mesh(geo, mat);
      const startX = a.x + a.facing * 0.95;
      const startY = a.y + 1.05;
      mesh.position.set(startX, startY, 3.2);
      this.scene.add(mesh);

      const speed = isUltimate ? 15.5 : 11.2;
      this.projectiles.push({
        ownerIdx: a.index,
        mesh,
        x: startX,
        y: startY,
        vx: Math.cos(ang) * a.facing * speed,
        vy: Math.sin(ang) * speed,
        radius,
        damage: isSpread ? move.damage / 2.2 : move.damage,
        knockbackX: move.knockbackX,
        knockbackY: move.knockbackY,
        hitstun: move.hitstun,
        blockstun: move.blockstun,
        life: 1.8,
        colorHex,
        isUltimate,
      });
    }
  }

  private resolveMeleeHits(attacker: FighterActor, defender: FighterActor): void {
    if (!attacker.activeMove || attacker.moveHasHit) return;
    const move = attacker.config.moves[attacker.activeMove];
    if (move.isProjectile) return;

    if (attacker.stateFrames < move.startup || attacker.stateFrames >= move.startup + move.active) {
      return;
    }

    const hitbox = this.getActiveHitbox(attacker, move);
    const hurtbox = this.getHurtbox(defender);

    if (this.rectsOverlap(hitbox, hurtbox)) {
      attacker.moveHasHit = true;
      this.applyHit(
        attacker,
        defender,
        move.damage,
        move.knockbackX,
        move.knockbackY,
        move.hitstun,
        move.blockstun,
        attacker.activeMove === 'heavy' || attacker.activeMove === 'ultimate' || Boolean(move.isLauncher),
        attacker.activeMove === 'ultimate'
      );
      attacker.energy = Math.min(100, attacker.energy + move.energyGain);
      attacker.ult = Math.min(100, attacker.ult + move.ultGain);
    }
  }

  private stepProjectiles(a1: FighterActor, a2: FighterActor): void {
    const actors = [a1, a2];
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.x += p.vx * FIXED_STEP;
      p.y += p.vy * FIXED_STEP;
      p.life -= FIXED_STEP;
      p.mesh.position.set(p.x, p.y, 3.2);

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
          p.knockbackX,
          p.knockbackY,
          p.hitstun,
          p.blockstun,
          p.isUltimate,
          p.isUltimate
        );
        this.vfx.spawnHitSparks(p.x, p.y, p.colorHex, p.isUltimate ? 22 : 12, 8);
        if (p.isUltimate) this.vfx.spawnShockwave(p.x, p.y, p.colorHex, 3.8);
        this.removeProjectile(i);
        continue;
      }

      if (p.life <= 0 || Math.abs(p.x) > ARENA_HALF_WIDTH + 3.5) {
        this.removeProjectile(i);
      }
    }
  }

  private applyHit(
    attacker: FighterActor,
    defender: FighterActor,
    rawDamage: number,
    kbX: number,
    kbY: number,
    hitstun: number,
    blockstun: number,
    launchOrHeavy: boolean,
    isUltimate: boolean
  ): void {
    if (defender.invulnFrames > 0 || defender.state === 'knockdown') return;

    const pushDir = attacker.x <= defender.x ? 1 : -1;
    const isGuarding = defender.state === 'guard' && defender.facing !== pushDir;

    if (isGuarding) {
      const isParry = defender.guardFrames <= 8;
      const chip = isParry ? 0 : rawDamage * 0.18;
      defender.hp = Math.max(1, defender.hp - chip);
      defender.vx = pushDir * kbX * (isParry ? 0.4 : 0.7);
      defender.stunFrames = isParry ? 2 : blockstun;
      defender.energy = Math.min(100, defender.energy + (isParry ? 18 : 6));
      this.hitstopFrames = isParry ? 5 : 2;
      this.audio.playSfx(isParry ? 'parry' : 'block');
      this.vfx.spawnShockwave(defender.x + defender.facing * 0.4, defender.y + 1.0, isParry ? 0xfacc15 : 0x94a3b8, 1.5);
      this.events.onDamageNumber(
        defender.x,
        defender.y + 2.2,
        Math.round(chip),
        isParry ? 'PARADE !' : 'GARDE'
      );
      return;
    }

    // Combo damage scaling (keeps long combos fair)
    const scale = Math.max(0.45, 1 - defender.comboHitsReceived * 0.08);
    const dmg = rawDamage * scale;

    // Hyper-armor check (Tekko/Akuma heavy/special)
    const activeData = defender.activeMove ? defender.config.moves[defender.activeMove] : null;
    const hasArmor = Boolean(activeData?.hasArmor) && !isUltimate;

    defender.hp = Math.max(0, defender.hp - dmg);
    defender.hitFlash = 1;
    defender.energy = Math.min(100, defender.energy + 7);
    defender.ult = Math.min(100, defender.ult + 9);
    attacker.ult = Math.min(100, attacker.ult + 6);

    defender.comboHitsReceived++;
    attacker.comboHitsDealt++;
    defender.comboResetTimer = 75;
    attacker.comboResetTimer = 75;

    this.events.onDamageNumber(
      defender.x,
      defender.y + 2.2,
      Math.round(dmg),
      attacker.comboHitsDealt >= 2 ? `${attacker.comboHitsDealt} HITS` : undefined
    );

    if (!hasArmor) {
      defender.activeMove = null;
      const weightInv = 1 / defender.config.weight;
      defender.vx = pushDir * kbX * weightInv;
      if (launchOrHeavy || kbY >= 3.2 || !defender.grounded) {
        defender.vy = Math.max(defender.vy, kbY * weightInv);
        defender.grounded = false;
        defender.stunFrames = Math.max(hitstun, 24);
        this.setActorState(defender, 'knockback', true);
      } else {
        defender.stunFrames = hitstun;
        this.setActorState(defender, 'hit', true);
      }
    }

    this.hitstopFrames = isUltimate ? 9 : launchOrHeavy ? 5 : 2;
    this.audio.playSfx(isUltimate ? 'explosion' : launchOrHeavy ? 'heavy_hit' : 'light_hit');
    this.vfx.spawnHitSparks(
      defender.x,
      defender.y + 1.05,
      attacker.config.palette.hexAccent,
      isUltimate ? 24 : launchOrHeavy ? 15 : 9,
      launchOrHeavy ? 8.5 : 6
    );
    this.vfx.triggerImpact(isUltimate ? 0.36 : launchOrHeavy ? 0.2 : 0.08, isUltimate ? 0.35 : 0.1, isUltimate ? 0.14 : 0.03);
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
    this.phase = 'round_over';
    this.phaseTimer = 2.4;
    this.events.onAnnouncement('K.O. !', `${winner.config.name} REMPORTE LE ROUND`);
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
      this.events.onAnnouncement('TEMPS ÉCOULÉ', 'ÉGALITÉ');
      this.events.onRoundEnd('draw');
    } else {
      const winner = p1Pct > p2Pct ? a1 : a2;
      const loser = winner === a1 ? a2 : a1;
      winner.roundsWon++;
      this.setActorState(winner, 'victory', true);
      this.setActorState(loser, 'defeat', true);
      this.events.onAnnouncement('TEMPS ÉCOULÉ', `${winner.config.name} GAGNE`);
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
    a.spriteMesh.scale.x = a.facing;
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
    const startX = a.facing === 1 ? a.x + 0.15 : a.x - 0.15 - move.rangeX;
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
        const move = a.config.moves[a.activeMove];
        if (a.stateFrames >= move.startup && a.stateFrames < move.startup + move.active) {
          addRect(this.getActiveHitbox(a, move), 0xff4b5c);
        }
      }
    }
  }

  private emitHud(): void {
    if (!this.actors) return;
    const toSnap = (a: FighterActor): FighterRuntimeSnapshot => {
      let hitbox: HitboxRect | null = null;
      if (a.activeMove) {
        const move = a.config.moves[a.activeMove];
        if (a.stateFrames >= move.startup && a.stateFrames < move.startup + move.active) {
          hitbox = this.getActiveHitbox(a, move);
        }
      }
      return {
        id: a.config.id,
        name: a.config.name,
        hp: a.hp,
        maxHp: a.config.maxHp,
        energy: a.energy,
        ult: a.ult,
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
    };

    this.events.onHudUpdate(toSnap(this.actors[0]), toSnap(this.actors[1]), this.roundTimer, this.round);
  }

  private removeProjectile(idx: number): void {
    const p = this.projectiles[idx];
    this.scene.remove(p.mesh);
    p.mesh.geometry.dispose();
    (p.mesh.material as THREE.Material).dispose();
    this.projectiles.splice(idx, 1);
  }

  private clearProjectiles(): void {
    while (this.projectiles.length > 0) {
      this.removeProjectile(this.projectiles.length - 1);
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
}
