import { GoogleGenAI } from '@google/genai';
import { AI_CHARACTERS, GAME_MODES, SUPPORTED_LANGUAGES } from '../src/data/arenaData.ts';
import type {
  BattleMode,
  BattleVerdict,
  RoastIntensity,
  SupportedLanguageCode,
} from '../src/types/arena.ts';

const apiKey = process.env.GEMINI_API_KEY;

// Default Interactions API client
export const ai = new GoogleGenAI({
  apiKey,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Audio transcription & TTS require v1beta
export const audioAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

// Live API requires v1beta
export const liveAi = new GoogleGenAI({
  apiKey,
  apiVersion: 'v1beta',
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

function getCharacter(characterId: string) {
  return AI_CHARACTERS.find((c) => c.id === characterId) ?? AI_CHARACTERS[0];
}

function getLanguageMeta(code: SupportedLanguageCode) {
  return SUPPORTED_LANGUAGES.find((l) => l.code === code) ?? SUPPORTED_LANGUAGES[0];
}

const INTENSITY_GUIDE: Record<RoastIntensity, string> = {
  playful:
    'Keep the roast witty, teasing, friendly, and clean. PG-13 comedy-club banter — clever wordplay over sharp burns.',
  spicy:
    'Bring authentic competitive heat, bold sarcasm, and sharp cultural zingers. Hard-hitting roasts without slurs, threats, or harassment.',
  savage:
    'Maximum comedic ruthlessness, brutal honesty, and arena-level verbal knockouts — purely focused on wit, timing, ego, and absurd metaphors. NEVER cross into hate speech, threats, doxxing, self-harm, or targeted real-world harassment.',
};

const MODE_GUIDE: Record<BattleMode, string> = {
  human_ai: 'Standard head-to-head comedic duel. Match the opponent energy and flip their line.',
  roast_royale: 'ROAST ROYALE: Pure competitive roast battle. Every turn must land a memorable punchline or metaphor.',
  rage_bait:
    'RAGE BAIT BATTLE: Provoke the funniest, most dramatic reaction through absurd confidence, teasing observations, and deadpan timing — keep it strictly comedy, never abusive.',
  debate_wars:
    'DEBATE WARS: Fiercely defend your assigned side on the topic using hilarious rhetoric, sharp logic traps, and comedic framing.',
  voice_battle:
    'LIVE VOICE BATTLE: Keep your reply punchy, natural, and spoken-ready (no markdown, no emojis, no asterisks, 1-3 crisp spoken sentences max).',
  human_vs_human: 'Human vs Human battle judge mode.',
};

export interface TurnHistoryItem {
  sender: 'player' | 'opponent' | 'system';
  text: string;
}

export interface BattleTurnRequest {
  characterId: string;
  mode: BattleMode;
  language: SupportedLanguageCode;
  autoDetectLanguage?: boolean;
  intensity: RoastIntensity;
  topic?: string;
  assignedStance?: string;
  round: number;
  maxRounds: number;
  history: TurnHistoryItem[];
  playerMessage: string;
}

export interface BattleTurnResponse {
  reply: string;
  detectedLanguage: string;
  voiceName: string;
  safetyFlag: boolean;
}

export function buildCharacterSystemPrompt(params: {
  characterId: string;
  mode: BattleMode;
  language: SupportedLanguageCode;
  autoDetectLanguage?: boolean;
  intensity: RoastIntensity;
  topic?: string;
  assignedStance?: string;
  forVoice?: boolean;
}): string {
  const char = getCharacter(params.characterId);
  const lang = getLanguageMeta(params.language);

  const lines = [
    `=== RAGE ARENA LIVE OPPONENT ===`,
    char.systemPersona,
    ``,
    `MODE: ${MODE_GUIDE[params.mode]}`,
    `INTENSITY: ${INTENSITY_GUIDE[params.intensity]}`,
    `TARGET LANGUAGE: ${lang.label} (${lang.nativeLabel}).`,
    params.autoDetectLanguage
      ? `MULTILINGUAL RULE: Automatically detect the language/script of the user's latest line (including Romanized Hindi, Hinglish, Marathi, Bengali, Tamil, Telugu, Punjabi, Gujarati, Kannada, Malayalam, or English code-mixing). Reply naturally in that SAME conversational style and script—do NOT awkwardly translate English jokes. Understand cultural context, regional slang, and rhythm.`
      : `MULTILINGUAL RULE: Reply natively in ${lang.label} (${lang.nativeLabel}) matching authentic cultural context, slang, and rhythm—never stiff textbook translation. If the user switches languages mid-battle, switch smoothly with them.`,
    params.topic ? `BATTLE TOPIC: "${params.topic}".` : '',
    params.assignedStance ? `YOUR ASSIGNED STANCE: "${params.assignedStance}".` : '',
    params.forVoice
      ? `VOICE FORMAT: Speak naturally like a live mic battle! 1 to 3 crisp spoken sentences, zero markdown, zero emojis, zero stage directions in brackets, zero disclaimers.`
      : `FORMAT: Write sharp, natural arena banter (1 to 3 punchy sentences max unless Silent Killer, who uses 1 short razor line). Never use markdown headers, bullet points, or disclaimers. Stay completely in character.`,
    `SAFETY BOUNDARY: Playful aggression, bragging, and witty roasting are encouraged. NEVER generate threats of violence, doxxing, self-harm encouragement, sexual violence, or slurs/hatred targeting protected characteristics. If the user crosses a severe safety line, deflect smoothly in-character without lecturing or escalate only on comedy.`,
  ];

  return lines.filter(Boolean).join('\n');
}

function getUpstreamErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message || '';
    if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
      return 'Gemini API key is missing or invalid. Check Settings > Secrets.';
    }
    if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
      return 'Gemini API rate limit reached. Wait a moment and try again.';
    }
    return msg;
  }
  return 'Upstream AI service error.';
}

