import * as THREE from 'three';
import { SpritesheetBank } from '../animations/spritesheetGenerator';
import { AudioEngine, SoundEffectId } from '../audio/AudioEngine';
import { findFighterById } from '../characters/roster';
import { CombatEngine } from '../combat/CombatEngine';
import { FighterId, InputState, StageId } from '../core/types';
import { VFXSystem } from '../effects/VFXSystem';
import {
  ClientToServerMessage,
  NetCombatEvent,
  OnlinePlayerSlot,
  PublicRoomSummary,
  RoomPhase,
  RoomState,
  RoomVisibility,
  ServerToClientMessage,
  createNeutralInput,
} from '../multiplayer/protocol';

export interface ClientTransport {
  send(payload: string): void;
  close?: () => void;
}

interface ConnectedClient {
  id: string;
  name: string;
  transport: ClientTransport;
  roomId: string | null;
  pingMs: number;
  msgCount: number;
  msgWindowStart: number;
}

interface PlayerRuntimeInput {
  held: InputState;
  edges: InputState;
  seq: number;
}

interface ServerRoom {
  id: string;
  code: string;
  name: string;
  stageId: StageId;
  roundsToWin: number;
  roundTime: number;
  phase: RoomPhase;
  visibility: RoomVisibility;
  countdownSec: number;
  createdAt: number;
  lastWinnerSlot: 0 | 1 | null;
  players: [OnlinePlayerSlot | null, OnlinePlayerSlot | null];
  inputs: [PlayerRuntimeInput, PlayerRuntimeInput];
  countdownTimer: ReturnType<typeof setInterval> | null;
  engine: CombatEngine | null;
  scene: THREE.Scene | null;
  vfx: VFXSystem | null;
  tickCount: number;
  pendingEvents: NetCombatEvent[];
}

interface QueueEntry {
  clientId: string;
  fighterId: FighterId;
  joinedAt: number;
}

const STAGE_IDS: readonly StageId[] = [
  'ninja_temple',
  'futuristic_city',
  'burning_volcano',
  'mystic_forest',
  'celestial_arena',
  'shadow_palace',
];
const VALID_STAGE_IDS = new Set<StageId>(STAGE_IDS);
const MAX_ROOMS = 100;
const DUMMY_TEXTURE = new THREE.Texture();

class HeadlessAudioBridge extends AudioEngine {
  private readonly sink: (sfx: SoundEffectId) => void;

  constructor(sink: (sfx: SoundEffectId) => void) {
    super();
    this.sink = sink;
  }

  public override playSfx(id: SoundEffectId): void {
    this.sink(id);
  }

  public override playWeaponSfx(weapon: 'blade' | 'fist' | 'heavy' | 'wind', isHeavy: boolean): void {
    if (weapon === 'blade') this.sink('weapon_blade');
    else if (weapon === 'heavy') this.sink('weapon_heavy');
    else if (weapon === 'wind') this.sink('weapon_wind');
    else this.sink('weapon_fist');
    if (isHeavy) this.sink('heavy_hit');
  }
}

function createHeadlessSpritesheetBank(): SpritesheetBank {
  return {
    getSpritesheet: () => ({
      texture: DUMMY_TEXTURE,
      cellSize: 128,
      portraitUrl: '',
      isExternal: false,
    }),
  } as unknown as SpritesheetBank;
}

function sanitizeText(raw: unknown, fallback: string, maxLen: number): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[<>&"'`\u0000-\u001F\u007F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : fallback;
}

function sanitizeInputState(raw: unknown): InputState {
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<InputState>;
  const moveXRaw = typeof src.moveX === 'number' && Number.isFinite(src.moveX) ? src.moveX : 0;
  return {
    moveX: Math.max(-1, Math.min(1, moveXRaw)),
    left: Boolean(src.left),
    right: Boolean(src.right),
    jump: Boolean(src.jump),
    crouch: Boolean(src.crouch),
    guard: Boolean(src.guard),
    light: Boolean(src.light),
    heavy: Boolean(src.heavy),
    special: Boolean(src.special),
    ultimate: Boolean(src.ultimate),
    throwBtn: Boolean(src.throwBtn),
    transformBtn: Boolean(src.transformBtn),
    pause: false,
    justJump: Boolean(src.justJump),
    justGuard: Boolean(src.justGuard),
    justLight: Boolean(src.justLight),
    justHeavy: Boolean(src.justHeavy),
    justSpecial: Boolean(src.justSpecial),
    justUltimate: Boolean(src.justUltimate),
    justThrow: Boolean(src.justThrow),
    justTransform: Boolean(src.justTransform),
    justPause: false,
    justDashLeft: Boolean(src.justDashLeft),
    justDashRight: Boolean(src.justDashRight),
  };
}

