import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import {
  ClientToServerMessage,
  ServerToClientMessage,
  createNeutralInput,
} from '../src/multiplayer/protocol';
import { MultiplayerManager } from '../src/server/MultiplayerManager';
import { createMultiplayerHttpServer } from '../src/server/httpServer';

function createMockClient(mgr: MultiplayerManager, name: string) {
  const received: ServerToClientMessage[] = [];
  const id = mgr.registerClient(
    {
      send: (payload: string) => {
        received.push(JSON.parse(payload) as ServerToClientMessage);
      },
    },
    name
  );
  const send = (msg: ClientToServerMessage) => mgr.handleMessage(id, JSON.stringify(msg));
  const lastOf = <T extends ServerToClientMessage['type']>(
    type: T
  ): Extract<ServerToClientMessage, { type: T }> | undefined => {
    for (let i = received.length - 1; i >= 0; i--) {
      if (received[i].type === type) {
        return received[i] as Extract<ServerToClientMessage, { type: T }>;
      }
    }
    return undefined;
  };
  return { id, received, send, lastOf };
}

async function waitForCondition(fn: () => boolean, timeoutMs = 2000): Promise<void> {
  const start = Date.now();
  while (!fn()) {
    if (Date.now() - start > timeoutMs) {
      throw new Error('Timed out waiting for multiplayer condition');
    }
    await new Promise((r) => setTimeout(r, 15));
  }
}

