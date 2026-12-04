import {
  AnimationState,
  FighterId,
  FighterRuntimeSnapshot,
  InputState,
  MoveKey,
  ProjectileVisual,
  StageId,
  VfxTheme,
} from '../core/types';

export type RoomVisibility = 'public' | 'private';
export type RoomPhase = 'waiting' | 'countdown' | 'fighting' | 'finished';

export interface OnlinePlayerSlot {
  clientId: string;
  slot: 0 | 1;
  name: string;
  fighterId: FighterId;
  ready: boolean;
  connected: boolean;
  rematch: boolean;
  pingMs: number;
}

export interface PublicRoomSummary {
  id: string;
  code: string;
  name: string;
  stageId: StageId;
  roundsToWin: number;
  roundTime: number;
  phase: RoomPhase;
  playerCount: number;
  maxPlayers: 2;
  visibility: RoomVisibility;
  createdAt: number;
  hostName: string;
  hostFighterId: FighterId;
  guestName?: string;
  guestFighterId?: FighterId;
}

export interface RoomState {
  id: string;
  code: string;
  name: string;
  stageId: StageId;
  roundsToWin: number;
  roundTime: number;
  phase: RoomPhase;
  visibility: RoomVisibility;
  countdownSec: number;
  players: [OnlinePlayerSlot | null, OnlinePlayerSlot | null];
  lastWinnerSlot: 0 | 1 | null;
}

export interface NetFighterSnapshot extends FighterRuntimeSnapshot {
  vx: number;
  vy: number;
  stateFrames: number;
  activeMove: MoveKey | null;
  activeSpecialVariant: number;
  hitFlash: number;
  crouching: boolean;
}

export interface NetProjectileSnapshot {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  colorHex: number;
  vfxTheme: VfxTheme;
  projectileStyle: ProjectileVisual;
  isUltimate: boolean;
  ownerIdx: 0 | 1;
}

export type NetCombatEvent =
  | { type: 'sfx'; sfx: string }
  | { type: 'damage'; x: number; y: number; amount: number; label?: string }
  | { type: 'rumble'; slot: 0 | 1; intensity: number; durationMs: number }
  | { type: 'announcement'; title: string; sub?: string }
  | { type: 'round_end'; winnerIdx: 0 | 1 | 'draw' }
  | { type: 'match_end'; winnerIdx: 0 | 1; p1Rounds: number; p2Rounds: number };

export interface MatchStatePayload {
  roomId: string;
  tick: number;
  phase: 'intro' | 'fight' | 'round_over' | 'match_over' | 'paused';
  round: number;
  roundTimer: number;
  roundsToWin: number;
  cameraX: number;
  cameraZoom: number;
  fighters: [NetFighterSnapshot, NetFighterSnapshot];
  projectiles: NetProjectileSnapshot[];
  events: NetCombatEvent[];
}

export interface MultiplayerServerStats {
  onlinePlayers: number;
  openRooms: number;
  queueSize: number;
}

export type ClientToServerMessage =
  | { type: 'hello'; name?: string }
  | { type: 'rooms:subscribe' }
  | {
      type: 'room:create';
      roomName?: string;
      playerName: string;
      fighterId: FighterId;
      stageId: StageId;
      roundsToWin?: number;
      roundTime?: number;
      visibility?: RoomVisibility;
    }
  | {
      type: 'room:join';
      roomId?: string;
      code?: string;
      playerName: string;
      fighterId: FighterId;
    }
  | { type: 'room:leave' }
  | { type: 'room:update_fighter'; fighterId: FighterId }
  | { type: 'room:update_stage'; stageId: StageId }
  | { type: 'room:ready'; ready: boolean }
  | { type: 'matchmaking:random'; playerName: string; fighterId: FighterId }
  | { type: 'matchmaking:cancel' }
  | { type: 'match:input'; seq: number; input: InputState }
  | { type: 'match:rematch' }
  | { type: 'match:forfeit' }
  | { type: 'ping'; t: number };

export type ServerToClientMessage =
  | { type: 'welcome'; clientId: string; stats: MultiplayerServerStats }
  | {
      type: 'rooms:list';
      rooms: PublicRoomSummary[];
      queueSize: number;
      onlinePlayers: number;
    }
  | { type: 'room:state'; room: RoomState; yourSlot: 0 | 1 }
  | { type: 'room:closed'; reason: string }
  | {
      type: 'matchmaking:status';
      searching: boolean;
      queueSize: number;
      message?: string;
    }
  | {
      type: 'match:start';
      roomId: string;
      yourSlot: 0 | 1;
      p1: FighterId;
      p2: FighterId;
      p1Name: string;
      p2Name: string;
      stageId: StageId;
      roundsToWin: number;
      roundTime: number;
    }
  | { type: 'match:state'; state: MatchStatePayload }
  | {
      type: 'match:ended';
      roomId: string;
      winnerSlot: 0 | 1;
      reason: 'ko' | 'time' | 'forfeit' | 'disconnect';
      p1Rounds: number;
      p2Rounds: number;
    }
  | { type: 'error'; message: string }
  | { type: 'pong'; t: number };

export function createNeutralInput(): InputState {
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
  };
}

export function isValidAnimState(s: unknown): s is AnimationState {
  return typeof s === 'string' && s.length > 0 && s.length <= 24;
}