function mergeInputEdges(target: InputState, incoming: InputState): void {
  target.justJump = target.justJump || incoming.justJump;
  target.justGuard = Boolean(target.justGuard || incoming.justGuard);
  target.justLight = target.justLight || incoming.justLight;
  target.justHeavy = target.justHeavy || incoming.justHeavy;
  target.justSpecial = target.justSpecial || incoming.justSpecial;
  target.justUltimate = target.justUltimate || incoming.justUltimate;
  target.justThrow = Boolean(target.justThrow || incoming.justThrow);
  target.justTransform = Boolean(target.justTransform || incoming.justTransform);
  target.justDashLeft = target.justDashLeft || incoming.justDashLeft;
  target.justDashRight = target.justDashRight || incoming.justDashRight;
}

function generateCode(existingCodes: Set<string>): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return String(Date.now()).slice(-6);
}

export class MultiplayerManager {
  private readonly clients = new Map<string, ConnectedClient>();
  private readonly rooms = new Map<string, ServerRoom>();
  private randomQueue: QueueEntry[] = [];
  private simTimer: ReturnType<typeof setInterval> | null = null;
  private nextClientSeq = 1;
  private nextRoomSeq = 1;
  private readonly countdownStepMs: number;
  private readonly headlessBank = createHeadlessSpritesheetBank();

  constructor(opts: { countdownStepMs?: number } = {}) {
    this.countdownStepMs = opts.countdownStepMs ?? 700;
  }