describe('Online 1v1 MultiplayerManager', () => {
  const managers: MultiplayerManager[] = [];
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    for (const m of managers.splice(0)) {
      m.dispose();
    }
    for (const fn of cleanups.splice(0)) {
      await fn();
    }
  });

  it('creates, lists, sanitizes, and allows joining rooms by id or private code', () => {
    const mgr = new MultiplayerManager({ countdownStepMs: 25 });
    managers.push(mgr);

    const p1 = createMockClient(mgr, '<script>Kaito</script>');
    const p2 = createMockClient(mgr, 'Ryuzen');

    p1.send({
      type: 'room:create',
      roomName: '<b>Tournoi</b> Salon',
      playerName: '<img src=x>NarutoFan',
      fighterId: 'naruto',
      stageId: 'ninja_temple',
      roundsToWin: 2,
      roundTime: 99,
      visibility: 'public',
    });

    const roomState = p1.lastOf('room:state');
    expect(roomState).toBeDefined();
    expect(roomState!.room.name).not.toContain('<');
    expect(roomState!.room.players[0]?.name).not.toContain('<');

    const rooms = mgr.getPublicRooms();
    expect(rooms.length).toBe(1);
    expect(rooms[0].hostFighterId).toBe('naruto');

    // Reject unknown fighter id
    p2.send({
      type: 'room:join',
      roomId: roomState!.room.id,
      playerName: 'SasukeFan',
      fighterId: 'unknown_id_999' as never,
    });
    expect(p2.lastOf('error')?.message).toContain('inconnu');

    // Join public room by id
    p2.send({
      type: 'room:join',
      roomId: roomState!.room.id,
      playerName: 'SasukeFan',
      fighterId: 'sasuke',
    });

    const p2State = p2.lastOf('room:state');
    expect(p2State?.yourSlot).toBe(1);
    expect(p2State?.room.players[0]?.fighterId).toBe('naruto');
    expect(p2State?.room.players[1]?.fighterId).toBe('sasuke');
  });

  it('supports random matchmaking between queued players and open public rooms', async () => {
    const mgr = new MultiplayerManager({ countdownStepMs: 20 });
    managers.push(mgr);

    const p1 = createMockClient(mgr, 'Host');
    const p2 = createMockClient(mgr, 'Challenger');
    const p3 = createMockClient(mgr, 'SoloWaiter');
    const p4 = createMockClient(mgr, 'QueueJoiner');

    // Case A: p1 opens a public room, p2 uses random matchmaking -> joins p1's room
    p1.send({
      type: 'room:create',
      playerName: 'Host',
      fighterId: 'goku',
      stageId: 'cyber_city',
      visibility: 'public',
    });
    p2.send({
      type: 'matchmaking:random',
      playerName: 'Challenger',
      fighterId: 'vegeta',
    });

    const p2Room = p2.lastOf('room:state');
    expect(p2Room).toBeDefined();
    expect(p2Room!.room.players[0]?.name).toBe('Host');
    expect(p2Room!.room.players[1]?.name).toBe('Challenger');

    // Case B: p3 enters random queue (no open waiting room left), p4 pairs immediately
    p3.send({
      type: 'matchmaking:random',
      playerName: 'SoloWaiter',
      fighterId: 'luffy',
    });
    expect(p3.lastOf('matchmaking:status')?.searching).toBe(true);

    p4.send({
      type: 'matchmaking:random',
      playerName: 'QueueJoiner',
      fighterId: 'zoro',
    });

    await waitForCondition(() => Boolean(p3.lastOf('match:start') && p4.lastOf('match:start')));
    expect(p3.lastOf('match:start')?.yourSlot).toBe(0);
    expect(p4.lastOf('match:start')?.yourSlot).toBe(1);
  });

  it('runs server-authoritative CombatEngine ticks and handles forfeit and rematch', async () => {
    const mgr = new MultiplayerManager({ countdownStepMs: 15 });
    managers.push(mgr);

    const p1 = createMockClient(mgr, 'Alpha');
    const p2 = createMockClient(mgr, 'Beta');

    p1.send({
      type: 'room:create',
      playerName: 'Alpha',
      fighterId: 'kaito',
      stageId: 'ninja_temple',
      visibility: 'private',
    });
    const code = p1.lastOf('room:state')!.room.code;

    // Private rooms do not appear in public list, but can be joined by code
    expect(mgr.getPublicRooms().length).toBe(0);
    p2.send({
      type: 'room:join',
      code,
      playerName: 'Beta',
      fighterId: 'ryuzen',
    });

    p1.send({ type: 'room:ready', ready: true });
    p2.send({ type: 'room:ready', ready: true });

    await waitForCondition(() => Boolean(p1.lastOf('match:start') && p2.lastOf('match:start')));

    // Advance past intro (1.45s = ~90 ticks) into active fight phase
    mgr.stepAllMatches(95);

    const walkRight = { ...createNeutralInput(), right: true, moveX: 1 };
    p1.send({ type: 'match:input', seq: 1, input: walkRight });
    mgr.stepAllMatches(20);

    const stateAfterMove = p1.lastOf('match:state')!;
    expect(stateAfterMove.state.phase).toBe('fight');
    expect(stateAfterMove.state.fighters[0].x).toBeGreaterThan(-3.5);

    // P2 forfeits -> P1 wins
    p2.send({ type: 'match:forfeit' });
    const ended = p1.lastOf('match:ended');
    expect(ended).toBeDefined();
    expect(ended!.winnerSlot).toBe(0);
    expect(ended!.reason).toBe('forfeit');

    // Both request rematch -> countdown restarts
    p1.send({ type: 'match:rematch' });
    p2.send({ type: 'match:rematch' });
    await waitForCondition(
      () => p1.received.filter((m) => m.type === 'match:start').length === 2
    );
  });

  it('serves /api/multiplayer/rooms and conducts a real WebSocket 1v1 match flow', async () => {
    const srv = await createMultiplayerHttpServer({ dev: false, countdownStepMs: 20 });
    cleanups.push(() => srv.close());

    await new Promise<void>((resolve) => {
      srv.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = srv.httpServer.address();
    if (!addr || typeof addr === 'string') {
      throw new Error('Unexpected server address');
    }
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const wsUrl = `ws://127.0.0.1:${addr.port}/ws`;

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { ok: boolean };
    expect(healthJson.ok).toBe(true);

    const connectWs = () =>
      new Promise<{ ws: WebSocket; msgs: ServerToClientMessage[] }>((resolve, reject) => {
        const ws = new WebSocket(wsUrl);
        const msgs: ServerToClientMessage[] = [];
        ws.on('message', (data) => {
          msgs.push(JSON.parse(data.toString()) as ServerToClientMessage);
        });
        ws.once('open', () => resolve({ ws, msgs }));
        ws.once('error', reject);
      });

    const c1 = await connectWs();
    const c2 = await connectWs();
    cleanups.push(async () => {
      c1.ws.close();
      c2.ws.close();
    });

    c1.ws.send(
      JSON.stringify({
        type: 'room:create',
        roomName: 'Dojo Live WS',
        playerName: 'PlayerOne',
        fighterId: 'goku',
        stageId: 'ninja_temple',
        visibility: 'public',
      } satisfies ClientToServerMessage)
    );

    await waitForCondition(() => c2.msgs.some((m) => m.type === 'rooms:list' && m.rooms.length === 1));

    const roomsRes = await fetch(`${baseUrl}/api/multiplayer/rooms`);
    expect(roomsRes.status).toBe(200);
    const roomsJson = (await roomsRes.json()) as { rooms: Array<{ id: string; name: string }> };
    expect(roomsJson.rooms[0].name).toBe('Dojo Live WS');

    c2.ws.send(
      JSON.stringify({
        type: 'room:join',
        roomId: roomsJson.rooms[0].id,
        playerName: 'PlayerTwo',
        fighterId: 'naruto',
      } satisfies ClientToServerMessage)
    );

    await waitForCondition(() => c2.msgs.some((m) => m.type === 'room:state'));
    c1.ws.send(JSON.stringify({ type: 'room:ready', ready: true } satisfies ClientToServerMessage));
    c2.ws.send(JSON.stringify({ type: 'room:ready', ready: true } satisfies ClientToServerMessage));

    await waitForCondition(
      () =>
        c1.msgs.some((m) => m.type === 'match:start') &&
        c2.msgs.some((m) => m.type === 'match:start')
    );
    await waitForCondition(() => c1.msgs.some((m) => m.type === 'match:state'));
  });
});
