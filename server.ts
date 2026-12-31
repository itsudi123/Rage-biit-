import 'dotenv/config';
import express from 'express';
import rateLimit from 'express-rate-limit';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Modality, type LiveServerMessage } from '@google/genai';
import { z } from 'zod';
import { AI_CHARACTERS, SUPPORTED_LANGUAGES } from './src/data/arenaData.ts';
import type { BattleMode, RoastIntensity, SupportedLanguageCode } from './src/types/arena.ts';
import {
  buildCharacterSystemPrompt,
  generateBattleTurn,
  hasGeminiKey,
  judgeBattle,
  liveAi,
  synthesizeCharacterSpeech,
  transcribeAudioClip,
} from './server/aiEngine.ts';
import { RoomManager } from './server/roomManager.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const isProd = process.env.NODE_ENV === 'production';

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '6mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many arena requests. Please wait a few seconds.' },
});

app.use('/api/', apiLimiter);

const roomManager = new RoomManager();

const languageCodes = SUPPORTED_LANGUAGES.map((l) => l.code) as [
  SupportedLanguageCode,
  ...SupportedLanguageCode[],
];

const battleTurnSchema = z.object({
  characterId: z.string().min(1).max(64),
  mode: z.enum(['human_ai', 'roast_royale', 'rage_bait', 'debate_wars', 'voice_battle', 'human_vs_human']),
  language: z.enum(languageCodes),
  autoDetectLanguage: z.boolean().optional(),
  intensity: z.enum(['playful', 'spicy', 'savage']),
  topic: z.string().max(240).optional(),
  assignedStance: z.string().max(180).optional(),
  round: z.number().int().min(1).max(20),
  maxRounds: z.number().int().min(1).max(20),
  history: z
    .array(
      z.object({
        sender: z.enum(['player', 'opponent', 'system']),
        text: z.string().max(1200),
      })
    )
    .max(30),
  playerMessage: z.string().min(1).max(800),
  includeAudio: z.boolean().optional(),
});

const judgeSchema = z.object({
  mode: z.enum(['human_ai', 'roast_royale', 'rage_bait', 'debate_wars', 'voice_battle', 'human_vs_human']),
  language: z.enum(languageCodes),
  intensity: z.enum(['playful', 'spicy', 'savage']),
  topic: z.string().max(240).optional(),
  opponentName: z.string().min(1).max(64),
  opponentId: z.string().max(64).optional(),
  playerName: z.string().min(1).max(64),
  transcript: z
    .array(
      z.object({
        sender: z.enum(['player', 'opponent', 'system']),
        senderName: z.string().max(64),
        text: z.string().max(1200),
      })
    )
    .min(1)
    .max(40),
});

const ttsSchema = z.object({
  text: z.string().min(1).max(700),
  characterId: z.string().min(1).max(64),
  language: z.enum(languageCodes),
});

const transcribeSchema = z.object({
  base64Audio: z.string().min(16).max(6_000_000),
  mimeType: z.string().min(3).max(64),
  languageHint: z.string().max(40).optional(),
});

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    aiConfigured: hasGeminiKey(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/capabilities', (_req, res) => {
  res.json({
    aiBattle: hasGeminiKey(),
    liveVoice: hasGeminiKey(),
    ttsVoice: hasGeminiKey(),
    transcription: hasGeminiKey(),
    multiplayerRooms: true,
    languages: SUPPORTED_LANGUAGES.length,
    characters: AI_CHARACTERS.length,
  });
});

app.get('/api/multiplayer/stats', (_req, res) => {
  res.json(roomManager.getStats());
});

app.post('/api/battle/turn', async (req, res) => {
  const parsed = battleTurnSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid battle turn payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const turnResult = await generateBattleTurn(parsed.data);
    let audio: { data: string; mimeType: string; voice: string } | null = null;
    if (parsed.data.includeAudio) {
      try {
        audio = await synthesizeCharacterSpeech({
          text: turnResult.reply,
          characterId: parsed.data.characterId,
          language: parsed.data.language,
        });
      } catch (audioErr) {
        console.warn('TTS optional synthesis skipped:', audioErr instanceof Error ? audioErr.message : audioErr);
      }
    }
    res.json({ ...turnResult, audio });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate AI comeback.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/battle/judge', async (req, res) => {
  const parsed = judgeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid judging payload.', details: parsed.error.flatten() });
    return;
  }

  try {
    const verdict = await judgeBattle(parsed.data);
    res.json(verdict);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to judge battle.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/voice/tts', async (req, res) => {
  const parsed = ttsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid TTS request.' });
    return;
  }

  try {
    const audio = await synthesizeCharacterSpeech(parsed.data);
    res.json(audio);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Speech synthesis unavailable.';
    res.status(502).json({ error: message });
  }
});

