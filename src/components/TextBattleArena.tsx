import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Flag,
  Gavel,
  Loader2,
  Mic,
  Send,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { DEBATE_TOPICS, GAME_MODES, SUPPORTED_LANGUAGES } from '../data/arenaData.ts';
import type {
  AICharacter,
  BattleMessageItem,
  BattleMode,
  BattleVerdict,
  RoastIntensity,
  SupportedLanguageCode,
} from '../types/arena.ts';
import { playArenaTone } from '../lib/soundFx.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';
import { BattleVerdictModal } from './BattleVerdictModal.tsx';

interface TextBattleArenaProps {
  mode: BattleMode;
  character: AICharacter;
  playerName: string;
  defaultLanguage: SupportedLanguageCode;
  defaultIntensity: RoastIntensity;
  autoSpeak: boolean;
  soundEnabled: boolean;
  onExit: () => void;
  onBattleComplete: (payload: {
    verdict: BattleVerdict;
    messages: BattleMessageItem[];
    language: SupportedLanguageCode;
    intensity: RoastIntensity;
    topic?: string;
  }) => Promise<void>;
  onReportContent: (targetId: string, reason: string, details: string) => void;
}

export function TextBattleArena({
  mode,
  character,
  playerName,
  defaultLanguage,
  defaultIntensity,
  autoSpeak,
  soundEnabled,
  onExit,
  onBattleComplete,
  onReportContent,
}: TextBattleArenaProps) {
  const modeMeta = GAME_MODES.find((m) => m.id === mode) ?? GAME_MODES[0];
  const [debateTopic] = useState(() =>
    mode === 'debate_wars'
      ? DEBATE_TOPICS[Math.floor(Math.random() * DEBATE_TOPICS.length)]
      : null
  );

  const [language, setLanguage] = useState<SupportedLanguageCode>(defaultLanguage);
  const [autoDetect, setAutoDetect] = useState(true);
  const [intensity, setIntensity] = useState<RoastIntensity>(defaultIntensity);
  const [speakEnabled, setSpeakEnabled] = useState(autoSpeak);
  const [messages, setMessages] = useState<BattleMessageItem[]>([
    {
      id: `open_${Date.now()}`,
      sender: 'opponent',
      senderName: character.name,
      text: debateTopic
        ? `Topic locked: "${debateTopic.prompt}" — You take "${debateTopic.sideA}". I take "${debateTopic.sideB}". Drop your opening shot.`
        : character.signatureOpener,
      language: defaultLanguage,
      timestamp: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [round, setRound] = useState(1);
  const [turnSecondsLeft, setTurnSecondsLeft] = useState(modeMeta.turnSeconds);
  const [isSending, setIsSending] = useState(false);
  const [isJudging, setIsJudging] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [playingMsgId, setPlayingMsgId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [verdict, setVerdict] = useState<BattleVerdict | null>(null);
  const [savingVerdict, setSavingVerdict] = useState(false);
  const [detectedLangLabel, setDetectedLangLabel] = useState<string>('');

  const bottomRef = useRef<HTMLDivElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const activeAudioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isSending]);

  useEffect(() => {
    if (verdict || isJudging || isSending) return;
    const timer = window.setInterval(() => {
      setTurnSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [verdict, isJudging, isSending]);

  useEffect(() => {
    return () => {
      activeAudioRef.current?.pause();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  const playBase64Wav = (base64Data: string, mimeType = 'audio/wav', msgId?: string) => {
    try {
      activeAudioRef.current?.pause();
      const audio = new Audio(`data:${mimeType};base64,${base64Data}`);
      activeAudioRef.current = audio;
      if (msgId) setPlayingMsgId(msgId);
      audio.onended = () => setPlayingMsgId(null);
      audio.onerror = () => setPlayingMsgId(null);
      audio.play().catch(() => setPlayingMsgId(null));
    } catch {
      setPlayingMsgId(null);
    }
  };

  const handleSpeakMessage = async (msg: BattleMessageItem) => {
    if (msg.audioData) {
      playBase64Wav(msg.audioData, 'audio/wav', msg.id);
      return;
    }
    setPlayingMsgId(msg.id);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/voice/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: msg.text, characterId: character.id, language }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'Voice playback failed.');
      playBase64Wav(data.data, data.mimeType || 'audio/wav', msg.id);
    } catch (err) {
      setPlayingMsgId(null);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to generate character voice.');
    }
  };

  const handleJudgeBattle = async (finalMessages: BattleMessageItem[]) => {
    setIsJudging(true);
    setErrorMsg(null);
    try {
      const resp = await fetch('/api/battle/judge', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode,
          language,
          intensity,
          topic: debateTopic?.prompt,
          opponentName: character.name,
          opponentId: character.id,
          playerName,
          transcript: finalMessages.map((m) => ({
            sender: m.sender,
            senderName: m.senderName,
            text: m.text,
          })),
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI judge could not score the battle.');

      setVerdict(data);
      playArenaTone(data.winner === 'player' ? 'win' : 'lose', soundEnabled);
      setSavingVerdict(true);
      await onBattleComplete({
        verdict: data,
        messages: finalMessages,
        language,
        intensity,
        topic: debateTopic?.prompt,
      });
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Judging failed.');
    } finally {
      setSavingVerdict(false);
      setIsJudging(false);
    }
  };

  const handleSend = async (textOverride?: string) => {
    const trimmed = (textOverride ?? input).trim();
    if (!trimmed || isSending || isJudging || verdict) return;
    setErrorMsg(null);
    setInput('');
    playArenaTone('send', soundEnabled);

    const playerMsg: BattleMessageItem = {
      id: `p_${Date.now()}`,
      sender: 'player',
      senderName: playerName,
      text: trimmed,
      language,
      timestamp: new Date().toISOString(),
    };
    const nextHistory = [...messages, playerMsg];
    setMessages(nextHistory);
    setIsSending(true);
    setTurnSecondsLeft(modeMeta.turnSeconds);

    try {
      const resp = await fetch('/api/battle/turn', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          characterId: character.id,
          mode,
          language,
          autoDetectLanguage: autoDetect,
          intensity,
          topic: debateTopic?.prompt,
          assignedStance: debateTopic?.sideB,
          round,
          maxRounds: modeMeta.rounds,
          history: nextHistory.map((m) => ({ sender: m.sender, text: m.text })),
          playerMessage: trimmed,
          includeAudio: speakEnabled,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) throw new Error(data.error || 'AI opponent failed to respond.');

      const aiMsg: BattleMessageItem = {
        id: `ai_${Date.now()}`,
        sender: 'opponent',
        senderName: character.name,
        text: data.reply,
        language: data.detectedLanguage || language,
        detectedLanguage: data.detectedLanguage,
        timestamp: new Date().toISOString(),
        audioData: data.audio?.data,
      };
      if (data.detectedLanguage) setDetectedLangLabel(data.detectedLanguage);

      const updatedMessages = [...nextHistory, aiMsg];
      setMessages(updatedMessages);
      playArenaTone('hit', soundEnabled);

      if (speakEnabled && data.audio?.data) {
        playBase64Wav(data.audio.data, data.audio.mimeType || 'audio/wav', aiMsg.id);
      }

      if (round >= modeMeta.rounds) {
        await handleJudgeBattle(updatedMessages);
      } else {
        setRound((r) => r + 1);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not reach arena server.');
    } finally {
      setIsSending(false);
    }
  };

  const toggleMicRecord = async () => {
    setErrorMsg(null);
    if (isRecording) {
      mediaRecorderRef.current?.stop();
      setIsRecording(false);
      return;
    }

    if (!navigator.mediaDevices?.getUserMedia) {
      setErrorMsg('Microphone recording is unavailable in this browser. Type your comeback below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 300) return;

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              const result = String(reader.result || '');
              resolve(result.split(',')[1] || '');
            };
            reader.onerror = reject;
            reader.readAsDataURL(blob);
          });

          const resp = await fetch('/api/voice/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              base64Audio: base64,
              mimeType,
              languageHint: SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label,
            }),
          });
          const data = await resp.json();
          if (!resp.ok) throw new Error(data.error || 'Transcription failed.');
          if (data.transcript) {
            setInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
          } else {
            setErrorMsg('No speech detected. Try speaking closer to your mic or type your line.');
          }
        } catch (err) {
          setErrorMsg(err instanceof Error ? err.message : 'Transcription error.');
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      playArenaTone('mic', soundEnabled);
    } catch {
      setErrorMsg('Microphone permission denied. Allow mic access or continue typing.');
    }
  };

  const handleRematch = () => {
    activeAudioRef.current?.pause();
    setVerdict(null);
    setRound(1);
    setTurnSecondsLeft(modeMeta.turnSeconds);
    setErrorMsg(null);
    setMessages([
      {
        id: `open_${Date.now()}`,
        sender: 'opponent',
        senderName: character.name,
        text: character.signatureOpener,
        language,
        timestamp: new Date().toISOString(),
      },
    ]);
  };

  const playerLinesCount = messages.filter((m) => m.sender === 'player').length;

  return (
    <div className="mx-auto flex h-[calc(100vh-5rem)] max-w-5xl flex-col px-4 py-4 md:px-6">
      {/* Arena Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <button
            onClick={onExit}
            aria-label="Back to arena"
            className="rounded-lg border border-white/10 p-2 text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <CharacterAvatar character={character} size="sm" />
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-bold tracking-tight text-white">
                {character.name}
              </h1>
              <span className="text-xs text-zinc-500">· AI Opponent</span>
            </div>
            <p className="text-xs text-zinc-400">
              {modeMeta.title} · Round {round}/{modeMeta.rounds}
              {detectedLangLabel ? ` · Detected: ${detectedLangLabel}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="font-mono-tabular rounded-lg bg-[#14161d] px-3 py-1.5 text-sm font-semibold text-zinc-100">
            0:{String(turnSecondsLeft).padStart(2, '0')}
          </div>

          <button
            onClick={() => setSpeakEnabled((s) => !s)}
            className={`flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              speakEnabled
                ? 'border-[#ff1e3c]/50 bg-[#ff1e3c]/15 text-white'
                : 'border-white/10 bg-[#14161d] text-zinc-400 hover:text-white'
            }`}
          >
            {speakEnabled ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
            Voice
          </button>

          <button
            onClick={() => handleJudgeBattle(messages)}
            disabled={isJudging || playerLinesCount < 1}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#14161d] px-3.5 py-1.5 text-xs font-semibold text-zinc-100 transition-colors hover:border-[#ff1e3c] hover:text-white disabled:opacity-40 whitespace-nowrap shrink-0"
          >
            {isJudging ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Gavel className="h-3.5 w-3.5" />}
            Judge Now
          </button>
        </div>
      </div>

      {/* Controls Strip: Mid-Battle Language Switch + Roast Intensity */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 py-3">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="battle-lang" className="text-xs text-zinc-400">
            Language
          </label>
          <select
            id="battle-lang"
            value={language}
            onChange={(e) => setLanguage(e.target.value as SupportedLanguageCode)}
            className="rounded-lg border border-white/10 bg-[#12141b] px-2.5 py-1.5 text-xs text-white outline-none focus:border-[#ff1e3c]"
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label} ({l.nativeLabel})
              </option>
            ))}
          </select>
          <button
            onClick={() => setAutoDetect((a) => !a)}
            className={`rounded-lg px-2.5 py-1.5 text-xs transition-colors whitespace-nowrap shrink-0 ${
              autoDetect ? 'bg-white/10 text-white' : 'text-zinc-500 hover:text-zinc-300'
            }`}
          >
            Auto-detect: {autoDetect ? 'On' : 'Off'}
          </button>
        </div>

        <div className="flex items-center gap-1 rounded-lg bg-[#12141b] p-1">
          {(['playful', 'spicy', 'savage'] as RoastIntensity[]).map((lvl) => (
            <button
              key={lvl}
              onClick={() => setIntensity(lvl)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 ${
                intensity === lvl
                  ? 'bg-[#ff1e3c] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>
      </div>

      {/* Debate Topic Callout */}
      {debateTopic && (
        <div className="mt-3 rounded-lg border border-white/10 bg-[#12141b] px-4 py-2.5 text-xs text-zinc-300">
          <span className="font-semibold text-white">Debate Motion:</span> {debateTopic.prompt}{' '}
          <span className="text-zinc-500">·</span>{' '}
          <span className="text-zinc-200">Your Side: {debateTopic.sideA}</span>
        </div>
      )}

      {/* Transcript Stream */}
      <div className="flex-1 space-y-4 overflow-y-auto py-5 pr-1">
        {messages.map((msg) => {
          const isPlayer = msg.sender === 'player';
          return (
            <motion.div
              key={msg.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18 }}
              className={`flex ${isPlayer ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[82%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                  isPlayer
                    ? 'bg-[#ff1e3c] text-white'
                    : 'border border-white/10 bg-[#12141b] text-zinc-100'
                }`}
              >
                <div className="mb-1 flex items-center justify-between gap-4 text-[11px] opacity-75">
                  <span className="font-medium">
                    {msg.senderName}
                    {!isPlayer && ' · AI'}
                  </span>
                  {!isPlayer && (
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleSpeakMessage(msg)}
                        aria-label="Play voice line"
                        className="hover:opacity-100"
                      >
                        {playingMsgId === msg.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Volume2 className="h-3.5 w-3.5" />
                        )}
                      </button>
                      <button
                        onClick={() => onReportContent(msg.id, 'Inappropriate AI line', msg.text)}
                        aria-label="Report line"
                        className="hover:opacity-100"
                      >
                        <Flag className="h-3 w-3" />
                      </button>
                    </div>
                  )}
                </div>
                <p>{msg.text}</p>
              </div>
            </motion.div>
          );
        })}

        {isSending && (
          <div className="flex justify-start">
            <div className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#12141b] px-4 py-3 text-xs text-zinc-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin text-[#ff1e3c]" />
              {character.name} is cooking a comeback…
            </div>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Error Bar */}
      {errorMsg && (
        <div className="mb-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
          {errorMsg}
        </div>
      )}

      {/* Composer */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 border-t border-white/10 pt-3"
      >
        <button
          type="button"
          onClick={toggleMicRecord}
          disabled={isTranscribing || isSending || isJudging}
          aria-label={isRecording ? 'Stop recording' : 'Record voice line'}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border transition-colors ${
            isRecording
              ? 'border-[#ff1e3c] bg-[#ff1e3c] text-white'
              : 'border-white/15 bg-[#12141b] text-zinc-200 hover:border-[#ff1e3c] hover:text-white'
          }`}
        >
          {isTranscribing ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : isRecording ? (
            <Square className="h-4 w-4 fill-current" />
          ) : (
            <Mic className="h-4 w-4" />
          )}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={isSending || isJudging}
          placeholder={`Drop your line in ${SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label} or mix languages…`}
          className="h-11 flex-1 rounded-lg border border-white/10 bg-[#12141b] px-4 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#ff1e3c]"
        />

        <button
          type="submit"
          disabled={!input.trim() || isSending || isJudging}
          className="flex h-11 items-center gap-2 rounded-lg bg-[#ff1e3c] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#e11834] disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Fire</span>
        </button>
      </form>

      {verdict && (
        <BattleVerdictModal
          verdict={verdict}
          playerName={playerName}
          opponentName={character.name}
          mode={mode}
          language={SUPPORTED_LANGUAGES.find((l) => l.code === language)?.label || language}
          saving={savingVerdict}
          onRematch={handleRematch}
          onClose={onExit}
          onReport={(reason) => onReportContent(`verdict_${Date.now()}`, reason, verdict.summary)}
        />
      )}
    </div>
  );
}
