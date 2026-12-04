import { FighterId, InputState, StageId } from '../core/types';
import {
  ClientToServerMessage,
  MatchStatePayload,
  MultiplayerServerStats,
  PublicRoomSummary,
  RoomState,
  RoomVisibility,
  ServerToClientMessage,
} from './protocol';

export type ConnectionState = 'disconnected' | 'connecting' | 'connected';

export interface OnlineClientCallbacks {
  onStateChange?: () => void;
  onError?: (message: string) => void;
  onMatchStart?: (payload: Extract<ServerToClientMessage, { type: 'match:start' }>) => void;
  onMatchState?: (state: MatchStatePayload) => void;
  onMatchEnded?: (payload: Extract<ServerToClientMessage, { type: 'match:ended' }>) => void;
  onRoomClosed?: (reason: string) => void;
}

function resolveWebSocketUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

function hasAnyInputEdge(input: InputState): boolean {
  return Boolean(
    input.justJump ||
      input.justGuard ||
      input.justLight ||
      input.justHeavy ||
      input.justSpecial ||
      input.justUltimate ||
      input.justThrow ||
      input.justTransform ||
      input.justDashLeft ||
      input.justDashRight
  );
}

function serializeHeldSignature(input: InputState): string {
  return [
    Math.round(input.moveX * 20),
    input.left ? 1 : 0,
    input.right ? 1 : 0,
    input.jump ? 1 : 0,
    input.crouch ? 1 : 0,
    input.guard ? 1 : 0,
    input.light ? 1 : 0,
    input.heavy ? 1 : 0,
    input.special ? 1 : 0,
    input.ultimate ? 1 : 0,
    input.throwBtn ? 1 : 0,
    input.transformBtn ? 1 : 0,
  ].join('|');
}

