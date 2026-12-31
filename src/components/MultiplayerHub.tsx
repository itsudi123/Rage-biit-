import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  Loader2,
  RotateCcw,
  Send,
  ThumbsUp,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/arenaData.ts';
import type {
  BattleMode,
  FriendshipRecord,
  MultiplayerRoomState,
  PublicProfile,
  RoastIntensity,
  SupportedLanguageCode,
} from '../types/arena.ts';
import {
  removeFriendship,
  respondFriendRequest,
  sendFriendRequest,
} from '../lib/firestoreService.ts';

interface MultiplayerHubProps {
  profile: PublicProfile | null;
  friendships: FriendshipRecord[];
  onRefreshFriends: () => void;
  onChallengeAiFallback: (mode: BattleMode) => void;
  onRequireAuth: () => void;
}

interface ServerStats {
  onlineConnections: number;
  activeRooms: number;
  waitingInQueue: number;
  openRooms: Array<{
    roomCode: string;
    mode: BattleMode;
    language: SupportedLanguageCode;
    playerCount: number;
    spectatorCount: number;
    status: string;
  }>;
}

export function MultiplayerHub({
  profile,
  friendships,
  onRefreshFriends,
  onChallengeAiFallback,
  onRequireAuth,
}: MultiplayerHubProps) {
  const [wsConnected, setWsConnected] = useState(false);
  const [stats, setStats] = useState<ServerStats>({
    onlineConnections: 0,
    activeRooms: 0,
    waitingInQueue: 0,
    openRooms: [],
  });
  const [room, setRoom] = useState<MultiplayerRoomState | null>(null);
  const [role, setRole] = useState<'player' | 'spectator'>('player');
  const [inQueue, setInQueue] = useState(false);
  const [mode, setMode] = useState<BattleMode>('roast_royale');
  const [language, setLanguage] = useState<SupportedLanguageCode>(
    profile?.preferredLanguage || 'hinglish'
  );
  const [intensity, setIntensity] = useState<RoastIntensity>(profile?.roastIntensity || 'spicy');
  const [joinCode, setJoinCode] = useState('');
  const [roomMsg, setRoomMsg] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Friends state
  const [friendHandle, setFriendHandle] = useState('');
  const [friendStatusMsg, setFriendStatusMsg] = useState<string | null>(null);
  const [addingFriend, setAddingFriend] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const myId = profile?.uid || 'guest';
  const myName = profile?.displayName || 'Guest';

  useEffect(() => {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${proto}//${window.location.host}/ws/rooms`);
    wsRef.current = ws;

    ws.onopen = () => {
      setWsConnected(true);
      ws.send(JSON.stringify({ type: 'identify', userId: myId, name: myName }));
    };

    ws.onmessage = (ev) => {
      try {
        const data = JSON.parse(ev.data);
        if (data.type === 'connected' || data.type === 'stats') {
          if (data.stats) setStats(data.stats);
        } else if (data.type === 'room:state') {
          setRoom(data.room);
          if (data.role) setRole(data.role);
          setInQueue(false);
          setErrorMsg(null);
        } else if (data.type === 'queue:waiting') {
          setInQueue(true);
          setErrorMsg(null);
        } else if (data.type === 'queue:left') {
          setInQueue(false);
        } else if (data.type === 'error') {
          setErrorMsg(data.message || 'Room error.');
        }
      } catch {
        // Ignore malformed frame
      }
    };

    ws.onclose = () => setWsConnected(false);

    return () => {
      ws.close();
      wsRef.current = null;
    };
  }, [myId, myName]);

  const sendWs = (payload: Record<string, unknown>) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(payload));
    } else {
      setErrorMsg('Connection to multiplayer server is offline. Please wait a second.');
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(true);
      setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      // Ignore
    }
  };

  const handleAddFriend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) {
      onRequireAuth();
      return;
    }
    if (!friendHandle.trim()) return;
    setAddingFriend(true);
    setFriendStatusMsg(null);
    try {
      await sendFriendRequest(profile, friendHandle);
      setFriendHandle('');
      setFriendStatusMsg('Friend challenge request sent.');
      onRefreshFriends();
    } catch (err) {
      setFriendStatusMsg(err instanceof Error ? err.message : 'Could not send request.');
    } finally {
      setAddingFriend(false);
    }
  };

  const handleSendRoomMessage = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomMsg.trim()) return;
    sendWs({ type: 'room:message', text: roomMsg.trim(), language });
    setRoomMsg('');
  };

  const isMyTurn =
    room &&
    room.status === 'active' &&
    role === 'player' &&
    room.players[room.turnIndex]?.id === myId;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Multiplayer Arena · {wsConnected ? 'Real-Time Server Connected' : 'Connecting…'}
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            Human vs Human & Friends
          </h1>
        </div>
        <div className="flex items-center gap-6 text-xs text-zinc-400">
          <span>
            <strong className="font-mono-tabular text-sm text-white">{stats.onlineConnections}</strong>{' '}
            connected
          </span>
          <span>
            <strong className="font-mono-tabular text-sm text-white">{stats.activeRooms}</strong>{' '}
            live rooms
          </span>
          <span>
            <strong className="font-mono-tabular text-sm text-white">{stats.waitingInQueue}</strong>{' '}
            in queue
          </span>
        </div>
      </div>

      {errorMsg && (
        <div className="mt-4 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Active Room View */}
      {room ? (
        <div className="mt-6 rounded-2xl border border-white/10 bg-[#0d0f15] p-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <div className="flex items-center gap-3">
                <span className="font-mono-tabular text-2xl font-bold tracking-widest text-white">
                  {room.roomCode}
                </span>
                <button
                  onClick={() => handleCopyCode(room.roomCode)}
                  className="flex items-center gap-1 rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-zinc-200 hover:bg-white/10"
                >
                  {copiedCode ? <Check className="h-3 w-3 text-emerald-400" /> : <Copy className="h-3 w-3" />}
                  {copiedCode ? 'Copied' : 'Copy Code'}
                </button>
              </div>
              <p className="mt-1 text-xs text-zinc-400">
                {room.mode.replace(/_/g, ' ')} · {room.language} · Round {room.round}/{room.maxRounds} ·{' '}
                {room.spectatorCount} spectators
              </p>
            </div>
            <div className="flex items-center gap-2">
              {room.status === 'completed' && (
                <button
                  onClick={() => sendWs({ type: 'room:rematch' })}
                  className="flex items-center gap-1.5 rounded-lg bg-[#ff1e3c] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e11834]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Rematch
                </button>
              )}
              <button
                onClick={() => {
                  sendWs({ type: 'room:leave' });
                  setRoom(null);
                }}
                className="rounded-lg border border-white/15 px-4 py-2 text-xs text-zinc-300 hover:bg-white/10"
              >
                Leave Room
              </button>
            </div>
          </div>

          {/* Players & Audience Voting */}
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            {room.players.map((p, i) => (
              <div
                key={p.id}
                className={`flex items-center justify-between rounded-xl border p-4 ${
                  room.status === 'active' && room.turnIndex === i
                    ? 'border-[#ff1e3c] bg-[#ff1e3c]/10'
                    : 'border-white/10 bg-[#141720]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    {p.name} {p.id === myId ? '(You)' : ''}
                  </p>
                  <p className="text-[11px] text-zinc-400">
                    {room.status === 'active' && room.turnIndex === i
                      ? 'Active turn'
                      : 'Waiting turn'}
                  </p>
                </div>
                <button
                  onClick={() => sendWs({ type: 'room:vote', playerId: p.id })}
                  className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-black/30 px-3 py-1.5 text-xs text-zinc-200 hover:border-[#ff1e3c]"
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="font-mono-tabular">{p.votes}</span>
                </button>
              </div>
            ))}
            {room.players.length < 2 && (
              <div className="flex items-center justify-center rounded-xl border border-dashed border-white/15 p-4 text-xs text-zinc-400">
                Waiting for a real challenger to join room <strong className="ml-1 text-white">{room.roomCode}</strong>…
              </div>
            )}
          </div>

          {room.topic && (
            <p className="mt-4 rounded-lg bg-white/5 px-4 py-2 text-xs text-zinc-300">
              Topic: <strong className="text-white">{room.topic}</strong>
            </p>
          )}

          {/* Transcript */}
          <div className="my-4 max-h-80 space-y-2.5 overflow-y-auto rounded-xl bg-black/30 p-4">
            {room.messages.length === 0 ? (
              <p className="py-8 text-center text-xs text-zinc-500">
                Share code <strong className="text-white">{room.roomCode}</strong> with a friend to start the battle. No bots will ever pose as human players.
              </p>
            ) : (
              room.messages.map((m) => (
                <div
                  key={m.id}
                  className={`rounded-lg px-3.5 py-2 text-xs ${
                    m.senderId === 'system'
                      ? 'text-center text-zinc-400'
                      : m.senderId === myId
                        ? 'ml-12 bg-[#ff1e3c] text-white'
                        : 'mr-12 border border-white/10 bg-[#151821] text-zinc-100'
                  }`}
                >
                  {m.senderId !== 'system' && (
                    <p className="mb-0.5 text-[10px] font-medium opacity-75">{m.senderName}</p>
                  )}
                  <p>{m.text}</p>
                </div>
              ))
            )}
          </div>

          {room.verdict && (
            <div className="mb-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-4 text-xs text-zinc-200">
              <p className="font-semibold text-white">
                AI Judge Verdict: {room.verdict.winner === 'draw' ? 'Split Draw' : room.verdict.winner === 'player' ? `${room.players[0]?.name} Wins` : `${room.players[1]?.name} Wins`} ({room.verdict.playerScore} – {room.verdict.opponentScore})
              </p>
              <p className="mt-1 text-zinc-300">{room.verdict.summary}</p>
            </div>
          )}

          {role === 'player' && room.status === 'active' && (
            <form onSubmit={handleSendRoomMessage} className="flex gap-2">
              <input
                type="text"
                value={roomMsg}
                onChange={(e) => setRoomMsg(e.target.value)}
                disabled={!isMyTurn}
                placeholder={
                  isMyTurn
                    ? 'Your turn — drop your comeback…'
                    : `Waiting for ${room.players[room.turnIndex]?.name || 'opponent'}…`
                }
                className="h-11 flex-1 rounded-lg border border-white/10 bg-[#141720] px-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff1e3c] disabled:opacity-50"
              />
              <button
                type="submit"
                disabled={!isMyTurn || !roomMsg.trim()}
                className="flex h-11 items-center gap-2 rounded-lg bg-[#ff1e3c] px-5 text-sm font-semibold text-white disabled:opacity-40"
              >
                <Send className="h-4 w-4" /> Send
              </button>
            </form>
          )}
        </div>
      ) : (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Matchmaking & Room Creation */}
          <div className="space-y-6 lg:col-span-7">
            <div className="rounded-2xl border border-white/10 bg-[#0d0f15] p-6">
              <h2 className="font-display text-2xl font-bold text-white">Launch or Join a Room</h2>
              <p className="mt-1 text-xs text-zinc-400">
                Real players only. Create a private code or enter the live matchmaking queue.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as BattleMode)}
                  className="rounded-lg border border-white/10 bg-[#141720] px-3 py-2.5 text-xs text-white outline-none focus:border-[#ff1e3c]"
                >
                  <option value="roast_royale">Roast Royale</option>
                  <option value="debate_wars">Debate Wars</option>
                  <option value="rage_bait">Rage Bait Battle</option>
                </select>

                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value as SupportedLanguageCode)}
                  className="rounded-lg border border-white/10 bg-[#141720] px-3 py-2.5 text-xs text-white outline-none focus:border-[#ff1e3c]"
                >
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>

                <select
                  value={intensity}
                  onChange={(e) => setIntensity(e.target.value as RoastIntensity)}
                  className="rounded-lg border border-white/10 bg-[#141720] px-3 py-2.5 text-xs text-white outline-none focus:border-[#ff1e3c]"
                >
                  <option value="playful">Playful</option>
                  <option value="spicy">Spicy</option>
                  <option value="savage">Savage</option>
                </select>
              </div>

              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={() => sendWs({ type: 'room:create', mode, language, intensity })}
                  className="rounded-lg bg-[#ff1e3c] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#e11834] whitespace-nowrap shrink-0"
                >
                  Create Private Room
                </button>
                {inQueue ? (
                  <button
                    onClick={() => sendWs({ type: 'queue:leave' })}
                    className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-5 py-2.5 text-xs font-semibold text-amber-200 whitespace-nowrap shrink-0"
                  >
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Searching… (Cancel)
                  </button>
                ) : (
                  <button
                    onClick={() => sendWs({ type: 'queue:join', mode, language, intensity })}
                    className="rounded-lg border border-white/15 bg-white/5 px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                  >
                    Find Live Match
                  </button>
                )}
              </div>

              {inQueue && (
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#141720] px-4 py-3 text-xs text-zinc-300">
                  <span>Waiting honestly for another human player ({stats.waitingInQueue} queued)…</span>
                  <button
                    onClick={() => {
                      sendWs({ type: 'queue:leave' });
                      onChallengeAiFallback(mode);
                    }}
                    className="font-semibold text-[#ff1e3c] hover:underline whitespace-nowrap shrink-0"
                  >
                    Battle AI Instead
                  </button>
                </div>
              )}

              <div className="mt-6 border-t border-white/10 pt-5">
                <label className="text-xs text-zinc-400">Join by Room Code</label>
                <div className="mt-2 flex gap-2">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                    placeholder="e.g. A7K9P2"
                    maxLength={8}
                    className="font-mono-tabular h-10 flex-1 rounded-lg border border-white/10 bg-[#141720] px-3 text-sm uppercase tracking-widest text-white placeholder-zinc-600 outline-none focus:border-[#ff1e3c]"
                  />
                  <button
                    onClick={() => sendWs({ type: 'room:join', roomCode: joinCode, spectate: false })}
                    disabled={!joinCode.trim()}
                    className="rounded-lg border border-white/15 px-4 text-xs font-semibold text-white hover:bg-white/10 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    Join Battle
                  </button>
                  <button
                    onClick={() => sendWs({ type: 'room:join', roomCode: joinCode, spectate: true })}
                    disabled={!joinCode.trim()}
                    className="flex items-center gap-1 rounded-lg border border-white/10 px-3 text-xs text-zinc-300 hover:bg-white/10 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Eye className="h-3.5 w-3.5" /> Watch
                  </button>
                </div>
              </div>
            </div>

            {/* Live Open Rooms */}
            <div className="rounded-2xl border border-white/10 bg-[#0d0f15] p-6">
              <h3 className="text-sm font-semibold text-white">Open Arena Rooms</h3>
              {stats.openRooms.length === 0 ? (
                <p className="mt-3 text-xs text-zinc-500">
                  No open rooms right now. Create a private room above and share the code.
                </p>
              ) : (
                <div className="mt-3 divide-y divide-white/10">
                  {stats.openRooms.map((r) => (
                    <div key={r.roomCode} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <span className="font-mono-tabular font-semibold text-white">{r.roomCode}</span>
                        <span className="ml-2 text-zinc-400">
                          {r.mode.replace(/_/g, ' ')} · {r.language} · {r.playerCount}/2 players
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          sendWs({
                            type: 'room:join',
                            roomCode: r.roomCode,
                            spectate: r.playerCount >= 2,
                          })
                        }
                        className="rounded-md bg-white/10 px-3 py-1.5 font-medium text-white hover:bg-[#ff1e3c]"
                      >
                        {r.playerCount >= 2 ? 'Spectate' : 'Join'}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Friends & Rivalries */}
          <div className="rounded-2xl border border-white/10 bg-[#0d0f15] p-6 lg:col-span-5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Users className="h-4 w-4 text-[#ff1e3c]" />
                <h2 className="font-display text-2xl font-bold text-white">Friends & Rivals</h2>
              </div>
              {profile && (
                <span className="text-[11px] text-zinc-400">@{profile.handle}</span>
              )}
            </div>

            <form onSubmit={handleAddFriend} className="mt-4 flex gap-2">
              <input
                type="text"
                value={friendHandle}
                onChange={(e) => setFriendHandle(e.target.value)}
                placeholder="Add by handle (e.g. @rohan_9x)"
                className="h-10 flex-1 rounded-lg border border-white/10 bg-[#141720] px-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ff1e3c]"
              />
              <button
                type="submit"
                disabled={addingFriend || !friendHandle.trim()}
                className="flex h-10 items-center gap-1.5 rounded-lg bg-[#ff1e3c] px-4 text-xs font-semibold text-white disabled:opacity-40 whitespace-nowrap shrink-0"
              >
                <UserPlus className="h-3.5 w-3.5" /> Add
              </button>
            </form>

            {friendStatusMsg && (
              <p className="mt-2 text-xs text-zinc-300">{friendStatusMsg}</p>
            )}

            {!profile ? (
              <div className="mt-6 rounded-xl border border-white/10 bg-[#141720] p-4 text-center text-xs text-zinc-400">
                <p>Sign in with Google to add friends and track rivalries.</p>
                <button
                  onClick={onRequireAuth}
                  className="mt-3 rounded-lg bg-white px-4 py-2 text-xs font-semibold text-black hover:bg-zinc-200"
                >
                  Sign In
                </button>
              </div>
            ) : friendships.length === 0 ? (
              <p className="mt-6 text-xs text-zinc-500">
                No friends yet. Share your handle <strong className="text-zinc-200">@{profile.handle}</strong> or send a request above.
              </p>
            ) : (
              <div className="mt-5 divide-y divide-white/10">
                {friendships.map((fr) => {
                  const isIncoming = fr.recipientId === profile.uid && fr.status === 'pending';
                  const otherName =
                    fr.requesterId === profile.uid ? fr.recipientName : fr.requesterName;
                  return (
                    <div key={fr.id} className="flex items-center justify-between py-3 text-xs">
                      <div>
                        <p className="font-semibold text-white">{otherName}</p>
                        <p className="text-[11px] capitalize text-zinc-500">{fr.status}</p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {isIncoming && (
                          <>
                            <button
                              onClick={async () => {
                                await respondFriendRequest(fr.id, 'accepted');
                                onRefreshFriends();
                              }}
                              aria-label="Accept friend"
                              className="rounded-md bg-emerald-600 p-1.5 text-white hover:bg-emerald-500"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                            <button
                              onClick={async () => {
                                await respondFriendRequest(fr.id, 'blocked');
                                onRefreshFriends();
                              }}
                              aria-label="Block user"
                              className="rounded-md bg-zinc-700 p-1.5 text-white hover:bg-zinc-600"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </>
                        )}
                        {fr.status === 'accepted' && (
                          <button
                            onClick={() =>
                              sendWs({ type: 'room:create', mode, language, intensity })
                            }
                            className="rounded-md border border-white/15 px-2.5 py-1 text-[11px] text-zinc-200 hover:border-[#ff1e3c]"
                          >
                            Challenge
                          </button>
                        )}
                        <button
                          onClick={async () => {
                            await removeFriendship(fr.id);
                            onRefreshFriends();
                          }}
                          aria-label="Remove friendship"
                          className="p-1.5 text-zinc-500 hover:text-red-400"
                        >
                          <UserMinus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