app.post('/api/voice/transcribe', async (req, res) => {
  const parsed = transcribeSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid audio clip payload.' });
    return;
  }

  try {
    const result = await transcribeAudioClip(parsed.data);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Audio transcription unavailable.';
    res.status(502).json({ error: message });
  }
});

// Serve frontend (Vite middleware in dev, dist in prod)
async function startServer() {
  const server = http.createServer(app);

  // Two isolated WebSocket endpoints on the same HTTP server
  const roomWss = new WebSocketServer({ noServer: true });
  const liveWss = new WebSocketServer({ noServer: true });

  roomWss.on('connection', (ws) => {
    roomManager.register(ws);
  });

  liveWss.on('connection', async (clientWs, req) => {
    if (!hasGeminiKey()) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured on the server. Use text mode or configure the key.',
        })
      );
      clientWs.close();
      return;
    }

    const url = new URL(req.url || '/ws/live', `http://${req.headers.host || 'localhost'}`);
    const characterId = url.searchParams.get('characterId') || 'delhi_savage';
    const language = (url.searchParams.get('language') || 'hinglish') as SupportedLanguageCode;
    const intensity = (url.searchParams.get('intensity') || 'spicy') as RoastIntensity;
    const mode = (url.searchParams.get('mode') || 'voice_battle') as BattleMode;
    const character = AI_CHARACTERS.find((c) => c.id === characterId) ?? AI_CHARACTERS[0];

    let closed = false;
    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const systemInstruction = buildCharacterSystemPrompt({
      characterId: character.id,
      mode,
      language,
      autoDetectLanguage: true,
      intensity,
      forVoice: true,
    });

    try {
      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: character.voiceName } },
          },
          systemInstruction,
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            if (closed || clientWs.readyState !== clientWs.OPEN) return;
            const content = message.serverContent;
            if (content?.inputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                })
              );
            }
            if (content?.outputTranscription?.text) {
              clientWs.send(
                JSON.stringify({
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                })
              );
            }
            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                clientWs.send(
                  JSON.stringify({
                    type: 'audio',
                    audio: part.inlineData.data,
                  })
                );
              }
            }
            if (content?.interrupted) {
              clientWs.send(JSON.stringify({ type: 'interrupted' }));
            }
            if (content?.turnComplete) {
              clientWs.send(JSON.stringify({ type: 'turnComplete' }));
            }
          },
          onerror: (err: unknown) => {
            if (!closed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(
                JSON.stringify({
                  type: 'error',
                  message: err instanceof Error ? err.message : 'Live voice stream error.',
                })
              );
            }
          },
          onclose: () => {
            if (!closed && clientWs.readyState === clientWs.OPEN) {
              clientWs.send(JSON.stringify({ type: 'closed' }));
            }
          },
        },
      });

      if (!closed && clientWs.readyState === clientWs.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'ready',
            characterId: character.id,
            characterName: character.name,
            voiceName: character.voiceName,
            language,
          })
        );
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not connect to Gemini Live voice service.';
      if (clientWs.readyState === clientWs.OPEN) {
        clientWs.send(JSON.stringify({ type: 'error', message: msg }));
        clientWs.close();
      }
      return;
    }

    clientWs.on('message', (data) => {
      if (!session || closed) return;
      try {
        const msg = JSON.parse(data.toString());
        if (msg.type === 'audio' && typeof msg.audio === 'string') {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string' && msg.text.trim()) {
          session.sendRealtimeInput({ text: msg.text.trim().slice(0, 500) });
        } else if (msg.type === 'updateContext' && msg.language) {
          const nextLang = String(msg.language) as SupportedLanguageCode;
          const nextIntensity = (msg.intensity || intensity) as RoastIntensity;
          session.sendContextUpdate({
            systemInstruction: buildCharacterSystemPrompt({
              characterId: character.id,
              mode,
              language: nextLang,
              autoDetectLanguage: true,
              intensity: nextIntensity,
              forVoice: true,
            }),
          });
          clientWs.send(JSON.stringify({ type: 'contextUpdated', language: nextLang }));
        }
      } catch {
        // Ignore malformed client frame
      }
    });

    clientWs.on('close', () => {
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close error
      }
    });
  });

  server.on('upgrade', (request, socket, head) => {
    const pathname = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`).pathname;
    if (pathname === '/ws/rooms') {
      roomWss.handleUpgrade(request, socket, head, (ws) => {
        roomWss.emit('connection', ws, request);
      });
    } else if (pathname === '/ws/live') {
      liveWss.handleUpgrade(request, socket, head, (ws) => {
        liveWss.emit('connection', ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, fs.existsSync(path.resolve(__dirname, 'index.html')) ? '.' : '../dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`RAGE ARENA server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
