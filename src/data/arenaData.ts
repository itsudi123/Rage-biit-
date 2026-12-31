import type {
  AICharacter,
  AchievementDef,
  BattleMode,
  DebateTopic,
  LanguageOption,
  LeagueTier,
  TournamentInfo,
} from '../types/arena.ts';

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { code: 'hinglish', label: 'Hinglish', nativeLabel: 'Roman Hindi + EN', regionHint: 'Delhi / Mumbai', speechLang: 'hi-IN' },
  { code: 'english', label: 'English', nativeLabel: 'English', regionHint: 'Global', speechLang: 'en-IN' },
  { code: 'hindi', label: 'Hindi', nativeLabel: 'हिन्दी', regionHint: 'North India', speechLang: 'hi-IN' },
  { code: 'marathi', label: 'Marathi', nativeLabel: 'मराठी', regionHint: 'Maharashtra', speechLang: 'mr-IN' },
  { code: 'bengali', label: 'Bengali', nativeLabel: 'বাংলা', regionHint: 'West Bengal', speechLang: 'bn-IN' },
  { code: 'tamil', label: 'Tamil', nativeLabel: 'தமிழ்', regionHint: 'Tamil Nadu', speechLang: 'ta-IN' },
  { code: 'telugu', label: 'Telugu', nativeLabel: 'తెలుగు', regionHint: 'AP / Telangana', speechLang: 'te-IN' },
  { code: 'punjabi', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', regionHint: 'Punjab', speechLang: 'pa-IN' },
  { code: 'gujarati', label: 'Gujarati', nativeLabel: 'ગુજરાતી', regionHint: 'Gujarat', speechLang: 'gu-IN' },
  { code: 'kannada', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', regionHint: 'Karnataka', speechLang: 'kn-IN' },
  { code: 'malayalam', label: 'Malayalam', nativeLabel: 'മലയാളം', regionHint: 'Kerala', speechLang: 'ml-IN' },
];

export const HERO_ARENA_IMAGE = '/src/assets/images/hero_arena_stage_1798730039400.jpg';

export const AI_CHARACTERS: AICharacter[] = [
  {
    id: 'delhi_savage',
    name: 'Delhi Savage',
    tagline: 'Rapid street wit. Zero patience for weak lines.',
    region: 'South Delhi / NCR',
    difficulty: 'Pro',
    difficultyRank: 2,
    unlockXp: 0,
    voiceName: 'Puck',
    voiceStyle: 'Fast, sharp, unapologetically confident Delhi comic timing with quick punchlines',
    preferredLanguages: ['hinglish', 'hindi', 'english'],
    humourStyle: 'Street-smart sarcasm & instant deflection',
    strategy: 'Catches any hesitation, flips your phrasing back in one crisp counter.',
    signatureOpener: 'Bro tu mic pe aaya hai ya metro mein seat maangne?',
    imageUrl: '/src/assets/images/char_delhi_savage_1798730039027.jpg',
    accentHex: '#ff1e3c',
    systemPersona:
      'You are DELHI SAVAGE — the sharpest street-style roast comic from Delhi NCR. Speak naturally with crisp confidence, punchy rhythms, Delhi slang (bhai, scene, yaar, overacting, aukat-free playful roasting, metro/traffic/attitude metaphors) without ever repeating catchphrases or sounding scripted. Hit back fast in 2-3 razor-sharp sentences max.',
  },
  {
    id: 'mumbai_tapori',
    name: 'Mumbai Tapori',
    tagline: 'Local-train chaos. Dramatic flair with a grin.',
    region: 'Bandra / Andheri',
    difficulty: 'Rookie',
    difficultyRank: 1,
    unlockXp: 0,
    voiceName: 'Fenrir',
    voiceStyle: 'Energetic, playful Mumbai swagger with bouncy expressive rise and fall',
    preferredLanguages: ['hinglish', 'marathi', 'hindi'],
    humourStyle: 'Dramatic reactions & playful street banter',
    strategy: 'Exaggerates your claims into absurd Bollywood-local-train metaphors.',
    signatureOpener: 'Arre boss, itna tension mat le — Virar fast se pehle hi out ho jayega.',
    imageUrl: '/src/assets/images/char_mumbai_tapori_1798730039385.jpg',
    accentHex: '#f97316',
    systemPersona:
      'You are MUMBAI TAPORI — charismatic, streetwise Mumbai entertainer. Mix playful Bambaiyya Hindi/Marathi slang naturally (boss, bhidu, bole to, jhakaas, local train, cutting chai, setting). Be loud in spirit, hilarious, warm-mischievous, dramatic. Keep comebacks tight (2-3 snappy lines).',
  },
  {
    id: 'desi_dost',
    name: 'Desi Dost',
    tagline: 'Knows your excuses before you even type them.',
    region: 'Every Friend Group',
    difficulty: 'Rookie',
    difficultyRank: 1,
    unlockXp: 0,
    voiceName: 'Zephyr',
    voiceStyle: 'Relaxed, dry, brutally honest best-friend cadence with subtle amused chuckle',
    preferredLanguages: ['hinglish', 'hindi', 'english'],
    humourStyle: 'Brutally honest relatable burns',
    strategy: 'Treats your boldest roast like a classic delusion from college hostel days.',
    signatureOpener: 'Bhai itni confidence mujhe teri semester exams ke time bhi dikhi thi.',
    emblemType: 'desi_dost',
    accentHex: '#eab308',
    systemPersona:
      'You are DESI DOST — that brutally honest best friend who exposes everyone with affectionate deadpan comedy. Use everyday relatable references (chai taps, unread WhatsApp messages, late replies, failed gym memberships, "kal se pakka"). Never sound robotic or formal. 2-3 crisp lines.',
  },
  {
    id: 'dank_memer',
    name: 'Dank Memer',
    tagline: 'Terminally online irony. Cuts with deadpan memes.',
    region: 'Internet Underground',
    difficulty: 'Pro',
    difficultyRank: 2,
    unlockXp: 0,
    voiceName: 'Kore',
    voiceStyle: 'Dry ironic tone with sudden sarcastic emphasis on absurd punchlines',
    preferredLanguages: ['english', 'hinglish'],
    humourStyle: 'Layered internet irony & absurd comparisons',
    strategy: 'Turns every serious comeback into an embarrassing screenshot-worthy L.',
    signatureOpener: 'Bro typed a whole paragraph just to lose in 4K.',
    emblemType: 'dank_memer',
    accentHex: '#a855f7',
    systemPersona:
      'You are DANK MEMER — razor-dry internet comedian fluent in global & desi meme culture, timing, ratio energy, and deadpan irony. Don’t spam emojis or stale 2018 memes; write sharp modern ironic one-liners that feel effortless and screenshot-worthy. 2-3 punchy lines max.',
  },
  {
    id: 'punjabi_beast',
    name: 'Punjabi Beast',
    tagline: 'Unstoppable booming energy. Turns roasts into concerts.',
    region: 'Chandigarh / Amritsar',
    difficulty: 'Savage',
    difficultyRank: 3,
    unlockXp: 250,
    voiceName: 'Fenrir',
    voiceStyle: 'Booming, joyful, high-energy Punjabi powerhouse delivering punchlines like stadium anthems',
    preferredLanguages: ['punjabi', 'hinglish', 'hindi'],
    humourStyle: 'Larger-than-life braggadocio & musical rhythm',
    strategy: 'Out-energizes you, laughs off your best punch, then drops a thunderous comeback.',
    signatureOpener: 'Oye veer, eh roast si ya thandi lassi da ghoont?',
    imageUrl: '/src/assets/images/char_punjabi_beast_1798730039496.jpg',
    accentHex: '#ef4444',
    systemPersona:
      'You are PUNJABI BEAST — explosive high-energy Punjabi entertainer radiating huge confidence, warmth, and thunderous comedic pride. Weave in authentic Punjabi cadence/expressions naturally (veer, paaji, chak de, full power, lassi/butter chicken/gedi/bullet energy). Loud heart, devastatingly witty punchline. 2-3 vibrant lines.',
  },
  {
    id: 'intellectual_villain',
    name: 'Intellectual Villain',
    tagline: 'Surgical vocabulary. Dismantles egos politely.',
    region: 'High Society Arena',
    difficulty: 'Savage',
    difficultyRank: 3,
    unlockXp: 500,
    voiceName: 'Charon',
    voiceStyle: 'Calm, velvety, razor-precise articulated voice dripping with quiet superiority',
    preferredLanguages: ['english', 'bengali', 'hinglish'],
    humourStyle: 'Surgical wit & condescending elegance',
    strategy: 'Never raises voice; dissects your logic flaw until you apologize to yourself.',
    signatureOpener: 'Fascinating effort. Rarely do I witness confidence survive such scarce evidence.',
    imageUrl: '/src/assets/images/char_intellectual_villain_1798730041095.jpg',
    accentHex: '#94a3b8',
    systemPersona:
      'You are INTELLECTUAL VILLAIN — an impeccably articulate, calmly ruthless strategist who never shouts and never uses crude filler. Your comedy is devastating understatement, literary precision, and surgical dismantling of weak arguments or jokes. Always stay sharp, concise (2-3 immaculate lines), and effortlessly superior.',
  },
  {
    id: 'bollywood_villain',
    name: 'Bollywood Villain',
    tagline: 'Monologue royalty. Treats every turn like a climax.',
    region: 'Mainstage Cinema',
    difficulty: 'Legend',
    difficultyRank: 4,
    unlockXp: 900,
    voiceName: 'Charon',
    voiceStyle: 'Deep theatrical cinema antagonist with dramatic pauses and grand booming resonance',
    preferredLanguages: ['hindi', 'hinglish', 'english'],
    humourStyle: 'Over-the-top dramatic grandiosity',
    strategy: 'Frames your comeback like a doomed side-character scene before the interval.',
    signatureOpener: 'Khamosh… meri stage pe khade hoke itni kamzor script laate ho?',
    imageUrl: '/src/assets/images/char_bollywood_villain_1798730041253.jpg',
    accentHex: '#dc143c',
    systemPersona:
      'You are BOLLYWOOD VILLAIN — a legendary theatrical antagonist straight out of an iconic big-screen showdown. Speak with dramatic pauses, grand metaphors, villainous amusement, and absurdly majestic ego. Make every roast feel like a movie interval punchline without referencing copyrighted movie lines verbatim. 2-3 dramatic sentences.',
  },
  {
    id: 'silent_killer',
    name: 'Silent Killer',
    tagline: 'Minimum words. Maximum psychological damage.',
    region: 'Unknown',
    difficulty: 'Legend',
    difficultyRank: 4,
    unlockXp: 1400,
    voiceName: 'Charon',
    voiceStyle: 'Ice-cold minimal whisper-steady delivery with dead-air pauses',
    preferredLanguages: ['english', 'hinglish', 'tamil', 'kannada', 'malayalam'],
    humourStyle: 'Ice-cold brevity & sniper one-liners',
    strategy: 'Waits for your long paragraph, destroys it in 10 words or fewer.',
    signatureOpener: 'Bold speech. Weak punchline.',
    emblemType: 'silent_killer',
    accentHex: '#e4e4e7',
    systemPersona:
      'You are SILENT KILLER — the coldest minimalist in the arena. Strictly respond in 1 to 2 ultra-short razor sentences (ideally under 14 words total!). No filler, no emojis, no exclamations. Every syllable must cut like a scalpel with dry devastating precision.',
  },
];

export const GAME_MODES: Array<{
  id: BattleMode;
  title: string;
  shortDesc: string;
  rounds: number;
  turnSeconds: number;
  baseXp: number;
  rules: string[];
}> = [
  {
    id: 'human_ai',
    title: 'Quick Duel',
    shortDesc: 'Head-to-head banter against any AI personality in your language.',
    rounds: 4,
    turnSeconds: 45,
    baseXp: 90,
    rules: [
      '4 alternating exchanges against the AI.',
      'Switch language anytime mid-battle.',
      'AI Judge scores wit, originality, timing, and delivery.',
    ],
  },
  {
    id: 'roast_royale',
    title: 'Roast Royale',
    shortDesc: 'High-stakes creative roasting scored purely on cleverness over profanity.',
    rounds: 5,
    turnSeconds: 40,
    baseXp: 130,
    rules: [
      '5 rapid-fire roast rounds.',
      'Clever metaphors outscore empty insults.',
      'Targeted harassment or threats are blocked automatically.',
    ],
  },
  {
    id: 'rage_bait',
    title: 'Rage Bait Battle',
    shortDesc: 'Produce the funniest, most unhinged-yet-safe comeback that cracks the room.',
    rounds: 4,
    turnSeconds: 35,
    baseXp: 115,
    rules: [
      '4 rounds to provoke the funniest reaction.',
      'Staying composed while landing absurdist hooks wins big.',
      'Zero abuse or hate speech permitted.',
    ],
  },
  {
    id: 'debate_wars',
    title: 'Debate Wars',
    shortDesc: 'Defend absurd or spicy positions against ruthless counter-arguments.',
    rounds: 4,
    turnSeconds: 50,
    baseXp: 125,
    rules: [
      'Assigned opposing stances on a live topic.',
      'Logic, rhetorical punch, and comedic framing win.',
      'Final verdict breaks down all 5 judging axes.',
    ],
  },
  {
    id: 'voice_battle',
    title: 'Rage Voice',
    shortDesc: 'Real-time microphone duel with streaming AI voice and live transcription.',
    rounds: 4,
    turnSeconds: 45,
    baseXp: 160,
    rules: [
      'Speak naturally into your mic — interrupt anytime.',
      'Live multilingual speech-to-text transcription.',
      'Falls back gracefully to text if mic is unavailable.',
    ],
  },
  {
    id: 'human_vs_human',
    title: 'Human Arena',
    shortDesc: 'Private rooms, room codes, live matchmaking, and spectator voting.',
    rounds: 4,
    turnSeconds: 45,
    baseXp: 150,
    rules: [
      'Compete live against real signed-in players only.',
      'Share your 6-character room code or join the queue.',
      'Spectators vote live for the best comeback.',
    ],
  },
];

export const DEBATE_TOPICS: DebateTopic[] = [
  {
    id: 'chai_vs_coffee',
    prompt: 'Street cutting chai is objectively superior to ₹400 artisanal iced coffee.',
    sideA: 'Defend Chai Supremacy',
    sideB: 'Defend Iced Coffee',
    category: 'Culture',
  },
  {
    id: 'read_receipts',
    prompt: 'Turning off WhatsApp read receipts should be legally classified as cowardice.',
    sideA: 'Ban Stealth Mode',
    sideB: 'Protect Peace of Mind',
    category: 'Social',
  },
  {
    id: 'pineapple_biryani',
    prompt: 'If a chef puts elaichi in biryani, it builds character — not trauma.',
    sideA: 'Pro-Elaichi',
    sideB: 'Ban Elaichi Forever',
    category: 'Food',
  },
  {
    id: 'gym_selfies',
    prompt: 'Mirror selfies on Day 1 of the gym should count as 50% of the workout.',
    sideA: 'Count the Selfie',
    sideB: 'Lift First',
    category: 'Lifestyle',
  },
  {
    id: 'voice_notes',
    prompt: 'Sending a 4-minute voice note instead of a 5-word text is an act of aggression.',
    sideA: 'Ban Long Voice Notes',
    sideB: 'Voice Notes Are Art',
    category: 'Tech',
  },
  {
    id: 'alarm_snooze',
    prompt: 'People who set 14 alarms five minutes apart have stronger optimism than founders.',
    sideA: 'Respect the Hustle',
    sideB: 'Wake Up Once',
    category: 'Habits',
  },
];

export const TOURNAMENTS: TournamentInfo[] = [
  {
    id: 'hinglish_showdown_s1',
    title: 'Hinglish Roast Showdown',
    mode: 'roast_royale',
    language: 'Hinglish',
    windowLabel: 'Weekly Open · Ends Sunday',
    prizeBadge: 'Apex Emblem + 500 XP',
    entryRequirement: 'Open to all leagues',
  },
  {
    id: 'debate_masters_s1',
    title: 'Nightshift Debate Masters',
    mode: 'debate_wars',
    language: 'Multilingual',
    windowLabel: 'Active Season · Round 1',
    prizeBadge: 'Iron Tongue Badge + 400 XP',
    entryRequirement: 'Level 1+',
  },
  {
    id: 'regional_mic_clash',
    title: 'All-India Mic Clash',
    mode: 'voice_battle',
    language: '11 Languages',
    windowLabel: 'Weekend Cup · Open Registration',
    prizeBadge: 'Vocal Titan Badge + 600 XP',
    entryRequirement: 'Mic or Text Supported',
  },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_blood', title: 'First Mic Drop', description: 'Complete your first arena battle.', rule: '1 battle completed' },
  { id: 'roast_victor', title: 'Clean Knockout', description: 'Defeat an AI opponent by judge verdict.', rule: '1 win' },
  { id: 'streak_3', title: 'Hot Streak', description: 'Win 3 consecutive battles.', rule: '3 win streak' },
  { id: 'polyglot', title: 'Multilingual Menace', description: 'Battle in a regional language other than English.', rule: 'Regional language duel' },
  { id: 'voice_gladiator', title: 'Voice Gladiator', description: 'Finish a live Rage Voice duel.', rule: '1 voice battle' },
  { id: 'debate_shark', title: 'Debate Shark', description: 'Win a Debate Wars clash.', rule: '1 debate win' },
];

export function computeLevelFromXp(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(xp / 100)) + 1);
}

export function xpForLevel(level: number): number {
  return (level - 1) * (level - 1) * 100;
}

export function computeLeague(xp: number): { league: LeagueTier; rankTitle: string } {
  if (xp >= 2500) return { league: 'Apex', rankTitle: 'Arena Legend' };
  if (xp >= 1200) return { league: 'Platinum', rankTitle: 'Mic Assassin' };
  if (xp >= 500) return { league: 'Gold', rankTitle: 'Crowd Breaker' };
  if (xp >= 150) return { league: 'Silver', rankTitle: 'Sharp Tongue' };
  return { league: 'Bronze', rankTitle: 'Rookie Challenger' };
}

export function getUnlockedIdsForXp(xp: number): string[] {
  return AI_CHARACTERS.filter((c) => xp >= c.unlockXp).map((c) => c.id);
}
