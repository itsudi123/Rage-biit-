import { useEffect, useRef, useState } from 'react';
import {
  Gavel,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Send,
  Volume2,
} from 'lucide-react';
import { AI_CHARACTERS, SUPPORTED_LANGUAGES } from '../data/arenaData.ts';
import type {
  AICharacter,
  BattleMessageItem,
  BattleVerdict,
  RoastIntensity,
  SupportedLanguageCode,
} from '../types/arena.ts';
import { playArenaTone } from '../lib/soundFx.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';
import { BattleVerdictModal } from './BattleVerdictModal.tsx';

interface VoiceBattleRoomProps {
  initialCharacter: AICharacter;
  unlockedIds: string[];
  playerName: string;
  defaultLanguage: SupportedLanguageCode;
  defaultIntensity: RoastIntensity;
  soundEnabled: boolean;
  onExit: () => void;
  onBattleComplete: (payload: {
    verdict: BattleVerdict;
    messages: BattleMessageItem[];
    language: SupportedLanguageCode;
    intensity: RoastIntensity;
  }) => Promise<void>;
  onReportContent: (targetId: string, reason: string, details: string) => void;
}

function float32ToPcm16Base64(float32: Float32Array): string {
  const buf = new ArrayBuffer(float32.length * 2);
  const view = new DataView(buf);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    view.setInt16(i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
  }
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin);
}

