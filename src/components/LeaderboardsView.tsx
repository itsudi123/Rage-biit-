import { useState } from 'react';
import { Award, Check, Loader2, Trophy } from 'lucide-react';
import { TOURNAMENTS } from '../data/arenaData.ts';
import type { PublicProfile } from '../types/arena.ts';
import { joinTournament } from '../lib/firestoreService.ts';

interface LeaderboardsViewProps {
  profile: PublicProfile | null;
  leaders: PublicProfile[];
  loading: boolean;
  joinedTournamentIds: string[];
  onTournamentJoined: (id: string) => void;
  onRequireAuth: () => void;
}

export function LeaderboardsView({
  profile,
  leaders,
  loading,
  joinedTournamentIds,
  onTournamentJoined,
  onRequireAuth,
}: LeaderboardsViewProps) {
  const [leagueFilter, setLeagueFilter] = useState<string>('All');
  const [joiningId, setJoiningId] = useState<string | null>(null);

  const filtered =
    leagueFilter === 'All'
      ? leaders
      : leaders.filter((l) => l.league === leagueFilter);

  const handleJoinTournament = async (tournamentId: string) => {
    if (!profile) {
      onRequireAuth();
      return;
    }
    setJoiningId(tournamentId);
    try {
      await joinTournament(profile, tournamentId);
      onTournamentJoined(tournamentId);
    } finally {
      setJoiningId(null);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 md:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <p className="text-xs font-medium text-zinc-400">Season Rankings · Real Player Data</p>
          <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
            Global Leaderboards & Cups
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-[#12141b] p-1">
          {['All', 'Apex', 'Platinum', 'Gold', 'Silver', 'Bronze'].map((lg) => (
            <button
              key={lg}
              onClick={() => setLeagueFilter(lg)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                leagueFilter === lg ? 'bg-[#ff1e3c] text-white' : 'text-zinc-400 hover:text-white'
              }`}
            >
              {lg}
            </button>
          ))}
        </div>
      </div>

      {/* Leaderboard Table */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-white/10 bg-[#0d0f15]">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead>
            <tr className="border-b border-white/10 text-xs font-medium text-zinc-400">
              <th className="px-5 py-3.5">Rank</th>
              <th className="px-5 py-3.5">Competitor</th>
              <th className="px-5 py-3.5">League</th>
              <th className="px-5 py-3.5 text-right">Wins / Losses</th>
              <th className="px-5 py-3.5 text-right">Streak</th>
              <th className="px-5 py-3.5 text-right">Total XP</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-xs text-zinc-400">
                  <Loader2 className="mx-auto mb-2 h-5 w-5 animate-spin text-[#ff1e3c]" />
                  Loading rankings…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-5 py-10 text-center text-xs text-zinc-500">
                  {profile
                    ? 'No competitors in this league yet. Complete a battle to claim the top spot.'
                    : 'Sign in with Google to view live rankings and climb the board.'}
                </td>
              </tr>
            ) : (
              filtered.map((entry, idx) => {
                const isMe = profile?.uid === entry.uid;
                return (
                  <tr
                    key={entry.uid}
                    className={`transition-colors ${
                      isMe ? 'bg-[#ff1e3c]/10' : 'hover:bg-white/[0.03]'
                    }`}
                  >
                    <td className="font-mono-tabular px-5 py-3.5 text-sm font-bold text-white">
                      #{idx + 1}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-white">
                        {entry.displayName} {isMe ? '(You)' : ''}
                      </p>
                      <p className="text-xs text-zinc-500">
                        @{entry.handle} · Lv.{entry.level} · {entry.preferredLanguage}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-xs text-zinc-300">{entry.league}</td>
                    <td className="font-mono-tabular px-5 py-3.5 text-right text-xs text-zinc-300">
                      {entry.wins}W / {entry.losses}L
                    </td>
                    <td className="font-mono-tabular px-5 py-3.5 text-right text-xs text-zinc-300">
                      {entry.streak}
                    </td>
                    <td className="font-mono-tabular px-5 py-3.5 text-right font-semibold text-white">
                      {entry.xp.toLocaleString()}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Weekly Tournaments */}
      <div className="mt-10">
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-[#ff1e3c]" />
          <h2 className="font-display text-2xl font-bold text-white">Weekly Arena Tournaments</h2>
        </div>
        <div className="mt-4 grid gap-4 md:grid-cols-3">
          {TOURNAMENTS.map((t) => {
            const joined = joinedTournamentIds.includes(t.id);
            return (
              <div
                key={t.id}
                className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d0f15] p-5"
              >
                <div>
                  <p className="text-xs text-zinc-400">
                    {t.language} · {t.windowLabel}
                  </p>
                  <h3 className="font-display mt-1 text-2xl font-bold text-white">{t.title}</h3>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-zinc-300">
                    <Award className="h-3.5 w-3.5 text-[#ff1e3c]" />
                    {t.prizeBadge}
                  </p>
                  <p className="mt-1 text-xs text-zinc-500">{t.entryRequirement}</p>
                </div>
                <button
                  onClick={() => handleJoinTournament(t.id)}
                  disabled={joined || joiningId === t.id}
                  className={`mt-5 flex w-full items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-semibold transition-colors ${
                    joined
                      ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                      : 'bg-[#ff1e3c] text-white hover:bg-[#e11834]'
                  }`}
                >
                  {joiningId === t.id ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : joined ? (
                    <>
                      <Check className="h-3.5 w-3.5" /> Registered
                    </>
                  ) : (
                    'Register for Cup'
                  )}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
