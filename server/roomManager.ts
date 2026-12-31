import crypto from 'node:crypto';
import type { WebSocket } from 'ws';
import type {
  BattleMode,
  MultiplayerRoomState,
  RoastIntensity,
  SupportedLanguageCode,
} from '../src/types/arena.ts';
import { DEBATE_TOPICS, GAME_MODES } from '../src/data/arenaData.ts';
import { judgeBattle } from './aiEngine.ts';

interface ClientConn {
  ws: WebSocket;
  userId: string;
  name: string;
  roomCode?: string;
  role?: 'player' | 'spectator';
}

interface InternalRoom {
  state: MultiplayerRoomState;
  clients: Set<ClientConn>;
  votesByVoter: Map<string, string>;
  createdAt: number;
}

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[crypto.randomInt(0, chars.length)];
  }
  return out;
}

export class RoomManager {
  private rooms = new Map<string, InternalRoom>();
  private clients = new Map<WebSocket, ClientConn>();
  private queue: Array<{
    client: ClientConn;
    mode: BattleMode;
    language: SupportedLanguageCode;
    intensity: RoastIntensity;
    joinedAt: number;
  }> = [];

  register(ws: WebSocket) {
    const conn: ClientConn = {
      ws,
      userId: `anon_${crypto.randomBytes(4).toString('hex')}`,
      name: 'Guest',
    };
    this.clients.set(ws, conn);

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString());
        this.handleMessage(conn, msg);
      } catch {
        this.send(ws, { type: 'error', message: 'Invalid room payload.' });
      }
    });

    ws.on('close', () => {
      this.handleDisconnect(conn);
      this.clients.delete(ws);
    });

    this.send(ws, { type: 'connected', stats: this.getStats() });
  }

  getStats() {
    let activeRooms = 0;
    let openRooms: Array<{
      roomCode: string;
      mode: BattleMode;
      language: SupportedLanguageCode;
      playerCount: number;
      spectatorCount: number;
      status: string;
    }> = [];

    for (const room of this.rooms.values()) {
      if (room.clients.size > 0) {
        activeRooms++;
        openRooms.push({
          roomCode: room.state.roomCode,
          mode: room.state.mode,
          language: room.state.language,
          playerCount: room.state.players.length,
          spectatorCount: room.state.spectatorCount,
          status: room.state.status,
        });
      }
    }

    return {
      onlineConnections: this.clients.size,
      activeRooms,
      waitingInQueue: this.queue.length,
      openRooms: openRooms.slice(0, 12),
    };
  }

  private send(ws: WebSocket, payload: unknown) {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private broadcastRoom(room: InternalRoom, payload: unknown) {
    const str = JSON.stringify(payload);
    for (const c of room.clients) {
      if (c.ws.readyState === c.ws.OPEN) {
        c.ws.send(str);
      }
    }
  }

  private broadcastStats() {
    const stats = this.getStats();
    const str = JSON.stringify({ type: 'stats', stats });
    for (const c of this.clients.values()) {
      if (c.ws.readyState === c.ws.OPEN) {
        c.ws.send(str);
      }
    }
  }

  private leaveCurrentRoom(conn: ClientConn) {
    // Remove from matchmaking queue
    this.queue = this.queue.filter((q) => q.client !== conn);

    if (!conn.roomCode) return;
    const room = this.rooms.get(conn.roomCode);
    if (!room) {
      conn.roomCode = undefined;
      return;
    }

    room.clients.delete(conn);
    if (conn.role === 'spectator') {
      room.state.spectatorCount = Math.max(
        0,
        Array.from(room.clients).filter((c) => c.role === 'spectator').length
      );
    }

    if (room.clients.size === 0) {
      this.rooms.delete(conn.roomCode);
    } else {
      this.broadcastRoom(room, { type: 'room:state', room: room.state });
    }
    conn.roomCode = undefined;
    conn.role = undefined;
    this.broadcastStats();
  }

  private handleDisconnect(conn: ClientConn) {
    this.leaveCurrentRoom(conn);
  }

  private createRoom(params: {
    host: ClientConn;
    mode: BattleMode;
    language: SupportedLanguageCode;
    intensity: RoastIntensity;
    topic?: string;
  }): InternalRoom {
    let code = generateRoomCode();
    while (this.rooms.has(code)) {
      code = generateRoomCode();
    }
    const modeMeta = GAME_MODES.find((m) => m.id === params.mode) ?? GAME_MODES[0];
    const resolvedTopic =
      params.mode === 'debate_wars'
        ? params.topic || DEBATE_TOPICS[Math.floor(Math.random() * DEBATE_TOPICS.length)].prompt
        : params.topic;

    const room: InternalRoom = {
      state: {
        roomCode: code,
        mode: params.mode,
        language: params.language,
        intensity: params.intensity,
        topic: resolvedTopic,
        status: 'waiting',
        hostId: params.host.userId,
        players: [{ id: params.host.userId, name: params.host.name, isReady: true, votes: 0 }],
        spectatorCount: 0,
        turnIndex: 0,
        round: 1,
        maxRounds: modeMeta.rounds,
        messages: [],
        verdict: null,
      },
      clients: new Set([params.host]),
      votesByVoter: new Map(),
      createdAt: Date.now(),
    };

    params.host.roomCode = code;
    params.host.role = 'player';
    this.rooms.set(code, room);
    return room;
  }

  private async handleMessage(conn: ClientConn, msg: Record<string, unknown>) {
    const type = String(msg.type || '');

    if (type === 'identify') {
      const uid = String(msg.userId || '').slice(0, 128).trim();
      const name = String(msg.name || 'Challenger').slice(0, 48).trim();
      if (uid) conn.userId = uid;
      if (name) conn.name = name;
      this.send(conn.ws, { type: 'identified', userId: conn.userId, name: conn.name });
      return;
    }

    if (type === 'room:create') {
      this.leaveCurrentRoom(conn);
      const room = this.createRoom({
        host: conn,
        mode: (String(msg.mode || 'roast_royale') as BattleMode),
        language: (String(msg.language || 'hinglish') as SupportedLanguageCode),
        intensity: (String(msg.intensity || 'spicy') as RoastIntensity),
        topic: typeof msg.topic === 'string' ? msg.topic.slice(0, 200) : undefined,
      });
      this.send(conn.ws, { type: 'room:state', room: room.state, role: 'player' });
      this.broadcastStats();
      return;
    }

    if (type === 'room:join') {
      const code = String(msg.roomCode || '').toUpperCase().trim().slice(0, 12);
      const room = this.rooms.get(code);
      if (!room) {
        this.send(conn.ws, { type: 'error', message: `Room ${code} was not found.` });
        return;
      }

      this.leaveCurrentRoom(conn);
      const existingPlayer = room.state.players.find((p) => p.id === conn.userId);
      const wantsSpectate = Boolean(msg.spectate);

      if (!wantsSpectate && !existingPlayer && room.state.players.length < 2) {
        room.state.players.push({ id: conn.userId, name: conn.name, isReady: true, votes: 0 });
        conn.role = 'player';
        if (room.state.players.length === 2 && room.state.status === 'waiting') {
          room.state.status = 'active';
          room.state.messages.push({
            id: `sys_${Date.now()}`,
            senderId: 'system',
            senderName: 'Arena',
            text: `${room.state.players[1].name} entered the arena! ${room.state.players[0].name} opens Round 1.`,
            language: room.state.language,
            timestamp: new Date().toISOString(),
          });
        }
      } else if (existingPlayer) {
        conn.role = 'player';
      } else {
        conn.role = 'spectator';
      }

      room.clients.add(conn);
      conn.roomCode = code;
      room.state.spectatorCount = Array.from(room.clients).filter((c) => c.role === 'spectator').length;
      this.send(conn.ws, { type: 'room:state', room: room.state, role: conn.role });
      this.broadcastRoom(room, { type: 'room:state', room: room.state });
      this.broadcastStats();
      return;
    }

    if (type === 'queue:join') {
      this.leaveCurrentRoom(conn);
      const mode = (String(msg.mode || 'roast_royale') as BattleMode);
      const language = (String(msg.language || 'hinglish') as SupportedLanguageCode);
      const intensity = (String(msg.intensity || 'spicy') as RoastIntensity);

      // Find a real waiting player with matching mode (and preferably language)
      const matchIdx = this.queue.findIndex(
        (q) => q.client.userId !== conn.userId && q.mode === mode
      );

      if (matchIdx >= 0) {
        const matched = this.queue.splice(matchIdx, 1)[0];
        const room = this.createRoom({
          host: matched.client,
          mode,
          language: matched.language,
          intensity: matched.intensity,
        });
        room.state.players.push({ id: conn.userId, name: conn.name, isReady: true, votes: 0 });
        room.state.status = 'active';
        room.clients.add(conn);
        conn.roomCode = room.state.roomCode;
        conn.role = 'player';
        room.state.messages.push({
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Arena',
          text: `Match found! ${room.state.players[0].name} vs ${room.state.players[1].name}. Round 1 begins.`,
          language: room.state.language,
          timestamp: new Date().toISOString(),
        });
        this.broadcastRoom(room, { type: 'room:state', room: room.state });
        this.send(matched.client.ws, { type: 'room:matched', roomCode: room.state.roomCode, role: 'player' });
        this.send(conn.ws, { type: 'room:matched', roomCode: room.state.roomCode, role: 'player' });
      } else {
        this.queue.push({ client: conn, mode, language, intensity, joinedAt: Date.now() });
        this.send(conn.ws, {
          type: 'queue:waiting',
          position: this.queue.length,
          mode,
          language,
        });
      }
      this.broadcastStats();
      return;
    }

    if (type === 'queue:leave' || type === 'room:leave') {
      this.leaveCurrentRoom(conn);
      this.send(conn.ws, { type: 'queue:left' });
      return;
    }

    if (type === 'room:message') {
      if (!conn.roomCode) return;
      const room = this.rooms.get(conn.roomCode);
      if (!room || room.state.status !== 'active') return;
      const text = String(msg.text || '').trim().slice(0, 600);
      if (!text) return;

      const activePlayer = room.state.players[room.state.turnIndex];
      if (!activePlayer || activePlayer.id !== conn.userId) {
        this.send(conn.ws, { type: 'error', message: 'Wait for your turn to drop your line.' });
        return;
      }

      const messageId = `msg_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
      room.state.messages.push({
        id: messageId,
        senderId: conn.userId,
        senderName: conn.name,
        text,
        language: String(msg.language || room.state.language),
        timestamp: new Date().toISOString(),
      });

      const totalPlayerTurns = room.state.messages.filter((m) => m.senderId !== 'system').length;
      const maxTotalTurns = room.state.maxRounds * 2;
      room.state.turnIndex = room.state.turnIndex === 0 ? 1 : 0;
      room.state.round = Math.min(room.state.maxRounds, Math.floor(totalPlayerTurns / 2) + 1);

      if (totalPlayerTurns >= maxTotalTurns) {
        room.state.status = 'judging';
        this.broadcastRoom(room, { type: 'room:state', room: room.state });
        try {
          const p0 = room.state.players[0];
          const p1 = room.state.players[1];
          const verdict = await judgeBattle({
            mode: room.state.mode,
            language: room.state.language,
            intensity: room.state.intensity,
            topic: room.state.topic,
            playerName: p0.name,
            opponentName: p1.name,
            transcript: room.state.messages
              .filter((m) => m.senderId !== 'system')
              .map((m) => ({
                sender: m.senderId === p0.id ? 'player' : 'opponent',
                senderName: m.senderName,
                text: m.text,
              })),
          });
          room.state.verdict = verdict;
          room.state.status = 'completed';
          this.broadcastRoom(room, { type: 'room:state', room: room.state });
        } catch (err) {
          room.state.status = 'completed';
          this.broadcastRoom(room, {
            type: 'error',
            message: err instanceof Error ? err.message : 'Judge failed.',
          });
          this.broadcastRoom(room, { type: 'room:state', room: room.state });
        }
      } else {
        this.broadcastRoom(room, { type: 'room:state', room: room.state });
      }
      return;
    }

    if (type === 'room:vote') {
      if (!conn.roomCode) return;
      const room = this.rooms.get(conn.roomCode);
      if (!room) return;
      const targetPlayerId = String(msg.playerId || '');
      if (!room.state.players.some((p) => p.id === targetPlayerId)) return;

      room.votesByVoter.set(conn.userId, targetPlayerId);
      for (const p of room.state.players) {
        p.votes = Array.from(room.votesByVoter.values()).filter((id) => id === p.id).length;
      }
      this.broadcastRoom(room, { type: 'room:state', room: room.state });
      return;
    }

    if (type === 'room:rematch') {
      if (!conn.roomCode) return;
      const room = this.rooms.get(conn.roomCode);
      if (!room || room.state.players.length < 2) return;
      room.votesByVoter.clear();
      for (const p of room.state.players) p.votes = 0;
      room.state.messages = [
        {
          id: `sys_${Date.now()}`,
          senderId: 'system',
          senderName: 'Arena',
          text: `Rematch locked! ${room.state.players[0].name} vs ${room.state.players[1].name}. Round 1 starts now.`,
          language: room.state.language,
          timestamp: new Date().toISOString(),
        },
      ];
      room.state.status = 'active';
      room.state.round = 1;
      room.state.turnIndex = 0;
      room.state.verdict = null;
      this.broadcastRoom(room, { type: 'room:state', room: room.state });
    }
  }
}