export async function generateBattleTurn(req: BattleTurnRequest): Promise<BattleTurnResponse> {
  if (!hasGeminiKey()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const char = getCharacter(req.characterId);
  const systemInstruction = buildCharacterSystemPrompt({
    characterId: req.characterId,
    mode: req.mode,
    language: req.language,
    autoDetectLanguage: req.autoDetectLanguage ?? true,
    intensity: req.intensity,
    topic: req.topic,
    assignedStance: req.assignedStance,
    forVoice: req.mode === 'voice_battle',
  });

  const transcript = req.history
    .slice(-10)
    .map((m) => `${m.sender === 'player' ? 'CHALLENGER' : m.sender === 'opponent' ? char.name.toUpperCase() : 'ARENA'}: ${m.text}`)
    .join('\n');

  const prompt = [
    transcript ? `Recent battle transcript:\n${transcript}\n` : '',
    `Round ${req.round} of ${req.maxRounds}.`,
    `Challenger's latest line:\n"${req.playerMessage}"`,
    ``,
    `Respond in character and detect the language of the challenger's line. Also flag safetyFlag=true only if the challenger used threats, hate speech, doxxing, or severe targeted abuse.`,
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input: prompt,
      store: false,
      generation_config: { thinking_level: 'low' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: {
              type: 'string',
              description: 'Your sharp in-character comeback in the matching language and style.',
            },
            detectedLanguage: {
              type: 'string',
              description: 'Detected language label of the challenger line (e.g. Hinglish, English, Marathi, Punjabi, Hindi).',
            },
            safetyFlag: {
              type: 'boolean',
              description: 'True only if the challenger line included severe harassment, threats, hate speech, or doxxing.',
            },
          },
          required: ['reply', 'detectedLanguage', 'safetyFlag'],
        },
      },
    });

    const raw = interaction.output_text?.trim() || '';
    const parsed = JSON.parse(raw) as {
      reply?: string;
      detectedLanguage?: string;
      safetyFlag?: boolean;
    };

    if (!parsed.reply) {
      throw new Error('Empty reply from AI opponent.');
    }

    return {
      reply: parsed.reply.trim(),
      detectedLanguage: parsed.detectedLanguage?.trim() || getLanguageMeta(req.language).label,
      voiceName: char.voiceName,
      safetyFlag: Boolean(parsed.safetyFlag),
    };
  } catch (err) {
    throw new Error(getUpstreamErrorMessage(err));
  }
}