function pcm24Base64ToFloat32(base64: string): Float32Array {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(bytes.byteLength / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

export function VoiceBattleRoom({
  initialCharacter,
  unlockedIds,
  playerName,
  defaultLanguage,
  defaultIntensity,
  soundEnabled,
  onExit,
  onBattleComplete,
  onReportContent,
}: VoiceBattleRoomProps) {
  const [character, setCharacter] = useState<AICharacter>(initialCharacter);
  const [language, setLanguage] = useState<SupportedLanguageCode>(defaultLanguage);
  const [intensity, setIntensity] = useState<RoastIntensity>(defaultIntensity);
  const [sessionState, setSessionState] = useState<'idle' | 'connecting' | 'live' | 'fallback'>('idle');
  const [micMuted, setMicMuted] = useState(false);
  const [isAiSpeaking, setIsAiSpeaking] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [transcript, setTranscript] = useState<BattleMessageItem[]>([]);
  const [liveUserDraft, setLiveUserDraft] = useState('');
  const [liveAiDraft, setLiveAiDraft] = useState('');
  const [fallbackInput, setFallbackInput] = useState('');
  const [isSendingText, setIsSendingText] = useState(false);
  const [isJudging, setIsJudging] = useState(false);
  const [verdict, setVerdict] = useState<BattleVerdict | null>(null);
  const [savingVerdict, setSavingVerdict] = useState(false);
  const [waveform, setWaveform] = useState<number[]>(() => Array(28).fill(0.08));

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const micMutedRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const aiSpeakingTimeoutRef = useRef<number | null>(null);
  const draftUserRef = useRef('');
  const draftAiRef = useRef('');

  useEffect(() => {
    micMutedRef.current = micMuted;
  }, [micMuted]);

  useEffect(() => {
    if (sessionState !== 'live' && sessionState !== 'fallback') return;
    const t = window.setInterval(() => setElapsedSec((s) => s + 1), 1000);
    return () => window.clearInterval(t);
  }, [sessionState]);

  const stopLiveSession = () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (aiSpeakingTimeoutRef.current) window.clearTimeout(aiSpeakingTimeoutRef.current);
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop();
      } catch {
        // Ignore
      }
    });
    activeSourcesRef.current = [];
    processorRef.current?.disconnect();
    micStreamRef.current?.getTracks().forEach((t) => t.stop());
    inputCtxRef.current?.close().catch(() => {});
    outputCtxRef.current?.close().catch(() => {});
    wsRef.current?.close();
    wsRef.current = null;
    micStreamRef.current = null;
    inputCtxRef.current = null;
    outputCtxRef.current = null;
    processorRef.current = null;
    analyserRef.current = null;
    nextStartTimeRef.current = 0;
    setIsAiSpeaking(false);
    setWaveform(Array(28).fill(0.08));
  };

  useEffect(() => {
    return () => stopLiveSession();
  }, []);

  const playPcm24Chunk = (base64: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;
    const samples = pcm24Base64ToFloat32(base64);
    if (samples.length === 0) return;

    const buffer = outCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const src = outCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(outCtx.destination);

    const startAt = Math.max(outCtx.currentTime, nextStartTimeRef.current);
    src.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;
    activeSourcesRef.current.push(src);

    setIsAiSpeaking(true);
    if (aiSpeakingTimeoutRef.current) window.clearTimeout(aiSpeakingTimeoutRef.current);
    aiSpeakingTimeoutRef.current = window.setTimeout(() => {
      setIsAiSpeaking(false);
    }, Math.max(250, buffer.duration * 1000 + 180));

    // Drive subtle waveform energy from real AI audio chunk amplitude
    const bars: number[] = [];
    const step = Math.max(1, Math.floor(samples.length / 28));
    for (let i = 0; i < 28; i++) {
      let peak = 0;
      for (let j = 0; j < step; j++) {
        const idx = i * step + j;
        if (idx < samples.length) peak = Math.max(peak, Math.abs(samples[idx]));
      }
      bars.push(Math.max(0.1, Math.min(1, peak * 2.2)));
    }
    setWaveform(bars);

    src.onended = () => {
      activeSourcesRef.current = activeSourcesRef.current.filter((s) => s !== src);
    };
  };

  const startWaveformLoop = () => {
    const analyser = analyserRef.current;
    if (!analyser) return;
    const data = new Uint8Array(analyser.frequencyBinCount);
    const tick = () => {
      if (!analyserRef.current) return;
      if (!micMutedRef.current) {
        analyser.getByteFrequencyData(data);
        const bars: number[] = [];
        const step = Math.max(1, Math.floor(data.length / 28));
        for (let i = 0; i < 28; i++) {
          let sum = 0;
          for (let j = 0; j < step; j++) sum += data[i * step + j] || 0;
          const v = sum / (step * 255);
          bars.push(Math.max(0.08, Math.min(1, v * 1.8)));
        }
        setWaveform(bars);
      }
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
  };

  const handleStartLive = async () => {
    setStatusError(null);
    setSessionState('connecting');
    setElapsedSec(0);
    setTranscript([]);
    setLiveUserDraft('');
    setLiveAiDraft('');
    draftUserRef.current = '';
    draftAiRef.current = '';
    playArenaTone('mic', soundEnabled);

    if (!navigator.mediaDevices?.getUserMedia) {
      setStatusError('Microphone access is unavailable in this browser. Switching to Voice Text Fallback.');
      setSessionState('fallback');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      const inputCtx = new AudioContext({ sampleRate: 16000 });
      const outputCtx = new AudioContext({ sampleRate: 24000 });
      inputCtxRef.current = inputCtx;
      outputCtxRef.current = outputCtx;

      const source = inputCtx.createMediaStreamSource(stream);
      const analyser = inputCtx.createAnalyser();
      analyser.fftSize = 128;
      analyserRef.current = analyser;
      source.connect(analyser);

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${proto}//${window.location.host}/ws/live?characterId=${encodeURIComponent(
        character.id
      )}&language=${encodeURIComponent(language)}&intensity=${encodeURIComponent(intensity)}`;
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ready') {
            setSessionState('live');
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;
            source.connect(processor);
            processor.connect(inputCtx.destination);
            processor.onaudioprocess = (e) => {
              if (micMutedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const base64 = float32ToPcm16Base64(e.inputBuffer.getChannelData(0));
              ws.send(JSON.stringify({ type: 'audio', audio: base64 }));
            };
            startWaveformLoop();
          } else if (msg.type === 'audio' && msg.audio) {
            playPcm24Chunk(msg.audio);
          } else if (msg.type === 'inputTranscript' && msg.text) {
            draftUserRef.current += msg.text;
            setLiveUserDraft(draftUserRef.current);
          } else if (msg.type === 'outputTranscript' && msg.text) {
            draftAiRef.current += msg.text;
            setLiveAiDraft(draftAiRef.current);
          } else if (msg.type === 'interrupted') {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // Ignore
              }
            });
            activeSourcesRef.current = [];
            nextStartTimeRef.current = 0;
            setIsAiSpeaking(false);
          } else if (msg.type === 'turnComplete') {
            const committed: BattleMessageItem[] = [];
            if (draftUserRef.current.trim()) {
              committed.push({
                id: `vu_${Date.now()}`,
                sender: 'player',
                senderName: playerName,
                text: draftUserRef.current.trim(),
                language,
                timestamp: new Date().toISOString(),
              });
              draftUserRef.current = '';
              setLiveUserDraft('');
            }
            if (draftAiRef.current.trim()) {
              committed.push({
                id: `va_${Date.now() + 1}`,
                sender: 'opponent',
                senderName: character.name,
                text: draftAiRef.current.trim(),
                language,
                timestamp: new Date().toISOString(),
              });
              draftAiRef.current = '';
              setLiveAiDraft('');
            }
            if (committed.length > 0) {
              setTranscript((prev) => [...prev, ...committed]);
            }
          } else if (msg.type === 'error') {
            setStatusError(msg.message || 'Live voice stream unavailable. Using text+TTS fallback.');
            stopLiveSession();
            setSessionState('fallback');
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onerror = () => {
        setStatusError('Live voice WebSocket unavailable. Switched to turn-by-turn voice fallback.');
        stopLiveSession();
        setSessionState('fallback');
      };
    } catch {
      setStatusError('Microphone permission denied. Allow mic access or battle using the text fallback.');
      stopLiveSession();
      setSessionState('fallback');
    }
  };

  const handleLanguageChange = (nextLang: SupportedLanguageCode) => {
    setLanguage(nextLang);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(
        JSON.stringify({ type: 'updateContext', language: nextLang, intensity })
      );
    }
  };

  const handleSendFallbackText = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fallbackInput.trim();
    if (!trimmed || isSendingText) return;
    setFallbackInput('');
    setStatusError(null);

    if (sessionState === 'live' && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed }));
      setTranscript((prev) => [
        ...prev,
        {
          id: `vt_${Date.now()}`,
          sender: 'player',
          senderName: playerName,
          text: trimmed,
          language,
          timestamp: new Date().toISOString(),
        },
      ]);
      return;
    }

    // Turn-by-turn TTS fallback
    const playerMsg: BattleMessageItem = {
      id: `fp_${Date.now()}`,
      sender: 'player',
      senderName: playerName,
      text: trimmed,
      language,
      timestamp: new Date().toISOString(),
    };
    const next = [...transcript, playerMsg];
    setTranscript(next);
    setIsSendingText(true);

    try {
      const resp = await fetch('/api/battle/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId: character.id,
          mode: 'voice_battle',
          language,
          autoDetectLanguage: true,
          intensity,
          round: Math.max(1, Math.ceil(next.length / 2)),
          maxRounds: 4,
          history: next.map((m) => ({ sender: m.sender, text: m.text })),
          playerMessage: trimmed,
          includeAudio: true,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Voice battle reply failed.');
      const aiMsg: BattleMessageItem = {
        id: `fa_${Date.now()}`,
        sender: 'opponent',
        senderName: character.name,
        text: data.reply,
        language: data.detectedLanguage || language,
        timestamp: new Date().toISOString(),
        audioData: data.audio?.data,
      };
      setTranscript((prev) => [...prev, aiMsg]);
      if (data.audio?.data) {
        const audio = new Audio(`data:${data.audio.mimeType || 'audio/wav'};base64,${data.audio.data}`);
        setIsAiSpeaking(true);
        audio.onended = () => setIsAiSpeaking(false);
        audio.onerror = () => setIsAiSpeaking(false);
        audio.play().catch(() => setIsAiSpeaking(false));
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to send line.');
    } finally {
      setIsSendingText(false);
    }
  };

  const handleEndAndJudge = async () => {
    stopLiveSession();
    const finalTranscript = [...transcript];
    if (draftUserRef.current.trim()) {
      finalTranscript.push({
        id: `end_u_${Date.now()}`,
        sender: 'player',
        senderName: playerName,
        text: draftUserRef.current.trim(),
        language,
        timestamp: new Date().toISOString(),
      });
    }
    if (draftAiRef.current.trim()) {
      finalTranscript.push({
        id: `end_a_${Date.now()}`,
        sender: 'opponent',
        senderName: character.name,
        text: draftAiRef.current.trim(),
        language,
        timestamp: new Date().toISOString(),
      });
    }

    if (finalTranscript.filter((m) => m.sender === 'player').length === 0) {
      setSessionState('idle');
      return;
    }

    setIsJudging(true);
    setStatusError(null);
    try {
      const resp = await fetch('/api/battle/judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: 'voice_battle',
          language,
          intensity,
          opponentName: character.name,
          opponentId: character.id,
          playerName,
          transcript: finalTranscript.map((m) => ({
            sender: m.sender,
            senderName: m.senderName,
            text: m.text,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Judging failed.');
      setVerdict(data);
      playArenaTone(data.winner === 'player' ? 'win' : 'lose', soundEnabled);
      setSavingVerdict(true);
      await onBattleComplete({
        verdict: data,
        messages: finalTranscript,
        language,
        intensity,
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Unable to judge voice battle.');
    } finally {
      setSavingVerdict(false);
      setIsJudging(false);
    }
  };

  const formattedTime = `${Math.floor(elapsedSec / 60)}:${String(elapsedSec % 60).padStart(2, '0')}`;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium text-zinc-400">
            Rage Voice · {sessionState === 'live' ? 'Live Audio Connected' : sessionState === 'fallback' ? 'Turn Voice Fallback' : 'Ready'}
          </p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            Live Voice Battle Stage
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <div className="font-mono-tabular rounded-lg bg-[#12141b] px-3.5 py-2 text-sm font-semibold text-white">
            {formattedTime}
          </div>
          <select
            value={language}
            onChange={(e) => handleLanguageChange(e.target.value as SupportedLanguageCode)}
            aria-label="Voice battle language"
            className="rounded-lg border border-white/10 bg-[#12141b] px-3 py-2 text-xs text-white outline-none focus:border-[#ff1e3c]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split Stage */}
      <div className="mt-6 grid items-stretch gap-6 lg:grid-cols-12">
        {/* Opponent Voice Stage */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-gradient-to-b from-[#13151d] to-[#0a0b0f] p-6 lg:col-span-7">
          {/* Character selector when idle */}
          {sessionState === 'idle' && (
            <div className="mb-5 flex flex-wrap items-center gap-2 border-b border-white/10 pb-4">
              {AI_CHARACTERS.filter((c) => unlockedIds.includes(c.id)).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setCharacter(c)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    character.id === c.id
                      ? 'bg-[#ff1e3c] text-white'
                      : 'bg-white/5 text-zinc-400 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}

          <div className="flex flex-1 flex-col items-center justify-center py-6 text-center">
            <div
              className={`rounded-2xl p-1 transition-all duration-300 ${
                isAiSpeaking ? 'bg-[#ff1e3c] rage-glow' : 'bg-white/10'
              }`}
            >
              <CharacterAvatar character={character} size="xl" />
            </div>

            <h2 className="font-display mt-5 text-4xl font-extrabold tracking-tight text-white">
              {character.name}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {character.region} · Voice: {character.voiceName} · {character.difficulty}
            </p>
            <p className="mt-2 max-w-md text-sm text-zinc-300">{character.tagline}</p>

            {/* Live Waveform Visualizer */}
            <div className="mt-7 flex h-16 w-full max-w-md items-center justify-center gap-1.5">
              {waveform.map((v, idx) => (
                <span
                  key={idx}
                  className={`w-1.5 rounded-full transition-all duration-100 ${
                    isAiSpeaking
                      ? 'bg-[#ff1e3c]'
                      : sessionState === 'live' && !micMuted
                        ? 'bg-white'
                        : 'bg-white/20'
                  }`}
                  style={{ height: `${Math.round(v * 58)}px` }}
                />
              ))}
            </div>

            <p className="mt-3 text-xs text-zinc-400">
              {sessionState === 'connecting'
                ? 'Connecting real-time audio channel…'
                : sessionState === 'live'
                  ? isAiSpeaking
                    ? `${character.name} is speaking — speak anytime to interrupt`
                    : micMuted
                      ? 'Microphone muted'
                      : 'Listening live — speak in any language'
                  : sessionState === 'fallback'
                    ? 'Type or speak below for turn-by-turn voiced comebacks'
                    : 'Allow microphone access to launch a real-time spoken duel'}
            </p>
          </div>

          {/* Primary Mic Controls */}
          <div className="mt-4 flex flex-wrap items-center justify-center gap-3 border-t border-white/10 pt-5">
            {sessionState === 'idle' ? (
              <>
                <button
                  onClick={handleStartLive}
                  className="flex items-center gap-2 rounded-xl bg-[#ff1e3c] px-7 py-3.5 text-sm font-semibold text-white transition-all hover:bg-[#e11834] rage-glow whitespace-nowrap shrink-0"
                >
                  <Mic className="h-4 w-4" />
                  Start Live Voice Battle
                </button>
                <button
                  onClick={() => setSessionState('fallback')}
                  className="rounded-xl border border-white/15 px-5 py-3.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  Use Text + TTS Mode
                </button>
              </>
            ) : (
              <>
                {sessionState === 'live' && (
                  <button
                    onClick={() => setMicMuted((m) => !m)}
                    className={`flex items-center gap-2 rounded-xl border px-5 py-3 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      micMuted
                        ? 'border-amber-500/50 bg-amber-500/15 text-amber-300'
                        : 'border-white/15 bg-white/5 text-white hover:bg-white/10'
                    }`}
                  >
                    {micMuted ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                    {micMuted ? 'Unmute Mic' : 'Mute Mic'}
                  </button>
                )}

                <button
                  onClick={handleEndAndJudge}
                  disabled={isJudging}
                  className="flex items-center gap-2 rounded-xl bg-[#ff1e3c] px-5 py-3 text-xs font-semibold text-white transition-colors hover:bg-[#e11834] disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isJudging ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Gavel className="h-4 w-4" />
                  )}
                  End & Judge Battle
                </button>

                <button
                  onClick={() => {
                    stopLiveSession();
                    setSessionState('idle');
                  }}
                  className="flex items-center gap-2 rounded-xl border border-white/15 px-4 py-3 text-xs text-zinc-300 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                >
                  <PhoneOff className="h-4 w-4" />
                  Stop
                </button>
              </>
            )}
          </div>
        </div>

        {/* Live Transcript & Fallback Panel */}
        <div className="flex flex-col rounded-2xl border border-white/10 bg-[#0d0f15] p-5 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Radio className={`h-4 w-4 ${sessionState === 'live' ? 'text-[#ff1e3c]' : 'text-zinc-500'}`} />
              <h3 className="text-sm font-semibold text-white">Live Transcript</h3>
            </div>
            <div className="flex items-center gap-1 rounded-md bg-white/5 p-0.5">
              {(['playful', 'spicy', 'savage'] as RoastIntensity[]).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => setIntensity(lvl)}
                  className={`rounded px-2 py-1 text-[11px] capitalize ${
                    intensity === lvl ? 'bg-[#ff1e3c] text-white' : 'text-zinc-400'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {statusError && (
            <div className="mt-3 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
              {statusError}
            </div>
          )}

          <div className="my-4 flex-1 space-y-3 overflow-y-auto pr-1" style={{ minHeight: '280px', maxHeight: '420px' }}>
            {transcript.length === 0 && !liveUserDraft && !liveAiDraft && (
              <div className="flex h-full flex-col items-center justify-center py-12 text-center text-xs text-zinc-500">
                <Volume2 className="mb-2 h-6 w-6 opacity-40" />
                <p>Spoken exchanges and AI comebacks appear live here.</p>
                <p className="mt-1 text-zinc-600">Try opening in Hinglish, Marathi, Punjabi, or English.</p>
              </div>
            )}

            {transcript.map((m) => (
              <div
                key={m.id}
                className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed ${
                  m.sender === 'player'
                    ? 'ml-6 bg-[#ff1e3c]/90 text-white'
                    : 'mr-6 border border-white/10 bg-[#151821] text-zinc-100'
                }`}
              >
                <p className="mb-0.5 text-[10px] font-medium opacity-75">
                  {m.senderName}
                  {m.sender === 'opponent' && ' · AI'}
                </p>
                <p>{m.text}</p>
                {m.audioData && (
                  <button
                    onClick={() => {
                      const a = new Audio(`data:audio/wav;base64,${m.audioData}`);
                      a.play().catch(() => {});
                    }}
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] text-zinc-300 hover:text-white"
                  >
                    <Volume2 className="h-3 w-3" /> Replay highlight
                  </button>
                )}
              </div>
            ))}

            {liveUserDraft && (
              <div className="ml-6 rounded-lg bg-[#ff1e3c]/40 px-3.5 py-2 text-xs text-white/90">
                {liveUserDraft}
              </div>
            )}
            {liveAiDraft && (
              <div className="mr-6 rounded-lg border border-white/10 bg-[#151821] px-3.5 py-2 text-xs text-zinc-200">
                {liveAiDraft}
              </div>
            )}
          </div>

          <form onSubmit={handleSendFallbackText} className="flex items-center gap-2 border-t border-white/10 pt-3">
            <input
              type="text"
              value={fallbackInput}
              onChange={(e) => setFallbackInput(e.target.value)}
              disabled={isSendingText}
              placeholder={sessionState === 'live' ? 'Send a live text jab…' : 'Type line for voiced reply…'}
              className="h-10 flex-1 rounded-lg border border-white/10 bg-[#141720] px-3 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#ff1e3c]"
            />
            <button
              type="submit"
              disabled={!fallbackInput.trim() || isSendingText}
              className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#ff1e3c] text-white transition-colors hover:bg-[#e11834] disabled:opacity-40"
              aria-label="Send line"
            >
              {isSendingText ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </button>
          </form>
        </div>
      </div>

      {verdict && (
        <BattleVerdictModal
          verdict={verdict}
          playerName={playerName}
          opponentName={character.name}
          mode="voice_battle"
          language={SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label || language}
          saving={savingVerdict}
          onRematch={() => {
            setVerdict(null);
            setTranscript([]);
            setElapsedSec(0);
            setSessionState('idle');
          }}
          onClose={onExit}
          onReport={(reason) => onReportContent(`voice_verdict_${Date.now()}`, reason, verdict.summary)}
        />
      )}
    </div>
  );
}