export class OnlineClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempts = 0;
  private manualDisconnect = false;
  private inputSeq = 0;
  private lastHeldSig = '';
  private lastInputSentAt = 0;
  private callbacks: OnlineClientCallbacks = {};

  public connectionState: ConnectionState = 'disconnected';
  public clientId: string | null = null;
  public playerName = 'Shinobi';
  public stats: MultiplayerServerStats = { onlinePlayers: 0, openRooms: 0, queueSize: 0 };
  public rooms: PublicRoomSummary[] = [];
  public currentRoom: RoomState | null = null;
  public yourSlot: 0 | 1 | null = null;
  public matchmakingSearching = false;
  public matchmakingMessage = '';
  public queueSize = 0;
  public pingMs = 0;
  public lastError: string | null = null;

  public setCallbacks(callbacks: OnlineClientCallbacks): void {
    this.callbacks = callbacks;
  }

  public setPlayerName(name: string): void {
    const clean = name.trim().slice(0, 24) || 'Shinobi';
    this.playerName = clean;
    if (this.connectionState === 'connected') {
      this.send({ type: 'hello', name: clean });
    }
  }

  public connect(): void {
    if (
      this.ws &&
      (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }
    this.manualDisconnect = false;
    this.clearReconnectTimer();
    this.connectionState = 'connecting';
    this.lastError = null;
    this.emitChange();

    let socket: WebSocket;
    try {
      socket = new WebSocket(resolveWebSocketUrl());
    } catch {
      this.connectionState = 'disconnected';
      this.lastError = 'Impossible d’ouvrir la connexion multijoueur.';
      this.scheduleReconnect();
      this.emitChange();
      return;
    }

    this.ws = socket;

    socket.addEventListener('open', () => {
      if (this.ws !== socket) return;
      this.connectionState = 'connected';
      this.reconnectAttempts = 0;
      this.lastError = null;
      this.send({ type: 'hello', name: this.playerName });
      this.send({ type: 'rooms:subscribe' });
      this.startPingLoop();
      this.emitChange();
    });

    socket.addEventListener('message', (ev) => {
      if (this.ws !== socket) return;
      try {
        const msg = JSON.parse(String(ev.data)) as ServerToClientMessage;
        this.handleServerMessage(msg);
      } catch {
        // Ignore malformed frame
      }
    });

    socket.addEventListener('close', () => {
      if (this.ws !== socket) return;
      this.ws = null;
      this.stopPingLoop();
      this.connectionState = 'disconnected';
      this.matchmakingSearching = false;
      if (!this.manualDisconnect) {
        this.scheduleReconnect();
      }
      this.emitChange();
    });

    socket.addEventListener('error', () => {
      if (this.ws !== socket) return;
      this.lastError = 'Connexion au serveur perdue.';
      this.emitChange();
    });
  }

  public disconnect(): void {
    this.manualDisconnect = true;
    this.clearReconnectTimer();
    this.stopPingLoop();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.connectionState = 'disconnected';
    this.currentRoom = null;
    this.yourSlot = null;
    this.matchmakingSearching = false;
    this.emitChange();
  }

  public createRoom(opts: {
    roomName?: string;
    playerName: string;
    fighterId: FighterId;
    stageId: StageId;
    roundsToWin: number;
    roundTime: number;
    visibility: RoomVisibility;
  }): void {
    this.playerName = opts.playerName.trim().slice(0, 24) || 'Shinobi';
    this.ensureConnectedAndSend({
      type: 'room:create',
      roomName: opts.roomName,
      playerName: this.playerName,
      fighterId: opts.fighterId,
      stageId: opts.stageId,
      roundsToWin: opts.roundsToWin,
      roundTime: opts.roundTime,
      visibility: opts.visibility,
    });
  }

  public joinRoom(opts: {
    roomId?: string;
    code?: string;
    playerName: string;
    fighterId: FighterId;
  }): void {
    this.playerName = opts.playerName.trim().slice(0, 24) || 'Shinobi';
    this.ensureConnectedAndSend({
      type: 'room:join',
      roomId: opts.roomId,
      code: opts.code,
      playerName: this.playerName,
      fighterId: opts.fighterId,
    });
  }

  public leaveRoom(): void {
    this.currentRoom = null;
    this.yourSlot = null;
    this.send({ type: 'room:leave' });
    this.emitChange();
  }

  public updateFighter(fighterId: FighterId): void {
    this.send({ type: 'room:update_fighter', fighterId });
  }

  public updateStage(stageId: StageId): void {
    this.send({ type: 'room:update_stage', stageId });
  }

  public setReady(ready: boolean): void {
    this.send({ type: 'room:ready', ready });
  }

  public startRandomMatchmaking(playerName: string, fighterId: FighterId): void {
    this.playerName = playerName.trim().slice(0, 24) || 'Shinobi';
    this.ensureConnectedAndSend({
      type: 'matchmaking:random',
      playerName: this.playerName,
      fighterId,
    });
  }

  public cancelRandomMatchmaking(): void {
    this.matchmakingSearching = false;
    this.matchmakingMessage = '';
    this.send({ type: 'matchmaking:cancel' });
    this.emitChange();
  }

  public requestRematch(): void {
    this.send({ type: 'match:rematch' });
  }

  public forfeitMatch(): void {
    this.send({ type: 'match:forfeit' });
  }

  public refreshRooms(): void {
    this.ensureConnectedAndSend({ type: 'rooms:subscribe' });
  }

  public sendMatchInput(input: InputState): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const now = performance.now();
    const sig = serializeHeldSignature(input);
    const hasEdge = hasAnyInputEdge(input);
    if (!hasEdge && sig === this.lastHeldSig && now - this.lastInputSentAt < 180) {
      return;
    }
    this.lastHeldSig = sig;
    this.lastInputSentAt = now;
    this.inputSeq++;
    this.send({
      type: 'match:input',
      seq: this.inputSeq,
      input: {
        moveX: input.moveX,
        left: input.left,
        right: input.right,
        jump: input.jump,
        crouch: input.crouch,
        guard: input.guard,
        light: input.light,
        heavy: input.heavy,
        special: input.special,
        ultimate: input.ultimate,
        throwBtn: input.throwBtn,
        transformBtn: input.transformBtn,
        pause: false,
        justJump: input.justJump,
        justGuard: Boolean(input.justGuard),
        justLight: input.justLight,
        justHeavy: input.justHeavy,
        justSpecial: input.justSpecial,
        justUltimate: input.justUltimate,
        justThrow: Boolean(input.justThrow),
        justTransform: Boolean(input.justTransform),
        justPause: false,
        justDashLeft: input.justDashLeft,
        justDashRight: input.justDashRight,
      },
    });
  }

  private ensureConnectedAndSend(msg: ClientToServerMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.send(msg);
      return;
    }
    this.connect();
    const waitSocket = this.ws;
    if (!waitSocket) return;
    waitSocket.addEventListener(
      'open',
      () => {
        if (this.ws === waitSocket) {
          this.send(msg);
        }
      },
      { once: true }
    );
  }

  private send(msg: ClientToServerMessage): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
  }

  private handleServerMessage(msg: ServerToClientMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.clientId = msg.clientId;
        this.stats = msg.stats;
        this.queueSize = msg.stats.queueSize;
        this.emitChange();
        break;

      case 'rooms:list':
        this.rooms = msg.rooms;
        this.queueSize = msg.queueSize;
        this.stats = {
          onlinePlayers: msg.onlinePlayers,
          openRooms: msg.rooms.filter((r) => r.phase === 'waiting' && r.playerCount < 2).length,
          queueSize: msg.queueSize,
        };
        this.emitChange();
        break;

      case 'room:state':
        this.currentRoom = msg.room;
        this.yourSlot = msg.yourSlot;
        this.matchmakingSearching = false;
        this.emitChange();
        break;

      case 'room:closed':
        this.currentRoom = null;
        this.yourSlot = null;
        this.callbacks.onRoomClosed?.(msg.reason);
        this.emitChange();
        break;

      case 'matchmaking:status':
        this.matchmakingSearching = msg.searching;
        this.queueSize = msg.queueSize;
        this.matchmakingMessage = msg.message ?? '';
        this.emitChange();
        break;

      case 'match:start':
        this.matchmakingSearching = false;
        this.lastHeldSig = '';
        this.lastInputSentAt = 0;
        this.inputSeq = 0;
        this.callbacks.onMatchStart?.(msg);
        this.emitChange();
        break;

      case 'match:state':
        this.callbacks.onMatchState?.(msg.state);
        break;

      case 'match:ended':
        this.callbacks.onMatchEnded?.(msg);
        this.emitChange();
        break;

      case 'error':
        this.lastError = msg.message;
        this.callbacks.onError?.(msg.message);
        this.emitChange();
        break;

      case 'pong':
        this.pingMs = Math.max(1, Math.round(Date.now() - msg.t));
        this.emitChange();
        break;
    }
  }

  private startPingLoop(): void {
    this.stopPingLoop();
    this.send({ type: 'ping', t: Date.now() });
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', t: Date.now() });
    }, 5000);
  }

  private stopPingLoop(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const delayMs = Math.min(6000, 1000 * Math.pow(1.6, this.reconnectAttempts));
    this.reconnectAttempts++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (!this.manualDisconnect) {
        this.connect();
      }
    }, delayMs);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private emitChange(): void {
    this.callbacks.onStateChange?.();
  }
}
