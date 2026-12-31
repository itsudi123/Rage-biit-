import { useCallback, useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  Flame,
  Gavel,
  Home,
  Lock,
  Menu,
  Mic,
  Settings,
  Swords,
  Trophy,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import {
  AI_CHARACTERS,
  GAME_MODES,
  HERO_ARENA_IMAGE,
  SUPPORTED_LANGUAGES,
  computeLevelFromXp,
  getUnlockedIdsForXp,
  xpForLevel,
} from './data/arenaData.ts';
import type {
  AICharacter,
  BattleMessageItem,
  BattleMode,
  BattleVerdict,
  FriendshipRecord,
  NavSection,
  PrivateUserPrefs,
  PublicProfile,
  RoastIntensity,
  SavedBattle,
  SupportedLanguageCode,
} from './types/arena.ts';
import { auth, googleProvider, testFirestoreConnection } from './lib/firebase.ts';
import {
  ensureUserProfile,
  fetchFriendships,
  fetchLeaderboard,
  fetchMyBattles,
  fetchMyTournamentEntries,
  recordCompletedBattle,
  submitModerationReport,
} from './lib/firestoreService.ts';
import { CharacterAvatar } from './components/CharacterAvatar.tsx';
import { TextBattleArena } from './components/TextBattleArena.tsx';
import { VoiceBattleRoom } from './components/VoiceBattleRoom.tsx';
import { MultiplayerHub } from './components/MultiplayerHub.tsx';
import { LeaderboardsView } from './components/LeaderboardsView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { SettingsView } from './components/SettingsView.tsx';

const NAV_ITEMS: Array<{ id: NavSection; label: string; icon: typeof Home }> = [
  { id: 'arena', label: 'Arena', icon: Home },
  { id: 'voice', label: 'Voice Battles', icon: Mic },
  { id: 'characters', label: 'AI Characters', icon: Swords },
  { id: 'roast', label: 'Roast Royale', icon: Flame },
  { id: 'debate', label: 'Debate Wars', icon: Gavel },
  { id: 'friends', label: 'Friends', icon: Users },
  { id: 'leaderboards', label: 'Leaderboards', icon: Trophy },
  { id: 'profile', label: 'Profile', icon: UserIcon },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export default function App() {
  const [nav, setNav] = useState<NavSection>('arena');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Auth & persistent state
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [privatePrefs, setPrivatePrefs] = useState<PrivateUserPrefs | null>(null);
  const [myBattles, setMyBattles] = useState<SavedBattle[]>([]);
  const [leaders, setLeaders] = useState<PublicProfile[]>([]);
  const [leadersLoading, setLeadersLoading] = useState(false);
  const [friendships, setFriendships] = useState<FriendshipRecord[]>([]);
  const [joinedTournaments, setJoinedTournaments] = useState<string[]>([]);
  const [authError, setAuthError] = useState<string | null>(null);
  const [serverStats, setServerStats] = useState<{ onlineConnections: number; activeRooms: number }>({
    onlineConnections: 0,
    activeRooms: 0,
  });

  // Active battle state
  const [activeBattle, setActiveBattle] = useState<{
    mode: BattleMode;
    character: AICharacter;
  } | null>(null);
  const [selectedVoiceChar, setSelectedVoiceChar] = useState<AICharacter>(AI_CHARACTERS[0]);
  const [selectedLangFilter, setSelectedLangFilter] = useState<SupportedLanguageCode>('hinglish');
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  useEffect(() => {
    testFirestoreConnection();
    fetch('/api/multiplayer/stats')
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data) {
          setServerStats({
            onlineConnections: data.onlineConnections || 0,
            activeRooms: data.activeRooms || 0,
          });
        }
      })
      .catch(() => {});
  }, []);

  const loadUserData = useCallback(async (user: User) => {
    try {
      const { profile: p, privatePrefs: priv } = await ensureUserProfile(user);
      setProfile(p);
      setPrivatePrefs(priv);
      setSelectedLangFilter(p.preferredLanguage || 'hinglish');
      const [battles, friends, tournaments] = await Promise.all([
        fetchMyBattles(user.uid),
        fetchFriendships(user.uid),
        fetchMyTournamentEntries(user.uid),
      ]);
      setMyBattles(battles);
      setFriendships(friends);
      setJoinedTournaments(tournaments);
    } catch (err) {
      console.error('Failed loading user arena data:', err);
    }
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      setAuthReady(true);
      if (user) {
        await loadUserData(user);
      } else {
        setProfile(null);
        setPrivatePrefs(null);
        setMyBattles([]);
        setFriendships([]);
        setJoinedTournaments([]);
      }
    });
    return unsub;
  }, [loadUserData]);

  useEffect(() => {
    if (nav === 'leaderboards' && authUser) {
      setLeadersLoading(true);
      fetchLeaderboard()
        .then(setLeaders)
        .catch(() => {})
        .finally(() => setLeadersLoading(false));
    }
  }, [nav, authUser]);

  const handleSignIn = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to RAGE ARENA.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in cancelled or blocked.');
      showToast('Google sign-in could not complete.');
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveBattle(null);
    setNav('arena');
    showToast('Signed out.');
  };

  const unlockedIds = profile
    ? Array.from(new Set([...getUnlockedIdsForXp(profile.xp), ...(profile.unlockedCharacters || [])]))
    : getUnlockedIdsForXp(0);

  const launchAiBattle = (mode: BattleMode, char?: AICharacter) => {
    const target = char ?? AI_CHARACTERS[0];
    if (!unlockedIds.includes(target.id)) {
      showToast(`Unlocks at ${target.unlockXp} XP. Win battles to unlock ${target.name}.`);
      return;
    }
    if (mode === 'voice_battle') {
      setSelectedVoiceChar(target);
      setActiveBattle(null);
      setNav('voice');
      return;
    }
    setActiveBattle({ mode, character: target });
  };

  const handleBattleComplete = async (payload: {
    mode: BattleMode;
    character: AICharacter;
    verdict: BattleVerdict;
    messages: BattleMessageItem[];
    language: SupportedLanguageCode;
    intensity: RoastIntensity;
    topic?: string;
  }) => {
    if (!authUser || !profile || !privatePrefs) {
      showToast('Sign in with Google to permanently save XP, badges, and battle history.');
      return;
    }
    try {
      const { savedBattle, updatedProfile, newDailyCount } = await recordCompletedBattle({
        uid: authUser.uid,
        currentProfile: profile,
        currentPrivate: privatePrefs,
        mode: payload.mode,
        opponentId: payload.character.id,
        opponentName: payload.character.name,
        opponentType: 'ai',
        language: payload.language,
        intensity: payload.intensity,
        topic: payload.topic,
        verdict: payload.verdict,
        messages: payload.messages,
      });
      setProfile(updatedProfile);
      setPrivatePrefs((prev) =>
        prev
          ? {
              ...prev,
              dailyChallengeDate: new Date().toISOString().slice(0, 10),
              dailyBattlesCount: newDailyCount,
            }
          : prev
      );
      setMyBattles((prev) => [savedBattle, ...prev]);
      showToast(`Battle saved · +${payload.verdict.xpEarned} XP`);
    } catch (err) {
      showToast('Could not save battle to cloud.');
      console.error(err);
    }
  };

  const handleReportContent = async (targetId: string, reason: string, details: string) => {
    if (!authUser) {
      showToast('Sign in to submit moderation reports.');
      return;
    }
    try {
      await submitModerationReport({
        reporterId: authUser.uid,
        targetType: 'ai_response',
        targetId,
        reason,
        details,
      });
      showToast('Report submitted for review.');
    } catch {
      showToast('Could not submit report.');
    }
  };

  const playerName = profile?.displayName || 'Challenger';
  const defaultLanguage: SupportedLanguageCode = selectedLangFilter;
  const defaultIntensity: RoastIntensity = profile?.roastIntensity || 'spicy';
  const currentLevel = profile ? computeLevelFromXp(profile.xp) : 1;
  const levelProgressPct = profile
    ? Math.min(
        100,
        Math.round(
          ((profile.xp - xpForLevel(currentLevel)) /
            Math.max(1, xpForLevel(currentLevel + 1) - xpForLevel(currentLevel))) *
            100
        )
      )
    : 0;

  const todayStr = new Date().toISOString().slice(0, 10);
  const dailyDone =
    privatePrefs?.dailyChallengeDate === todayStr ? privatePrefs.dailyBattlesCount || 0 : 0;

  const goNav = (target: NavSection) => {
    setActiveBattle(null);
    setNav(target);
    setMobileMenuOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-[#070709] text-zinc-100">
      {/* Desktop Left Sidebar Rail */}
      <aside className="hidden w-60 shrink-0 flex-col justify-between border-r border-white/[0.08] bg-[#0a0b0f] lg:flex">
        <div>
          <div className="flex h-16 items-center px-6 border-b border-white/[0.08]">
            <button
              onClick={() => goNav('arena')}
              className="font-display text-2xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
            >
              RAGE <span className="text-[#ff1e3c]">ARENA</span>
            </button>
          </div>

          <nav className="space-y-0.5 px-3 py-4" aria-label="Primary">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = !activeBattle && nav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => goNav(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    isActive
                      ? 'bg-[#ff1e3c]/15 text-white'
                      : 'text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-100'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${isActive ? 'text-[#ff1e3c]' : 'text-zinc-500'}`}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* User Summary Footer */}
        <div className="border-t border-white/[0.08] p-4">
          {profile ? (
            <button
              onClick={() => goNav('profile')}
              className="w-full rounded-xl bg-[#11131a] p-3 text-left transition-colors hover:bg-[#161923]"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="truncate font-semibold text-white">{profile.displayName}</span>
                <span className="font-mono-tabular text-[#ff1e3c]">Lv.{currentLevel}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {profile.league} · {profile.xp} XP
              </p>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10">
                <div className="h-full bg-[#ff1e3c]" style={{ width: `${levelProgressPct}%` }} />
              </div>
            </button>
          ) : (
            <button
              onClick={handleSignIn}
              disabled={!authReady}
              className="w-full rounded-lg bg-[#ff1e3c] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#e11834] disabled:opacity-50"
            >
              Sign In with Google
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-white/[0.08] bg-[#0a0b0f]/95 px-4 backdrop-blur-md lg:hidden">
          <button
            onClick={() => goNav('arena')}
            className="font-display text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0"
          >
            RAGE <span className="text-[#ff1e3c]">ARENA</span>
          </button>
          <div className="flex items-center gap-2">
            {!profile && (
              <button
                onClick={handleSignIn}
                className="rounded-lg bg-[#ff1e3c] px-3 py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
              >
                Sign In
              </button>
            )}
            <button
              onClick={() => setMobileMenuOpen((o) => !o)}
              aria-label="Toggle navigation"
              className="rounded-lg p-2 text-zinc-300 hover:bg-white/10"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </header>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 top-14 z-40 bg-[#070709]/98 p-4 lg:hidden">
            <nav className="space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => goNav(item.id)}
                    className={`flex w-full items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium ${
                      nav === item.id && !activeBattle
                        ? 'bg-[#ff1e3c]/20 text-white'
                        : 'text-zinc-300 hover:bg-white/5'
                    }`}
                  >
                    <Icon className="h-4 w-4 text-[#ff1e3c]" />
                    {item.label}
                  </button>
                );
              })}
            </nav>
          </div>
        )}

        {/* Toast */}
        {toast && (
          <div className="fixed bottom-5 right-5 z-50 rounded-lg border border-white/15 bg-[#151821] px-4 py-2.5 text-xs font-medium text-white shadow-xl">
            {toast}
          </div>
        )}

        {authError && (
          <div className="mx-6 mt-4 rounded-lg border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            {authError}
          </div>
        )}

        {/* Active Battle View Takes Priority */}
        <main className="flex-1">
          {activeBattle ? (
            <TextBattleArena
              mode={activeBattle.mode}
              character={activeBattle.character}
              playerName={playerName}
              defaultLanguage={defaultLanguage}
              defaultIntensity={defaultIntensity}
              autoSpeak={privatePrefs?.autoSpeak ?? true}
              soundEnabled={privatePrefs?.soundEnabled ?? true}
              onExit={() => setActiveBattle(null)}
              onBattleComplete={(payload) =>
                handleBattleComplete({
                  ...payload,
                  mode: activeBattle.mode,
                  character: activeBattle.character,
                })
              }
              onReportContent={handleReportContent}
            />
          ) : nav === 'voice' ? (
            <VoiceBattleRoom
              initialCharacter={selectedVoiceChar}
              unlockedIds={unlockedIds}
              playerName={playerName}
              defaultLanguage={defaultLanguage}
              defaultIntensity={defaultIntensity}
              soundEnabled={privatePrefs?.soundEnabled ?? true}
              onExit={() => goNav('arena')}
              onBattleComplete={(payload) =>
                handleBattleComplete({
                  ...payload,
                  mode: 'voice_battle',
                  character: selectedVoiceChar,
                })
              }
              onReportContent={handleReportContent}
            />
          ) : nav === 'friends' ? (
            <MultiplayerHub
              profile={profile}
              friendships={friendships}
              onRefreshFriends={() => {
                if (authUser) fetchFriendships(authUser.uid).then(setFriendships).catch(() => {});
              }}
              onChallengeAiFallback={(mode) => launchAiBattle(mode, AI_CHARACTERS[0])}
              onRequireAuth={handleSignIn}
            />
          ) : nav === 'leaderboards' ? (
            <LeaderboardsView
              profile={profile}
              leaders={leaders}
              loading={leadersLoading}
              joinedTournamentIds={joinedTournaments}
              onTournamentJoined={(id) =>
                setJoinedTournaments((prev) => Array.from(new Set([...prev, id])))
              }
              onRequireAuth={handleSignIn}
            />
          ) : nav === 'profile' ? (
            <ProfileView
              profile={profile}
              battles={myBattles}
              onRequireAuth={handleSignIn}
              onSelectCharacter={(id) => {
                const c = AI_CHARACTERS.find((ch) => ch.id === id);
                if (c) launchAiBattle('roast_royale', c);
              }}
            />
          ) : nav === 'settings' ? (
            <SettingsView
              profile={profile}
              privatePrefs={privatePrefs}
              onUpdated={(pubPatch, privPatch) => {
                setProfile((p) => (p ? { ...p, ...pubPatch } : p));
                setPrivatePrefs((pr) => (pr ? { ...pr, ...privPatch } : pr));
              }}
              onSignOut={handleSignOut}
              onRequireAuth={handleSignIn}
            />
          ) : nav === 'characters' ? (
            <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
              <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
                <div>
                  <p className="text-xs text-zinc-400">8 Independent AI Personalities · Multilingual</p>
                  <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                    Choose Your Opponent
                  </h1>
                </div>
                <p className="text-xs text-zinc-400">
                  Unlocked: <strong className="font-mono-tabular text-white">{unlockedIds.length}</strong> / {AI_CHARACTERS.length}
                </p>
              </div>
              <div className="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
                {AI_CHARACTERS.map((char) => {
                  const isUnlocked = unlockedIds.includes(char.id);
                  return (
                    <div
                      key={char.id}
                      className="flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f15] transition-colors hover:border-white/25"
                    >
                      <div>
                        <div className="relative h-48 w-full overflow-hidden bg-[#12141b]">
                          <CharacterAvatar character={char} size="xl" className="!h-full !w-full !rounded-none" />
                          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0f15] via-black/20 to-transparent" />
                          {!isUnlocked && (
                            <div className="absolute inset-0 flex items-center justify-center bg-black/65 backdrop-blur-[2px]">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-zinc-200">
                                <Lock className="h-4 w-4 text-[#ff1e3c]" />
                                {char.unlockXp} XP to unlock
                              </div>
                            </div>
                          )}
                        </div>
                        <div className="p-4">
                          <p className="text-[11px] text-zinc-400">
                            {char.difficulty} · {char.region}
                          </p>
                          <h2 className="font-display mt-0.5 text-2xl font-bold text-white">
                            {char.name}
                          </h2>
                          <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                            {char.tagline}
                          </p>
                          <p className="mt-2.5 text-[11px] text-zinc-500">
                            {char.humourStyle}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-2 border-t border-white/[0.07] p-3">
                        <button
                          onClick={() => launchAiBattle('roast_royale', char)}
                          disabled={!isUnlocked}
                          className="flex-1 rounded-lg bg-[#ff1e3c] py-2 text-xs font-semibold text-white transition-colors hover:bg-[#e11834] disabled:bg-zinc-800 disabled:text-zinc-500"
                        >
                          Roast Duel
                        </button>
                        <button
                          onClick={() => launchAiBattle('voice_battle', char)}
                          disabled={!isUnlocked}
                          className="rounded-lg border border-white/15 px-3 py-2 text-xs text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-40"
                          aria-label={`Voice battle ${char.name}`}
                        >
                          <Mic className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ) : nav === 'roast' || nav === 'debate' ? (
            <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
              <div className="border-b border-white/10 pb-5">
                <p className="text-xs text-zinc-400">
                  {nav === 'roast' ? '5 Rounds · Wit Over Profanity' : '4 Rounds · Opposing Stances'}
                </p>
                <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
                  {nav === 'roast' ? 'Roast Royale Arena' : 'Debate Wars Arena'}
                </h1>
                <p className="mt-2 max-w-2xl text-sm text-zinc-300">
                  {nav === 'roast'
                    ? 'Pick an AI rival and exchange five creative, culturally razor-sharp roasts. The AI judge rewards originality, timing, and humour.'
                    : 'Get assigned opposite sides on hilarious cultural motions and dismantle your opponent’s argument across four timed rounds.'}
                </p>
              </div>
              <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {AI_CHARACTERS.map((char) => {
                  const unlocked = unlockedIds.includes(char.id);
                  return (
                    <button
                      key={char.id}
                      onClick={() =>
                        launchAiBattle(nav === 'roast' ? 'roast_royale' : 'debate_wars', char)
                      }
                      disabled={!unlocked}
                      className="group flex flex-col rounded-xl border border-white/10 bg-[#0d0f15] p-4 text-left transition-colors hover:border-[#ff1e3c] disabled:opacity-50"
                    >
                      <div className="flex items-center gap-3">
                        <CharacterAvatar character={char} size="md" />
                        <div className="min-w-0">
                          <p className="truncate font-display text-xl font-bold text-white">
                            {char.name}
                          </p>
                          <p className="text-[11px] text-zinc-400">
                            {unlocked ? char.difficulty : `${char.unlockXp} XP`}
                          </p>
                        </div>
                      </div>
                      <p className="mt-3 line-clamp-2 text-xs text-zinc-400">
                        “{char.signatureOpener}”
                      </p>
                      <span className="mt-4 text-xs font-semibold text-[#ff1e3c] group-hover:underline">
                        {unlocked
                          ? nav === 'roast'
                            ? 'Enter Roast Royale →'
                            : 'Start Debate →'
                          : 'Locked'}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            /* ===== ARENA HOMEPAGE ===== */
            <div className="mx-auto max-w-6xl space-y-10 px-4 py-6 md:px-8">
              {/* Hero Stage */}
              <section className="relative overflow-hidden rounded-2xl border border-white/10 bg-[#0d0f15]">
                <div className="relative h-[340px] w-full md:h-[400px]">
                  <img
                    src={HERO_ARENA_IMAGE}
                    alt="Rage Arena stage with dual condenser microphones"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-center"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-[#070709]/95 via-[#070709]/70 to-transparent" />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#070709] via-transparent to-black/30" />

                  <div className="absolute inset-0 flex flex-col justify-center p-6 md:max-w-2xl md:p-10">
                    <p className="text-xs font-medium tracking-wide text-zinc-300">
                      11 Languages · Real-Time Voice & Text · AI Judging
                    </p>
                    <h1
                      className="font-display mt-2 text-5xl font-extrabold leading-[0.95] tracking-tight text-white md:text-6xl"
                      style={{ textWrap: 'balance' }}
                    >
                      Talk. Roast. <span className="text-[#ff1e3c]">Dominate.</span>
                    </h1>
                    <p className="mt-3 max-w-lg text-sm leading-relaxed text-zinc-300 md:text-base">
                      Challenge street-smart AI personalities in Hinglish, Marathi, Punjabi, Tamil, or English — or step into live rooms against real players.
                    </p>
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <button
                        onClick={() => launchAiBattle('voice_battle', AI_CHARACTERS[0])}
                        className="flex items-center gap-2 rounded-xl bg-[#ff1e3c] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#e11834] rage-glow whitespace-nowrap shrink-0"
                      >
                        <Mic className="h-4 w-4" />
                        Launch Voice Battle
                      </button>
                      <button
                        onClick={() => launchAiBattle('roast_royale', AI_CHARACTERS[0])}
                        className="rounded-xl border border-white/20 bg-black/40 px-5 py-3 text-sm font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
                      >
                        Quick Roast Duel
                      </button>
                    </div>
                  </div>
                </div>

                {/* 4-Column Stat Strip directly below Hero */}
                <div className="grid grid-cols-2 divide-x divide-y divide-white/[0.07] border-t border-white/[0.08] bg-[#0b0c11] md:grid-cols-4 md:divide-y-0">
                  <div className="p-4 md:px-6">
                    <p className="text-xs text-zinc-400">Competitor Level</p>
                    <p className="font-mono-tabular mt-1 text-xl font-bold text-white">
                      Lv.{currentLevel} <span className="text-xs font-normal text-zinc-500">· {profile?.xp ?? 0} XP</span>
                    </p>
                  </div>
                  <div className="p-4 md:px-6">
                    <p className="text-xs text-zinc-400">Rank & League</p>
                    <p className="mt-1 text-xl font-bold text-white">
                      {profile?.league ?? 'Unranked'}{' '}
                      <span className="text-xs font-normal text-zinc-500">· {profile?.rankTitle ?? 'Guest'}</span>
                    </p>
                  </div>
                  <div className="p-4 md:px-6">
                    <p className="text-xs text-zinc-400">Win Streak</p>
                    <p className="font-mono-tabular mt-1 flex items-center gap-1.5 text-xl font-bold text-white">
                      <Flame className="h-4 w-4 text-[#ff1e3c]" />
                      {profile?.streak ?? 0}
                    </p>
                  </div>
                  <div className="p-4 md:px-6">
                    <p className="text-xs text-zinc-400">Daily Challenge</p>
                    <p className="font-mono-tabular mt-1 text-xl font-bold text-white">
                      {Math.min(dailyDone, 3)} / 3{' '}
                      <span className="text-xs font-normal text-zinc-500">
                        · {serverStats.activeRooms} live rooms
                      </span>
                    </p>
                  </div>
                </div>
              </section>

              {/* Language Bar */}
              <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-2xl font-bold text-white">Battle Language</h2>
                  <p className="text-xs text-zinc-400">Switch mid-battle anytime · Auto-detection enabled</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {SUPPORTED_LANGUAGES.map((l) => (
                    <button
                      key={l.code}
                      onClick={() => setSelectedLangFilter(l.code)}
                      className={`rounded-lg px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        defaultLanguage === l.code
                          ? 'bg-[#ff1e3c] text-white'
                          : 'border border-white/10 bg-[#0d0f15] text-zinc-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {l.label}
                    </button>
                  ))}
                </div>
              </section>

              {/* Game Modes Grid */}
              <section>
                <h2 className="font-display text-2xl font-bold text-white">Arena Game Modes</h2>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {GAME_MODES.map((m) => (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (m.id === 'human_vs_human') goNav('friends');
                        else if (m.id === 'voice_battle') goNav('voice');
                        else launchAiBattle(m.id, AI_CHARACTERS[0]);
                      }}
                      className="group flex flex-col justify-between rounded-xl border border-white/10 bg-[#0d0f15] p-5 text-left transition-colors hover:border-[#ff1e3c]"
                    >
                      <div>
                        <p className="text-xs text-zinc-500">
                          {m.rounds} rounds · {m.turnSeconds}s timer · up to {m.baseXp}+ XP
                        </p>
                        <h3 className="font-display mt-1 text-2xl font-bold text-white">
                          {m.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-zinc-400">
                          {m.shortDesc}
                        </p>
                      </div>
                      <span className="mt-4 text-xs font-semibold text-[#ff1e3c] group-hover:underline">
                        Enter Mode →
                      </span>
                    </button>
                  ))}
                </div>
              </section>

              {/* Recommended AI Opponents */}
              <section>
                <div className="flex items-end justify-between">
                  <h2 className="font-display text-2xl font-bold text-white">Featured AI Rivals</h2>
                  <button
                    onClick={() => goNav('characters')}
                    className="text-xs font-medium text-zinc-400 hover:text-white"
                  >
                    View all 8 →
                  </button>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {AI_CHARACTERS.slice(0, 4).map((char) => (
                    <div
                      key={char.id}
                      className="flex flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#0d0f15]"
                    >
                      <div className="relative h-44 w-full overflow-hidden">
                        <CharacterAvatar character={char} size="xl" className="!h-full !w-full !rounded-none" />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#0d0f15] via-transparent to-transparent" />
                      </div>
                      <div className="p-4">
                        <p className="text-[11px] text-zinc-400">
                          {char.difficulty} · {char.region}
                        </p>
                        <h3 className="font-display text-2xl font-bold text-white">{char.name}</h3>
                        <p className="mt-1 line-clamp-2 text-xs text-zinc-400">{char.tagline}</p>
                        <div className="mt-4 flex gap-2">
                          <button
                            onClick={() => launchAiBattle('roast_royale', char)}
                            className="flex-1 rounded-lg bg-[#ff1e3c] py-2 text-xs font-semibold text-white hover:bg-[#e11834]"
                          >
                            Challenge
                          </button>
                          <button
                            onClick={() => launchAiBattle('voice_battle', char)}
                            className="rounded-lg border border-white/15 px-3 py-2 text-xs text-zinc-200 hover:bg-white/10"
                            aria-label={`Voice battle ${char.name}`}
                          >
                            <Mic className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {/* Recent Match History */}
              {myBattles.length > 0 && (
                <section>
                  <div className="flex items-end justify-between">
                    <h2 className="font-display text-2xl font-bold text-white">Recent Matches</h2>
                    <button
                      onClick={() => goNav('profile')}
                      className="text-xs font-medium text-zinc-400 hover:text-white"
                    >
                      Full history →
                    </button>
                  </div>
                  <div className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10 bg-[#0d0f15]">
                    {myBattles.slice(0, 4).map((b) => (
                      <div key={b.id} className="flex flex-wrap items-center justify-between gap-3 p-4 text-xs">
                        <div>
                          <p className="font-semibold text-white">
                            vs {b.opponentName}{' '}
                            <span className="font-normal text-zinc-500">
                              · {b.mode.replace(/_/g, ' ')} · {b.language}
                            </span>
                          </p>
                        </div>
                        <div className="flex items-center gap-4">
                          <span className="font-mono-tabular text-zinc-300">
                            {b.playerScore} – {b.opponentScore}
                          </span>
                          <span
                            className={`font-semibold uppercase ${
                              b.winner === 'player'
                                ? 'text-emerald-400'
                                : b.winner === 'draw'
                                  ? 'text-amber-400'
                                  : 'text-[#ff1e3c]'
                            }`}
                          >
                            {b.winner === 'player' ? 'Win' : b.winner === 'draw' ? 'Draw' : 'Loss'}
                          </span>
                          <span className="font-mono-tabular text-zinc-400">+{b.xpEarned} XP</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <footer className="border-t border-white/[0.08] py-6 text-xs text-zinc-500">
                RAGE ARENA · Talk. Roast. Compete. Dominate.
              </footer>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