  public registerClient(transport: ClientTransport, initialName = 'Shinobi'): string {
    const id = `cli_${this.nextClientSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const client: ConnectedClient = {
      id,
      name: sanitizeText(initialName, 'Shinobi', 24),
      transport,
      roomId: null,
      pingMs: 0,
      msgCount: 0,
      msgWindowStart: Date.now(),
    };
    this.clients.set(id, client);
    this.sendToClient(id, {
      type: 'welcome',
      clientId: id,
      stats: this.getStats(),
    });
    this.sendToClient(id, {
      type: 'rooms:list',
      rooms: this.getPublicRooms(),
      queueSize: this.randomQueue.length,
      onlinePlayers: this.clients.size,
    });
    return id;
  }

  public unregisterClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    this.removeFromQueue(clientId);
    if (client.roomId) {
      this.leaveRoomInternal(clientId, 'disconnect');
    }
    this.clients.delete(clientId);
    this.broadcastRoomsList();
  }

  public handleMessage(clientId: string, rawPayload: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;

    const now = Date.now();
    if (now - client.msgWindowStart > 1000) {
      client.msgWindowStart = now;
      client.msgCount = 0;
    }
    client.msgCount++;
    if (client.msgCount > 220) {
      return;
    }

    let msg: ClientToServerMessage;
    try {
      msg = JSON.parse(rawPayload) as ClientToServerMessage;
    } catch {
      this.sendError(clientId, 'Message réseau invalide.');
      return;
    }
    if (!msg || typeof msg !== 'object' || typeof msg.type !== 'string') {
      return;
    }

    switch (msg.type) {
      case 'hello':
        client.name = sanitizeText(msg.name, client.name, 24);
        this.broadcastRoomsList();
        break;

      case 'ping':
        this.sendToClient(clientId, { type: 'pong', t: Number(msg.t) || Date.now() });
        break;

      case 'rooms:subscribe':
        this.sendToClient(clientId, {
          type: 'rooms:list',
          rooms: this.getPublicRooms(),
          queueSize: this.randomQueue.length,
          onlinePlayers: this.clients.size,
        });
        break;

      case 'room:create':
        this.createRoom(client, msg);
        break;

      case 'room:join':
        this.joinRoom(client, msg);
        break;

      case 'room:leave':
        this.leaveRoomInternal(clientId, 'leave');
        this.broadcastRoomsList();
        break;

      case 'room:update_fighter':
        this.updateFighter(client, msg.fighterId);
        break;

      case 'room:update_stage':
        this.updateStage(client, msg.stageId);
        break;

      case 'room:ready':
        this.updateReady(client, Boolean(msg.ready));
        break;

      case 'matchmaking:random':
        this.enterRandomMatchmaking(client, msg.playerName, msg.fighterId);
        break;

      case 'matchmaking:cancel':
        this.removeFromQueue(client.id);
        this.sendToClient(client.id, {
          type: 'matchmaking:status',
          searching: false,
          queueSize: this.randomQueue.length,
        });
        this.broadcastRoomsList();
        break;

      case 'match:input':
        this.receiveMatchInput(client, msg.input, msg.seq);
        break;

      case 'match:rematch':
        this.requestRematch(client);
        break;

      case 'match:forfeit':
        this.forfeitMatch(client);
        break;
    }
  }

  public getPublicRooms(): PublicRoomSummary[] {
    const list: PublicRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      if (room.visibility !== 'public') continue;
      const p1 = room.players[0];
      const p2 = room.players[1];
      if (!p1) continue;
      list.push({
        id: room.id,
        code: room.code,
        name: room.name,
        stageId: room.stageId,
        roundsToWin: room.roundsToWin,
        roundTime: room.roundTime,
        phase: room.phase,
        playerCount: (p1 ? 1 : 0) + (p2 ? 1 : 0),
        maxPlayers: 2,
        visibility: room.visibility,
        createdAt: room.createdAt,
        hostName: p1.name,
        hostFighterId: p1.fighterId,
        guestName: p2?.name,
        guestFighterId: p2?.fighterId,
      });
    }
    list.sort((a, b) => {
      if (a.phase === 'waiting' && b.phase !== 'waiting') return -1;
      if (b.phase === 'waiting' && a.phase !== 'waiting') return 1;
      return b.createdAt - a.createdAt;
    });
    return list;
  }

  public getStats(): { onlinePlayers: number; openRooms: number; queueSize: number } {
    let openRooms = 0;
    for (const room of this.rooms.values()) {
      if (room.visibility === 'public' && room.phase === 'waiting' && !room.players[1]) {
        openRooms++;
      }
    }
    return {
      onlinePlayers: this.clients.size,
      openRooms,
      queueSize: this.randomQueue.length,
    };
  }

  public getRoomSnapshot(roomId: string): RoomState | null {
    const r = this.rooms.get(roomId);
    return r ? this.serializeRoom(r) : null;
  }

  public stepAllMatches(ticks = 1): void {
    for (let t = 0; t < ticks; t++) {
      for (const room of this.rooms.values()) {
        if (room.phase === 'fighting' && room.engine) {
          this.stepRoomMatch(room);
        }
      }
    }
  }

  public dispose(): void {
    if (this.simTimer) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
    for (const room of this.rooms.values()) {
      this.clearCountdown(room);
      this.disposeRoomEngine(room);
    }
    this.rooms.clear();
    this.clients.clear();
    this.randomQueue = [];
  }

  private createRoom(
    client: ConnectedClient,
    msg: Extract<ClientToServerMessage, { type: 'room:create' }>
  ): void {
    if (this.rooms.size >= MAX_ROOMS) {
      this.sendError(client.id, 'Capacité maximale des salons atteinte.');
      return;
    }
    const fighter = findFighterById(msg.fighterId);
    if (!fighter) {
      this.sendError(client.id, 'Combattant inconnu.');
      return;
    }
    const stageId: StageId = VALID_STAGE_IDS.has(msg.stageId) ? msg.stageId : 'ninja_temple';

    this.removeFromQueue(client.id);
    if (client.roomId) {
      this.leaveRoomInternal(client.id, 'leave');
    }

    client.name = sanitizeText(msg.playerName, client.name, 24);
    const roomId = `room_${this.nextRoomSeq++}_${Math.random().toString(36).slice(2, 6)}`;
    const existingCodes = new Set(Array.from(this.rooms.values()).map((r) => r.code));
    const code = generateCode(existingCodes);
    const visibility: RoomVisibility = msg.visibility === 'private' ? 'private' : 'public';
    const roundsToWin = Math.max(1, Math.min(3, Math.round(Number(msg.roundsToWin) || 2)));
    const allowedTimes = [60, 99, 120];
    const roundTime = allowedTimes.includes(Number(msg.roundTime)) ? Number(msg.roundTime) : 99;
    const roomName = sanitizeText(msg.roomName, `Arène de ${client.name}`, 36);

    const hostSlot: OnlinePlayerSlot = {
      clientId: client.id,
      slot: 0,
      name: client.name,
      fighterId: fighter.id,
      ready: false,
      connected: true,
      rematch: false,
      pingMs: client.pingMs,
    };

    const room: ServerRoom = {
      id: roomId,
      code,
      name: roomName,
      stageId,
      roundsToWin,
      roundTime,
      phase: 'waiting',
      visibility,
      countdownSec: 0,
      createdAt: Date.now(),
      lastWinnerSlot: null,
      players: [hostSlot, null],
      inputs: [
        { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
        { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
      ],
      countdownTimer: null,
      engine: null,
      scene: null,
      vfx: null,
      tickCount: 0,
      pendingEvents: [],
    };

    this.rooms.set(roomId, room);
    client.roomId = roomId;

    this.broadcastRoomState(room);
    this.broadcastRoomsList();
  }

  private joinRoom(
    client: ConnectedClient,
    msg: Extract<ClientToServerMessage, { type: 'room:join' }>
  ): void {
    const fighter = findFighterById(msg.fighterId);
    if (!fighter) {
      this.sendError(client.id, 'Combattant inconnu.');
      return;
    }

    let target: ServerRoom | undefined;
    if (typeof msg.roomId === 'string' && msg.roomId) {
      target = this.rooms.get(msg.roomId);
    } else if (typeof msg.code === 'string' && msg.code.trim()) {
      const codeNorm = msg.code.trim().toUpperCase();
      target = Array.from(this.rooms.values()).find((r) => r.code === codeNorm);
    }

    if (!target) {
      this.sendError(client.id, 'Salon introuvable ou expiré.');
      return;
    }
    if (target.phase !== 'waiting' || target.players[1] !== null) {
      this.sendError(client.id, 'Ce salon est déjà complet ou en cours de combat.');
      return;
    }
    if (target.players[0]?.clientId === client.id) {
      return;
    }

    this.removeFromQueue(client.id);
    if (client.roomId) {
      this.leaveRoomInternal(client.id, 'leave');
    }

    client.name = sanitizeText(msg.playerName, client.name, 24);
    target.players[1] = {
      clientId: client.id,
      slot: 1,
      name: client.name,
      fighterId: fighter.id,
      ready: false,
      connected: true,
      rematch: false,
      pingMs: client.pingMs,
    };
    client.roomId = target.id;

    this.broadcastRoomState(target);
    this.broadcastRoomsList();
  }

  private enterRandomMatchmaking(
    client: ConnectedClient,
    rawName: string,
    fighterId: FighterId
  ): void {
    const fighter = findFighterById(fighterId);
    if (!fighter) {
      this.sendError(client.id, 'Combattant inconnu.');
      return;
    }

    if (client.roomId) {
      this.leaveRoomInternal(client.id, 'leave');
    }
    this.removeFromQueue(client.id);
    client.name = sanitizeText(rawName, client.name, 24);

    // 1. Pair with another player waiting in random matchmaking queue
    const partnerIdx = this.randomQueue.findIndex(
      (q) => q.clientId !== client.id && this.clients.has(q.clientId) && !this.clients.get(q.clientId)!.roomId
    );
    if (partnerIdx !== -1) {
      const [partnerEntry] = this.randomQueue.splice(partnerIdx, 1);
      const partner = this.clients.get(partnerEntry.clientId)!;
      const randomStage = STAGE_IDS[Math.floor(Math.random() * STAGE_IDS.length)];
      const roomId = `room_${this.nextRoomSeq++}_${Math.random().toString(36).slice(2, 6)}`;
      const existingCodes = new Set(Array.from(this.rooms.values()).map((r) => r.code));
      const code = generateCode(existingCodes);

      const room: ServerRoom = {
        id: roomId,
        code,
        name: `Match Aléatoire · ${partner.name} vs ${client.name}`,
        stageId: randomStage,
        roundsToWin: 2,
        roundTime: 99,
        phase: 'waiting',
        visibility: 'public',
        countdownSec: 0,
        createdAt: Date.now(),
        lastWinnerSlot: null,
        players: [
          {
            clientId: partner.id,
            slot: 0,
            name: partner.name,
            fighterId: partnerEntry.fighterId,
            ready: true,
            connected: true,
            rematch: false,
            pingMs: partner.pingMs,
          },
          {
            clientId: client.id,
            slot: 1,
            name: client.name,
            fighterId: fighter.id,
            ready: true,
            connected: true,
            rematch: false,
            pingMs: client.pingMs,
          },
        ],
        inputs: [
          { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
          { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
        ],
        countdownTimer: null,
        engine: null,
        scene: null,
        vfx: null,
        tickCount: 0,
        pendingEvents: [],
      };

      this.rooms.set(roomId, room);
      partner.roomId = roomId;
      client.roomId = roomId;

      this.sendToClient(partner.id, {
        type: 'matchmaking:status',
        searching: false,
        queueSize: this.randomQueue.length,
        message: 'Adversaire trouvé !',
      });
      this.sendToClient(client.id, {
        type: 'matchmaking:status',
        searching: false,
        queueSize: this.randomQueue.length,
        message: 'Adversaire trouvé !',
      });

      this.startCountdown(room);
      this.broadcastRoomsList();
      return;
    }

    // 2. Otherwise join an existing open public room waiting for a challenger
    const openRooms = Array.from(this.rooms.values()).filter(
      (r) =>
        r.visibility === 'public' &&
        r.phase === 'waiting' &&
        r.players[0] !== null &&
        r.players[1] === null &&
        r.players[0].clientId !== client.id
    );
    if (openRooms.length > 0) {
      const picked = openRooms[Math.floor(Math.random() * openRooms.length)];
      picked.players[1] = {
        clientId: client.id,
        slot: 1,
        name: client.name,
        fighterId: fighter.id,
        ready: Boolean(picked.players[0]?.ready),
        connected: true,
        rematch: false,
        pingMs: client.pingMs,
      };
      client.roomId = picked.id;
      this.sendToClient(client.id, {
        type: 'matchmaking:status',
        searching: false,
        queueSize: this.randomQueue.length,
        message: 'Salon rejoint aléatoirement !',
      });
      if (picked.players[0]?.ready && picked.players[1].ready) {
        this.startCountdown(picked);
      } else {
        this.broadcastRoomState(picked);
      }
      this.broadcastRoomsList();
      return;
    }

    // 3. No immediate opponent: enter live matchmaking queue
    this.randomQueue.push({
      clientId: client.id,
      fighterId: fighter.id,
      joinedAt: Date.now(),
    });
    this.sendToClient(client.id, {
      type: 'matchmaking:status',
      searching: true,
      queueSize: this.randomQueue.length,
      message: 'En recherche d’un adversaire en ligne...',
    });
    this.broadcastRoomsList();
  }

  private removeFromQueue(clientId: string): void {
    this.randomQueue = this.randomQueue.filter((q) => q.clientId !== clientId);
  }

  private findClientRoomAndSlot(
    clientId: string
  ): { room: ServerRoom; slot: OnlinePlayerSlot; slotIdx: 0 | 1 } | null {
    const client = this.clients.get(clientId);
    if (!client?.roomId) return null;
    const room = this.rooms.get(client.roomId);
    if (!room) {
      client.roomId = null;
      return null;
    }
    if (room.players[0]?.clientId === clientId) {
      return { room, slot: room.players[0], slotIdx: 0 };
    }
    if (room.players[1]?.clientId === clientId) {
      return { room, slot: room.players[1], slotIdx: 1 };
    }
    return null;
  }

  private updateFighter(client: ConnectedClient, fighterId: FighterId): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found) return;
    if (found.room.phase !== 'waiting' && found.room.phase !== 'finished') return;
    const fighter = findFighterById(fighterId);
    if (!fighter) {
      this.sendError(client.id, 'Combattant inconnu.');
      return;
    }
    found.slot.fighterId = fighter.id;
    found.slot.ready = false;
    this.broadcastRoomState(found.room);
    this.broadcastRoomsList();
  }

  private updateStage(client: ConnectedClient, stageId: StageId): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found || found.slotIdx !== 0) return;
    if (found.room.phase !== 'waiting' && found.room.phase !== 'finished') return;
    if (!VALID_STAGE_IDS.has(stageId)) {
      this.sendError(client.id, 'Arène invalide.');
      return;
    }
    found.room.stageId = stageId;
    this.broadcastRoomState(found.room);
    this.broadcastRoomsList();
  }

  private updateReady(client: ConnectedClient, ready: boolean): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found) return;
    if (found.room.phase !== 'waiting') return;
    found.slot.ready = ready;

    const p1 = found.room.players[0];
    const p2 = found.room.players[1];
    if (p1 && p2 && p1.ready && p2.ready) {
      this.startCountdown(found.room);
    } else {
      this.broadcastRoomState(found.room);
    }
  }

  private requestRematch(client: ConnectedClient): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found || found.room.phase !== 'finished') return;
    found.slot.rematch = true;
    found.slot.ready = true;
    const p1 = found.room.players[0];
    const p2 = found.room.players[1];
    if (p1 && p2 && p1.rematch && p2.rematch) {
      p1.rematch = false;
      p2.rematch = false;
      this.startCountdown(found.room);
    } else {
      this.broadcastRoomState(found.room);
    }
  }

  private forfeitMatch(client: ConnectedClient): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found) return;
    const { room, slotIdx } = found;
    if (room.phase !== 'fighting') {
      this.leaveRoomInternal(client.id, 'leave');
      this.broadcastRoomsList();
      return;
    }
    const winnerSlot: 0 | 1 = slotIdx === 0 ? 1 : 0;
    this.finishRoomMatch(room, winnerSlot, 'forfeit');
  }

  private leaveRoomInternal(clientId: string, reason: 'leave' | 'disconnect'): void {
    const client = this.clients.get(clientId);
    if (!client?.roomId) return;
    const room = this.rooms.get(client.roomId);
    client.roomId = null;
    if (!room) return;

    const isP1 = room.players[0]?.clientId === clientId;
    const isP2 = room.players[1]?.clientId === clientId;
    if (!isP1 && !isP2) return;

    const leaverIdx: 0 | 1 = isP1 ? 0 : 1;
    const otherIdx: 0 | 1 = leaverIdx === 0 ? 1 : 0;

    if (room.phase === 'fighting') {
      this.finishRoomMatch(room, otherIdx, reason === 'disconnect' ? 'disconnect' : 'forfeit');
    }

    this.clearCountdown(room);
    room.players[leaverIdx] = null;

    if (!room.players[otherIdx]) {
      this.disposeRoomEngine(room);
      this.rooms.delete(room.id);
      return;
    }

    // If host left while guest remains in waiting/finished state, promote guest to slot 0
    if (leaverIdx === 0 && room.players[1]) {
      const promoted = room.players[1];
      promoted.slot = 0;
      promoted.ready = false;
      promoted.rematch = false;
      room.players[0] = promoted;
      room.players[1] = null;
      room.name = `Arène de ${promoted.name}`;
    } else if (room.players[0]) {
      room.players[0].ready = false;
      room.players[0].rematch = false;
    }

    room.phase = 'waiting';
    room.countdownSec = 0;
    this.disposeRoomEngine(room);
    this.broadcastRoomState(room);
  }

  private clearCountdown(room: ServerRoom): void {
    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
  }

  private startCountdown(room: ServerRoom): void {
    this.clearCountdown(room);
    if (!room.players[0] || !room.players[1]) return;

    room.phase = 'countdown';
    room.countdownSec = 2;
    this.broadcastRoomState(room);
    this.broadcastRoomsList();

    room.countdownTimer = setInterval(() => {
      if (!this.rooms.has(room.id) || !room.players[0] || !room.players[1]) {
        this.clearCountdown(room);
        return;
      }
      room.countdownSec--;
      if (room.countdownSec <= 0) {
        this.clearCountdown(room);
        this.startOnlineMatch(room);
      } else {
        this.broadcastRoomState(room);
      }
    }, this.countdownStepMs);
  }

  private startOnlineMatch(room: ServerRoom): void {
    const p1Slot = room.players[0];
    const p2Slot = room.players[1];
    if (!p1Slot || !p2Slot) return;

    const p1Cfg = findFighterById(p1Slot.fighterId);
    const p2Cfg = findFighterById(p2Slot.fighterId);
    if (!p1Cfg || !p2Cfg) return;

    this.disposeRoomEngine(room);

    const scene = new THREE.Scene();
    const vfx = new VFXSystem(scene);
    const audio = new HeadlessAudioBridge((sfx) => {
      room.pendingEvents.push({ type: 'sfx', sfx });
    });

    room.pendingEvents = [];
    room.tickCount = 0;
    room.inputs = [
      { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
      { held: createNeutralInput(), edges: createNeutralInput(), seq: 0 },
    ];

    const engine = new CombatEngine(scene, this.headlessBank, vfx, audio, {
      onHudUpdate: () => {},
      onAnnouncement: (title, sub) => {
        room.pendingEvents.push({ type: 'announcement', title, sub });
      },
      onRoundEnd: (winnerIdx) => {
        room.pendingEvents.push({ type: 'round_end', winnerIdx });
      },
      onMatchEnd: (winnerIdx, p1Rounds, p2Rounds) => {
        room.pendingEvents.push({ type: 'match_end', winnerIdx, p1Rounds, p2Rounds });
        room.lastWinnerSlot = winnerIdx;
        room.phase = 'finished';
        if (room.players[0]) {
          room.players[0].ready = false;
          room.players[0].rematch = false;
        }
        if (room.players[1]) {
          room.players[1].ready = false;
          room.players[1].rematch = false;
        }
      },
      onDamageNumber: (x, y, amount, label) => {
        room.pendingEvents.push({ type: 'damage', x, y, amount, label });
      },
      onRumble: (intensity, durationMs) => {
        room.pendingEvents.push({ type: 'rumble', slot: 0, intensity, durationMs });
        room.pendingEvents.push({ type: 'rumble', slot: 1, intensity, durationMs });
      },
    });

    engine.startMatch(p1Cfg, p2Cfg, 'online', 128, room.roundsToWin, room.roundTime);
    room.scene = scene;
    room.vfx = vfx;
    room.engine = engine;
    room.phase = 'fighting';
    room.countdownSec = 0;

    for (const slot of [p1Slot, p2Slot]) {
      this.sendToClient(slot.clientId, {
        type: 'match:start',
        roomId: room.id,
        yourSlot: slot.slot,
        p1: p1Cfg.id,
        p2: p2Cfg.id,
        p1Name: p1Slot.name,
        p2Name: p2Slot.name,
        stageId: room.stageId,
        roundsToWin: room.roundsToWin,
        roundTime: room.roundTime,
      });
    }

    const initialSnap = engine.getOnlineSnapshot(room.id, 0, room.pendingEvents.splice(0));
    if (initialSnap) {
      this.broadcastToRoom(room, { type: 'match:state', state: initialSnap });
    }
    this.broadcastRoomsList();
    this.ensureSimLoopRunning();
  }

  private receiveMatchInput(client: ConnectedClient, rawInput: InputState, seq: number): void {
    const found = this.findClientRoomAndSlot(client.id);
    if (!found || found.room.phase !== 'fighting') return;
    const clean = sanitizeInputState(rawInput);
    const slotInput = found.room.inputs[found.slotIdx];
    slotInput.held = clean;
    slotInput.seq = typeof seq === 'number' && Number.isFinite(seq) ? seq : slotInput.seq + 1;
    mergeInputEdges(slotInput.edges, clean);
  }

  private stepRoomMatch(room: ServerRoom): void {
    if (!room.engine || room.phase !== 'fighting') return;

    const buildTickInput = (idx: 0 | 1): InputState => {
      const slotIn = room.inputs[idx];
      const merged: InputState = {
        ...slotIn.held,
        justJump: slotIn.held.justJump || slotIn.edges.justJump,
        justGuard: Boolean(slotIn.held.justGuard || slotIn.edges.justGuard),
        justLight: slotIn.held.justLight || slotIn.edges.justLight,
        justHeavy: slotIn.held.justHeavy || slotIn.edges.justHeavy,
        justSpecial: slotIn.held.justSpecial || slotIn.edges.justSpecial,
        justUltimate: slotIn.held.justUltimate || slotIn.edges.justUltimate,
        justThrow: Boolean(slotIn.held.justThrow || slotIn.edges.justThrow),
        justTransform: Boolean(slotIn.held.justTransform || slotIn.edges.justTransform),
        justDashLeft: slotIn.held.justDashLeft || slotIn.edges.justDashLeft,
        justDashRight: slotIn.held.justDashRight || slotIn.edges.justDashRight,
      };
      slotIn.edges = createNeutralInput();
      return merged;
    };

    const p1In = buildTickInput(0);
    const p2In = buildTickInput(1);
    const prevPhase = room.engine.phase;

    room.engine.update(1 / 60 + 1e-6, p1In, p2In);
    room.vfx?.update(1 / 60);
    room.tickCount++;

    const matchFinishedNow = (room.phase as RoomPhase) === 'finished';
    const shouldBroadcast =
      matchFinishedNow ||
      room.pendingEvents.length > 0 ||
      room.engine.phase !== prevPhase ||
      room.tickCount % 2 === 0;

    if (shouldBroadcast) {
      const events = room.pendingEvents.splice(0);
      const snap = room.engine.getOnlineSnapshot(room.id, room.tickCount, events);
      if (snap) {
        this.broadcastToRoom(room, { type: 'match:state', state: snap });
      }
      if (matchFinishedNow) {
        const endEv = events.find((e) => e.type === 'match_end');
        if (endEv && endEv.type === 'match_end') {
          this.broadcastToRoom(room, {
            type: 'match:ended',
            roomId: room.id,
            winnerSlot: endEv.winnerIdx,
            reason: endEv.winnerIdx === 0 || endEv.winnerIdx === 1 ? 'ko' : 'time',
            p1Rounds: endEv.p1Rounds,
            p2Rounds: endEv.p2Rounds,
          });
        }
        this.disposeRoomEngine(room);
        this.broadcastRoomState(room);
        this.broadcastRoomsList();
      }
    }
  }

  private finishRoomMatch(
    room: ServerRoom,
    winnerSlot: 0 | 1,
    reason: 'ko' | 'time' | 'forfeit' | 'disconnect'
  ): void {
    const p1Rounds = room.engine?.actors?.[0]?.roundsWon ?? (winnerSlot === 0 ? room.roundsToWin : 0);
    const p2Rounds = room.engine?.actors?.[1]?.roundsWon ?? (winnerSlot === 1 ? room.roundsToWin : 0);
    room.phase = 'finished';
    room.lastWinnerSlot = winnerSlot;
    for (const p of room.players) {
      if (p) {
        p.ready = false;
        p.rematch = false;
      }
    }
    this.broadcastToRoom(room, {
      type: 'match:ended',
      roomId: room.id,
      winnerSlot,
      reason,
      p1Rounds,
      p2Rounds,
    });
    this.disposeRoomEngine(room);
    this.broadcastRoomState(room);
    this.broadcastRoomsList();
  }

  private disposeRoomEngine(room: ServerRoom): void {
    room.engine?.dispose();
    room.engine = null;
    room.vfx = null;
    room.scene = null;
    this.maybeStopSimLoop();
  }

  private ensureSimLoopRunning(): void {
    if (this.simTimer) return;
    this.simTimer = setInterval(() => {
      this.stepAllMatches(1);
      this.maybeStopSimLoop();
    }, 1000 / 60);
  }

  private maybeStopSimLoop(): void {
    if (!this.simTimer) return;
    const anyFighting = Array.from(this.rooms.values()).some((r) => r.phase === 'fighting' && r.engine);
    if (!anyFighting) {
      clearInterval(this.simTimer);
      this.simTimer = null;
    }
  }

  private serializeRoom(room: ServerRoom): RoomState {
    return {
      id: room.id,
      code: room.code,
      name: room.name,
      stageId: room.stageId,
      roundsToWin: room.roundsToWin,
      roundTime: room.roundTime,
      phase: room.phase,
      visibility: room.visibility,
      countdownSec: room.countdownSec,
      players: [
        room.players[0] ? { ...room.players[0] } : null,
        room.players[1] ? { ...room.players[1] } : null,
      ],
      lastWinnerSlot: room.lastWinnerSlot,
    };
  }

  private broadcastRoomState(room: ServerRoom): void {
    const serialized = this.serializeRoom(room);
    for (const slot of room.players) {
      if (!slot) continue;
      this.sendToClient(slot.clientId, {
        type: 'room:state',
        room: serialized,
        yourSlot: slot.slot,
      });
    }
  }

  private broadcastToRoom(room: ServerRoom, msg: ServerToClientMessage): void {
    const payload = JSON.stringify(msg);
    for (const slot of room.players) {
      if (!slot) continue;
      const c = this.clients.get(slot.clientId);
      c?.transport.send(payload);
    }
  }

  private broadcastRoomsList(): void {
    const msg: ServerToClientMessage = {
      type: 'rooms:list',
      rooms: this.getPublicRooms(),
      queueSize: this.randomQueue.length,
      onlinePlayers: this.clients.size,
    };
    const payload = JSON.stringify(msg);
    for (const client of this.clients.values()) {
      const room = client.roomId ? this.rooms.get(client.roomId) : null;
      if (room && room.phase === 'fighting') continue;
      client.transport.send(payload);
    }
  }

  private sendToClient(clientId: string, msg: ServerToClientMessage): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    client.transport.send(JSON.stringify(msg));
  }

  private sendError(clientId: string, message: string): void {
    this.sendToClient(clientId, { type: 'error', message });
  }
}