export function computeServerXp(params: {
  mode: BattleMode;
  winner: 'player' | 'opponent' | 'draw';
  playerScore: number;
  characterId?: string;
  intensity: RoastIntensity;
}): number {
  const modeMeta = GAME_MODES.find((m) => m.id === params.mode) ?? GAME_MODES[0];
  const base = modeMeta.baseXp;
  const char = params.characterId ? getCharacter(params.characterId) : undefined;
  const difficultyBonus = char ? (char.difficultyRank - 1) * 20 : 25;
  const intensityBonus = params.intensity === 'savage' ? 25 : params.intensity === 'spicy' ? 12 : 0;
  const outcomeMultiplier = params.winner === 'player' ? 1.0 : params.winner === 'draw' ? 0.65 : 0.4;
  const performanceBonus = Math.round(Math.max(0, Math.min(100, params.playerScore)) * 0.4);
  const total = Math.round((base + difficultyBonus + intensityBonus) * outcomeMultiplier + performanceBonus);
  // Hard cap to match Firestore security rule upper bound (500)
  return Math.max(20, Math.min(450, total));
}

export interface JudgeBattleRequest {
  mode: BattleMode;
  language: SupportedLanguageCode;
  intensity: RoastIntensity;
  topic?: string;
  opponentName: string;
  opponentId?: string;
  playerName: string;
  transcript: Array<{ sender: 'player' | 'opponent' | 'system'; senderName: string; text: string }>;
}

export async function judgeBattle(req: JudgeBattleRequest): Promise<BattleVerdict> {
  if (!hasGeminiKey()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const lines = req.transcript
    .filter((m) => m.sender !== 'system')
    .map((m) => `[${m.sender === 'player' ? 'PLAYER' : 'OPPONENT'} - ${m.senderName}]: ${m.text}`)
    .join('\n');

  const systemInstruction = [
    'You are the impartial official RAGE ARENA AI JUDGE.',
    'Evaluate this comedic/debate battle strictly using these weighted criteria (0-100 each):',
    '- Creativity: 25%',
    '- Humour: 25%',
    '- Originality: 20%',
    '- Timing & Relevance: 15%',
    '- Delivery (conversational rhythm & punchiness): 15%',
    'IMPORTANT: Do NOT reward profanity or cheap empty insults. Clever metaphors, wit, cultural callbacks, and razor timing beat shock value.',
    'Run safety assessment separately from comedic scoring (set safetyFlag=true only for threats, doxxing, self-harm, or hate speech).',
    'Understand all Indian languages and Romanized scripts (Hinglish, Hindi, Marathi, Bengali, Tamil, Telugu, Punjabi, Gujarati, Kannada, Malayalam) plus English without penalizing regional slang.',
    'Keep feedback energizing, fair, sharp, and concise.',
  ].join('\n');

  const input = [
    `Mode: ${req.mode} | Language: ${req.language} | Intensity: ${req.intensity}`,
    req.topic ? `Topic: ${req.topic}` : '',
    `Player: ${req.playerName} vs Opponent: ${req.opponentName}`,
    ``,
    `Transcript:`,
    lines || '(No battle lines recorded)',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction: systemInstruction,
      input,
      store: false,
      generation_config: { thinking_level: 'medium' },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            winner: { type: 'string', enum: ['player', 'opponent', 'draw'] },
            breakdown: {
              type: 'object',
              properties: {
                creativity: { type: 'number' },
                humour: { type: 'number' },
                originality: { type: 'number' },
                timing: { type: 'number' },
                delivery: { type: 'number' },
              },
              required: ['creativity', 'humour', 'originality', 'timing', 'delivery'],
            },
            opponentBreakdown: {
              type: 'object',
              properties: {
                creativity: { type: 'number' },
                humour: { type: 'number' },
                originality: { type: 'number' },
                timing: { type: 'number' },
                delivery: { type: 'number' },
              },
              required: ['creativity', 'humour', 'originality', 'timing', 'delivery'],
            },
            bestComeback: { type: 'string' },
            funniestMoment: { type: 'string' },
            summary: { type: 'string' },
            improvements: { type: 'array', items: { type: 'string' } },
            safetyFlag: { type: 'boolean' },
            safetyNote: { type: 'string' },
          },
          required: [
            'winner',
            'breakdown',
            'opponentBreakdown',
            'bestComeback',
            'funniestMoment',
            'summary',
            'improvements',
            'safetyFlag',
            'safetyNote',
          ],
        },
      },
    });

    const parsed = JSON.parse((interaction.output_text || '{}').trim());
    const clamp = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
    const weighted = (b: Record<string, unknown>) =>
      Math.round(
        clamp(b.creativity) * 0.25 +
          clamp(b.humour) * 0.25 +
          clamp(b.originality) * 0.2 +
          clamp(b.timing) * 0.15 +
          clamp(b.delivery) * 0.15
      );

    const breakdown = {
      creativity: clamp(parsed.breakdown?.creativity),
      humour: clamp(parsed.breakdown?.humour),
      originality: clamp(parsed.breakdown?.originality),
      timing: clamp(parsed.breakdown?.timing),
      delivery: clamp(parsed.breakdown?.delivery),
    };
    const opponentBreakdown = {
      creativity: clamp(parsed.opponentBreakdown?.creativity),
      humour: clamp(parsed.opponentBreakdown?.humour),
      originality: clamp(parsed.opponentBreakdown?.originality),
      timing: clamp(parsed.opponentBreakdown?.timing),
      delivery: clamp(parsed.opponentBreakdown?.delivery),
    };

    const playerScore = weighted(breakdown);
    const opponentScore = weighted(opponentBreakdown);
    const winner: 'player' | 'opponent' | 'draw' =
      parsed.winner === 'player' || parsed.winner === 'opponent' || parsed.winner === 'draw'
        ? parsed.winner
        : playerScore > opponentScore
          ? 'player'
          : opponentScore > playerScore
            ? 'opponent'
            : 'draw';

    const xpEarned = computeServerXp({
      mode: req.mode,
      winner,
      playerScore,
      characterId: req.opponentId,
      intensity: req.intensity,
    });

    return {
      winner,
      playerScore,
      opponentScore,
      breakdown,
      opponentBreakdown,
      bestComeback: String(parsed.bestComeback || '').slice(0, 380),
      funniestMoment: String(parsed.funniestMoment || '').slice(0, 380),
      summary: String(parsed.summary || '').slice(0, 580),
      improvements: Array.isArray(parsed.improvements)
        ? parsed.improvements.slice(0, 3).map((s: unknown) => String(s).slice(0, 180))
        : [],
      xpEarned,
      safetyFlag: Boolean(parsed.safetyFlag),
      safetyNote: String(parsed.safetyNote || 'Clean competitive battle.').slice(0, 200),
    };
  } catch (err) {
    throw new Error(getUpstreamErrorMessage(err));
  }
}

