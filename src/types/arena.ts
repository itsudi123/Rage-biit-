export type BattleMode =
  | 'human_ai'
  | 'roast_royale'
  | 'rage_bait'
  | 'debate_wars'
  | 'voice_battle'
  | 'human_vs_human';

export type RoastIntensity = 'playful' | 'spicy' | 'savage';

export type LeagueTier = 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Apex';

export type NavSection =
  | 'arena'
  | 'voice'
  | 'characters'
  | 'roast'
  | 'debate'
  | 'friends'
  | 'leaderboards'
  | 'profile'
  | 'settings';

export type SupportedLanguageCode =
  | 'hinglish'
  | 'english'
  | 'hindi'
  | 'marathi'
  | 'bengali'
  | 'tamil'
  | 'telugu'
  | 'punjabi'
  | 'gujarati'
  | 'kannada'
  | 'malayalam';

export interface LanguageOption {
  code: SupportedLanguageCode;
  label: string;
  nativeLabel: string;
  regionHint: string;
  speechLang: string;
}

export interface AICharacter {
  id: string;
  name: string;
  tagline: string;
  region: string;
  difficulty: 'Rookie' | 'Pro' | 'Savage' | 'Legend';
  difficultyRank: number;
  unlockXp: number;
  voiceName: 'Puck' | 'Charon' | 'Fenrir' | 'Kore' | 'Zephyr';
  voiceStyle: string;
  preferredLanguages: SupportedLanguageCode[];
  humourStyle: string;
  strategy: string;
  signatureOpener: string;
  imageUrl?: string;
  emblemType?: 'desi_dost' | 'dank_memer' | 'silent_killer';
  accentHex: string;
  systemPersona: string;
}

export interface BattleMessageItem {
  id: string;
  sender: 'player' | 'opponent' | 'system';
  senderName: string;
  text: string;
  language: string;
  detectedLanguage?: string;
  timestamp: string;
  audioData?: string;
}

export interface JudgeBreakdown {
  creativity: number;
  humour: number;
  originality: number;
  timing: number;
  delivery: number;
}

export interface BattleVerdict {
  winner: 'player' | 'opponent' | 'draw';
  playerScore: number;
  opponentScore: number;
  breakdown: JudgeBreakdown;
  opponentBreakdown: JudgeBreakdown;
  bestComeback: string;
  funniestMoment: string;
  summary: string;
  improvements: string[];
  xpEarned: number;
  safetyFlag: boolean;
  safetyNote: string;
}

export interface PublicProfile {
  uid: string;
  displayName: string;
  handle: string;
  photoUrl?: string;
  xp: number;
  level: number;
  rankTitle: string;
  league: LeagueTier;
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  preferredLanguage: SupportedLanguageCode;
  roastIntensity: RoastIntensity;
  unlockedCharacters: string[];
  earnedBadges: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PrivateUserPrefs {
  uid: string;
  email: string;
  soundEnabled: boolean;
  autoSpeak: boolean;
  blockedUserIds: string[];
  dailyChallengeDate?: string;
  dailyBattlesCount?: number;
  updatedAt?: unknown;
}

export interface SavedBattle {
  id: string;
  ownerId: string;
  mode: BattleMode;
  opponentId: string;
  opponentName: string;
  opponentType: 'ai' | 'human';
  language: string;
  intensity: RoastIntensity;
  topic?: string;
  winner: 'player' | 'opponent' | 'draw';
  playerScore: number;
  opponentScore: number;
  xpEarned: number;
  bestComeback: string;
  funniestMoment: string;
  summary: string;
  creativity: number;
  humour: number;
  originality: number;
  timing: number;
  delivery: number;
  status: 'completed';
  createdAt?: unknown;
}

export interface FriendshipRecord {
  id: string;
  requesterId: string;
  recipientId: string;
  requesterName: string;
  recipientName: string;
  status: 'pending' | 'accepted' | 'blocked';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TournamentInfo {
  id: string;
  title: string;
  mode: BattleMode;
  language: string;
  windowLabel: string;
  prizeBadge: string;
  entryRequirement: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  rule: string;
}

export interface DebateTopic {
  id: string;
  prompt: string;
  sideA: string;
  sideB: string;
  category: string;
}

export interface MultiplayerRoomState {
  roomCode: string;
  mode: BattleMode;
  language: SupportedLanguageCode;
  intensity: RoastIntensity;
  topic?: string;
  status: 'waiting' | 'active' | 'judging' | 'completed';
  hostId: string;
  players: Array<{
    id: string;
    name: string;
    isReady: boolean;
    votes: number;
  }>;
  spectatorCount: number;
  turnIndex: number;
  round: number;
  maxRounds: number;
  messages: Array<{
    id: string;
    senderId: string;
    senderName: string;
    text: string;
    language: string;
    timestamp: string;
  }>;
  verdict?: BattleVerdict | null;
}
