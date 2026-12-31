import { useState } from 'react';
import { Check, Loader2, LogOut, ShieldCheck } from 'lucide-react';
import { SUPPORTED_LANGUAGES } from '../data/arenaData.ts';
import type {
  PrivateUserPrefs,
  PublicProfile,
  RoastIntensity,
  SupportedLanguageCode,
} from '../types/arena.ts';
import {
  updatePrivatePreferences,
  updateProfilePreferences,
} from '../lib/firestoreService.ts';

interface SettingsViewProps {
  profile: PublicProfile | null;
  privatePrefs: PrivateUserPrefs | null;
  onUpdated: (profile: Partial<PublicProfile>, priv: Partial<PrivateUserPrefs>) => void;
  onSignOut: () => void;
  onRequireAuth: () => void;
}

export function SettingsView({
  profile,
  privatePrefs,
  onUpdated,
  onSignOut,
  onRequireAuth,
}: SettingsViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [handle, setHandle] = useState(profile?.handle || '');
  const [language, setLanguage] = useState<SupportedLanguageCode>(
    profile?.preferredLanguage || 'hinglish'
  );
  const [intensity, setIntensity] = useState<RoastIntensity>(
    profile?.roastIntensity || 'spicy'
  );
  const [soundEnabled, setSoundEnabled] = useState(privatePrefs?.soundEnabled ?? true);
  const [autoSpeak, setAutoSpeak] = useState(privatePrefs?.autoSpeak ?? true);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!profile) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-display text-4xl font-extrabold text-white">Arena Settings</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Sign in to save your preferred language, roast intensity, and audio settings.
        </p>
        <button
          onClick={onRequireAuth}
          className="mt-6 rounded-xl bg-[#ff1e3c] px-6 py-3 text-sm font-semibold text-white hover:bg-[#e11834]"
        >
          Sign In with Google
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    setSavedNotice(false);
    try {
      const cleanHandle = handle.trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_').slice(0, 32);
      await Promise.all([
        updateProfilePreferences(profile.uid, {
          displayName: displayName.trim() || profile.displayName,
          handle: cleanHandle || profile.handle,
          preferredLanguage: language,
          roastIntensity: intensity,
        }),
        updatePrivatePreferences(profile.uid, {
          soundEnabled,
          autoSpeak,
        }),
      ]);
      onUpdated(
        {
          displayName: displayName.trim() || profile.displayName,
          handle: cleanHandle || profile.handle,
          preferredLanguage: language,
          roastIntensity: intensity,
        },
        { soundEnabled, autoSpeak }
      );
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-6 md:px-8">
      <div className="border-b border-white/10 pb-5">
        <p className="text-xs font-medium text-zinc-400">Preferences & Safety</p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-white md:text-4xl">
          Arena Settings
        </h1>
      </div>

      <form onSubmit={handleSave} className="mt-6 space-y-6 rounded-2xl border border-white/10 bg-[#0d0f15] p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs text-zinc-400">Display Name</label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              maxLength={60}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#141720] px-3 text-sm text-white outline-none focus:border-[#ff1e3c]"
            />
          </div>
          <div>
            <label className="text-xs text-zinc-400">Arena Handle</label>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value)}
              maxLength={32}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#141720] px-3 text-sm text-white outline-none focus:border-[#ff1e3c]"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="text-xs text-zinc-400">Default Battle Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as SupportedLanguageCode)}
              className="mt-1.5 h-10 w-full rounded-lg border border-white/10 bg-[#141720] px-3 text-sm text-white outline-none focus:border-[#ff1e3c]"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label} ({l.nativeLabel})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-xs text-zinc-400">Default Roast Intensity</label>
            <div className="mt-1.5 grid grid-cols-3 gap-1 rounded-lg bg-[#141720] p-1">
              {(['playful', 'spicy', 'savage'] as RoastIntensity[]).map((lvl) => (
                <button
                  type="button"
                  key={lvl}
                  onClick={() => setIntensity(lvl)}
                  className={`rounded-md py-1.5 text-xs font-medium capitalize ${
                    intensity === lvl ? 'bg-[#ff1e3c] text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-5">
          <label className="flex items-center justify-between text-sm text-zinc-200">
            <span>Arena sound effects</span>
            <input
              type="checkbox"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
              className="h-4 w-4 accent-[#ff1e3c]"
            />
          </label>
          <label className="flex items-center justify-between text-sm text-zinc-200">
            <span>Auto-play AI character voice replies</span>
            <input
              type="checkbox"
              checked={autoSpeak}
              onChange={(e) => setAutoSpeak(e.target.checked)}
              className="h-4 w-4 accent-[#ff1e3c]"
            />
          </label>
        </div>

        <div className="flex items-start gap-3 rounded-xl border border-white/10 bg-[#141720] p-4 text-xs text-zinc-300">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          <p>
            Safety moderation runs separately from comedy scoring. Threats, doxxing, hate speech, and targeted harassment are blocked across all languages without censoring witty banter.
          </p>
        </div>

        {errorMsg && <p className="text-xs text-red-400">{errorMsg}</p>}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
          <button
            type="button"
            onClick={onSignOut}
            className="flex items-center gap-1.5 rounded-lg border border-white/15 px-4 py-2.5 text-xs text-zinc-300 hover:bg-white/10"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign Out
          </button>

          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-lg bg-[#ff1e3c] px-6 py-2.5 text-xs font-semibold text-white hover:bg-[#e11834] disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : savedNotice ? (
              <Check className="h-3.5 w-3.5" />
            ) : null}
            {savedNotice ? 'Saved' : 'Save Preferences'}
          </button>
        </div>
      </form>
    </div>
  );
}