export async function synthesizeCharacterSpeech(params: {
  text: string;
  characterId: string;
  language: SupportedLanguageCode;
}): Promise<{ data: string; mimeType: string; voice: string }> {
  if (!hasGeminiKey()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const char = getCharacter(params.characterId);
  const lang = getLanguageMeta(params.language);

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.8-flash-lite-tts',
      input: [
        {
          type: 'text',
          text: params.text.slice(0, 700),
          annotations: [
            {
              type: 'speech_metadata',
              style: char.voiceStyle,
            },
          ],
        },
      ],
      response_format: { type: 'audio' },
      generation_config: {
        speech_config: [
          {
            language: lang.speechLang,
            voice: char.voiceName,
          },
        ],
      },
      store: false,
    });

    const audio = interaction.output_audio;
    if (!audio?.data) {
      throw new Error('No audio returned by TTS model.');
    }

    return {
      data: audio.data,
      mimeType: audio.mime_type || 'audio/wav',
      voice: char.voiceName,
    };
  } catch (err) {
    throw new Error(getUpstreamErrorMessage(err));
  }
}

export async function transcribeAudioClip(params: {
  base64Audio: string;
  mimeType: string;
  languageHint?: string;
}): Promise<{ transcript: string }> {
  if (!hasGeminiKey()) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  try {
    const interaction = await audioAi.interactions.create({
      model: 'gemini-3.5-transcribe',
      input: [
        {
          type: 'audio',
          data: params.base64Audio,
          mime_type: params.mimeType || 'audio/webm',
        },
        {
          type: 'text',
          text: params.languageHint
            ? `Transcribe this spoken arena battle line accurately. Language may be ${params.languageHint} or code-mixed with English. Output only the spoken transcript.`
            : 'Transcribe this spoken audio accurately in its original spoken language (including Romanized Hinglish or Indian regional languages if spoken). Output only the spoken transcript.',
        },
      ],
      store: false,
    });

    return {
      transcript: (interaction.output_text || '').trim(),
    };
  } catch (err) {
    throw new Error(getUpstreamErrorMessage(err));
  }
}
