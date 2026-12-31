import { Award, Flame, Lock, Shield, Trophy } from 'lucide-react';
import {
  ACHIEVEMENTS,
  AI_CHARACTERS,
  computeLevelFromXp,
  xpForLevel,
} from '../data/arenaData.ts';
import type { PublicProfile, SavedBattle } from '../types/arena.ts';
import { CharacterAvatar } from './CharacterAvatar.tsx';

interface ProfileViewProps {
  profile: PublicProfile | null;
  battles: SavedBattle[];
  onRequireAuth: () => void;
  onSelectCharacter: (id: string) => void;
}

export function ProfileView({
  profile,
  battles,
  onRequireAuth,
  onSelectCharacter,
}: ProfileViewProps) {
  if (!profile) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center">
        <Trophy className="mx-auto h-10 w-10 text-[#ff1e3c]" />
        <h1 className="font-display mt-4 text-4xl font-extrabold text-white">
          Claim Your Arena Identity
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
          Sign in with Google to save your XP, win streak, unlocked AI rivals, badges, and battle replays.
        </p>
        <button
          onClick={onRequireAuth}
          className="mt-6 rounded-xl bg-[#ff1e3c] px-7 py-3 text-sm font-semibold text-white hover:bg-[#e11834]"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const level = computeLevelFromXp(profile.xp);
  const currentLevelFloor = xpForLevel(level);
  const nextLevelXp = xpForLevel(level + 1);
  const progressPct = Math.min(
    100,
    Math.round(((profile.xp - currentLevelFloor) / Math.max(1, nextLevelXp - currentLevelFloor)) * 100)
  );
  const totalMatches = profile.wins + profile.losses;
  const winRate = totalMatches > 0 ? Math.round((profile.wins / totalMatches) * 100) : 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      {/* Header Card */}
      <div className="flex flex-wrap items-center justify-between gap-6 rounded-2xl border border-white/10 bg-[#0d0f15] p-6 md:p-8">
        <div className="flex items-center gap-5">
          {profile.photoUrl ? (
            <img
              src={profile.photoUrl}
              alt={profile.displayName}
              referrerPolicy="no-referrer"
              className="h-20 w-20 rounded-xl object-cover"
            />
          ) : (
            <div className="font-display flex h-20 w-20 items-center justify-center rounded-xl bg-[#ff1e3c]/20 text-3xl font-extrabold text-[#ff1e3c]">
              {profile.displayName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div>
            <p className="text-xs text-zinc-400">
              @{profile.handle} · {profile.league} League · {profile.rankTitle}
            </p>
            <h1 className="font-display mt-0.5 text-4xl font-extrabold tracking-tight text-white">
              {profile.displayName}
            </h1>
            <div className="mt-3 w-64 max-w-full">
              <div className="flex justify-between text-[11px] text-zinc-400">
                <span>Level {level}</span>
                <span className="font-mono-tabular">
                  {profile.xp} / {nextLevelXp} XP
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-white/10">
                <div
                  className="h-full rounded-full bg-[#ff1e3c] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-6 text-center">
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-white">{profile.wins}</p>
            <p className="text-xs text-zinc-500">Victories</p>
          </div>
          <div>
            <p className="font-mono-tabular text-2xl font-bold text-white">{winRate}%</p>
            <p className="text-xs text-zinc-500">Win Rate</p>
          </div>
          <div>
            <p className="font-mono-tabular flex items-center justify-center gap-1 text-2xl font-bold text-[#ff1e3c]">
              <Flame className="h-5 w-5" />
              {profile.bestStreak}
            </p>
            <p className="text-xs text-zinc-500">Best Streak</p>
          </div>
        </div>
      </div>

      {/* Achievements */}
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-white">Badges & Achievements</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENTS.map((a) => {
            const unlocked = profile.earnedBadges.includes(a.id);
            return (
              <div
                key={a.id}
                className={`flex items-start gap-3 rounded-xl border p-4 ${
                  unlocked
                    ? 'border-[#ff1e3c]/40 bg-[#ff1e3c]/10'
                    : 'border-white/10 bg-[#0d0f15] opacity-60'
                }`}
              >
                {unlocked ? (
                  <Award className="mt-0.5 h-5 w-5 shrink-0 text-[#ff1e3c]" />
                ) : (
                  <Shield className="mt-0.5 h-5 w-5 shrink-0 text-zinc-600" />
                )}
                <div>
                  <p className="text-sm font-semibold text-white">{a.title}</p>
                  <p className="mt-0.5 text-xs text-zinc-400">{a.description}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">
                    {unlocked ? 'Unlocked' : a.rule}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Character Unlocks */}
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-white">AI Roster Unlocks</h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {AI_CHARACTERS.map((c) => {
            const unlocked = profile.unlockedCharacters.includes(c.id) || profile.xp >= c.unlockXp;
            return (
              <button
                key={c.id}
                onClick={() => unlocked && onSelectCharacter(c.id)}
                className={`flex items-center gap-3 rounded-xl border p-3 text-left transition-colors ${
                  unlocked
                    ? 'border-white/10 bg-[#0d0f15] hover:border-[#ff1e3c]'
                    : 'border-white/5 bg-[#0a0b0e] opacity-55 cursor-not-allowed'
                }`}
              >
                <CharacterAvatar character={c} size="sm" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-white">{c.name}</p>
                  <p className="text-[11px] text-zinc-500">
                    {unlocked ? 'Unlocked' : `Unlocks at ${c.unlockXp} XP`}
                  </p>
                </div>
                {!unlocked && <Lock className="h-3.5 w-3.5 shrink-0 text-zinc-500" />}
              </button>
            );
          })}
        </div>
      </section>

      {/* Battle History */}
      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-white">Recent Battle History</h2>
        {battles.length === 0 ? (
          <p className="mt-3 text-xs text-zinc-500">
            No battles saved yet. Jump into the arena to record your first match verdict.
          </p>
        ) : (
          <div className="mt-4 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#0d0f15]">
            {battles.map((b) => (
              <div key={b.id} className="flex flex-wrap items-center justify-between gap-4 p-4">
                <div>
                  <p className="text-sm font-semibold text-white">
                    vs {b.opponentName}{' '}
                    <span className="text-xs font-normal text-zinc-500">
                      · {b.mode.replace(/_/g, ' ')} · {b.language}
                    </span>
                  </p>
                  <p className="mt-1 line-clamp-1 text-xs text-zinc-400">
                    Best line: “{b.bestComeback || b.summary}”
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs">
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
        )}
      </section>
    </div>
  );
}
