import { useState } from 'react';
import { motion } from 'framer-motion';
import { Check, Copy, Download, Flag, RotateCcw, ShieldAlert, Trophy, X } from 'lucide-react';
import type { BattleMode, BattleVerdict } from '../types/arena.ts';

interface BattleVerdictModalProps {
  verdict: BattleVerdict;
  playerName: string;
  opponentName: string;
  mode: BattleMode;
  language: string;
  onRematch: () => void;
  onClose: () => void;
  onReport?: (reason: string) => void;
  saving?: boolean;
}

const AXES: Array<{ key: keyof BattleVerdict['breakdown']; label: string; weight: string }> = [
  { key: 'creativity', label: 'Creativity', weight: '25%' },
  { key: 'humour', label: 'Humour', weight: '25%' },
  { key: 'originality', label: 'Originality', weight: '20%' },
  { key: 'timing', label: 'Timing & Relevance', weight: '15%' },
  { key: 'delivery', label: 'Delivery', weight: '15%' },
];

export function BattleVerdictModal({
  verdict,
  playerName,
  opponentName,
  mode,
  language,
  onRematch,
  onClose,
  onReport,
  saving,
}: BattleVerdictModalProps) {
  const [copied, setCopied] = useState(false);
  const [reported, setReported] = useState(false);

  const isWin = verdict.winner === 'player';
  const isDraw = verdict.winner === 'draw';
  const headline = isWin ? 'Victory' : isDraw ? 'Split Draw' : 'Defeated';
  const accentText = isWin ? 'text-emerald-400' : isDraw ? 'text-amber-400' : 'text-[#ff1e3c]';

  const shareText = `RAGE ARENA · ${headline.toUpperCase()} (${verdict.playerScore} - ${verdict.opponentScore})\n${playerName} vs ${opponentName} · ${language}\nBest comeback: "${verdict.bestComeback}"\n+${verdict.xpEarned} XP`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownloadCard = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 600;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#070709';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const grad = ctx.createLinearGradient(0, 0, 1080, 600);
    grad.addColorStop(0, 'rgba(255,30,60,0.22)');
    grad.addColorStop(0.5, 'rgba(15,16,20,0)');
    grad.addColorStop(1, 'rgba(255,30,60,0.12)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#ff1e3c';
    ctx.lineWidth = 4;
    ctx.strokeRect(36, 36, 1008, 528);

    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 22px system-ui, sans-serif';
    ctx.fillText(`RAGE ARENA  ·  ${mode.replace('_', ' ').toUpperCase()}  ·  ${language.toUpperCase()}`, 76, 98);

    ctx.fillStyle = isWin ? '#34d399' : isDraw ? '#fbbf24' : '#ff1e3c';
    ctx.font = '800 84px system-ui, sans-serif';
    ctx.fillText(headline.toUpperCase(), 76, 198);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 42px system-ui, sans-serif';
    ctx.fillText(`${playerName}  ${verdict.playerScore}  —  ${verdict.opponentScore}  ${opponentName}`, 76, 274);

    ctx.fillStyle = '#d4d4d8';
    ctx.font = '500 24px system-ui, sans-serif';
    const comeback = verdict.bestComeback.slice(0, 95);
    ctx.fillText(`Best Comeback: "${comeback}${verdict.bestComeback.length > 95 ? '…' : ''}"`, 76, 360);

    ctx.fillStyle = '#ff1e3c';
    ctx.font = '700 32px system-ui, sans-serif';
    ctx.fillText(`+${verdict.xpEarned} XP EARNED`, 76, 488);

    ctx.fillStyle = '#71717a';
    ctx.font = '500 20px system-ui, sans-serif';
    ctx.fillText('TALK. ROAST. COMPETE. DOMINATE.', 650, 488);

    const link = document.createElement('a');
    link.download = `rage-arena-result-${Date.now()}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-white/10 bg-[#0d0e13] p-6 shadow-2xl md:p-8"
      >
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <p className="text-xs font-medium tracking-wide text-zinc-400">
              Official Verdict · {mode.replace(/_/g, ' ')} · {language}
            </p>
            <div className="mt-1 flex items-center gap-3">
              <Trophy className={`h-7 w-7 ${accentText}`} aria-hidden="true" />
              <h2 className={`font-display text-4xl font-extrabold tracking-tight md:text-5xl ${accentText}`}>
                {headline}
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close verdict"
            className="rounded-lg p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Score Header */}
        <div className="mt-6 grid grid-cols-3 items-center gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="truncate text-xs text-zinc-400">{playerName}</p>
            <p className="font-mono-tabular mt-1 text-4xl font-bold text-white">{verdict.playerScore}</p>
          </div>
          <div className="text-center">
            <p className="text-xs text-zinc-500">XP Awarded</p>
            <p className="font-mono-tabular mt-1 text-xl font-semibold text-[#ff1e3c]">
              +{verdict.xpEarned} XP
            </p>
            {saving && <p className="mt-1 text-[11px] text-zinc-500">Saving match…</p>}
          </div>
          <div className="text-right">
            <p className="truncate text-xs text-zinc-400">{opponentName}</p>
            <p className="font-mono-tabular mt-1 text-4xl font-bold text-zinc-300">{verdict.opponentScore}</p>
          </div>
        </div>

        {/* 5-Axis Scoring Breakdown */}
        <div className="mt-6 space-y-3.5">
          <div className="flex items-center justify-between text-xs text-zinc-400">
            <span>Judging Breakdown</span>
            <span>You vs Opponent</span>
          </div>
          {AXES.map((axis) => {
            const pVal = verdict.breakdown[axis.key];
            const oVal = verdict.opponentBreakdown[axis.key];
            return (
              <div key={axis.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-zinc-200">
                    {axis.label} <span className="text-zinc-500">· {axis.weight}</span>
                  </span>
                  <span className="font-mono-tabular text-zinc-300">
                    <span className="font-semibold text-white">{pVal}</span> / {oVal}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-[#ff1e3c] transition-all duration-500"
                      style={{ width: `${pVal}%` }}
                    />
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-zinc-400 transition-all duration-500"
                      style={{ width: `${oVal}%` }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Highlights */}
        <div className="mt-6 space-y-4 border-t border-white/10 pt-5 text-sm">
          <div>
            <p className="text-xs font-medium text-zinc-400">Best Comeback</p>
            <p className="mt-1 text-zinc-100">“{verdict.bestComeback}”</p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-400">Funniest Moment</p>
            <p className="mt-1 text-zinc-200">{verdict.funniestMoment}</p>
          </div>
          <div>
            <p className="text-xs font-medium text-zinc-400">Match Summary</p>
            <p className="mt-1 leading-relaxed text-zinc-300">{verdict.summary}</p>
          </div>
          {verdict.improvements.length > 0 && (
            <div>
              <p className="text-xs font-medium text-zinc-400">How to Level Up Next Duel</p>
              <ul className="mt-1.5 space-y-1 text-xs text-zinc-300">
                {verdict.improvements.map((tip, i) => (
                  <li key={i}>• {tip}</li>
                ))}
              </ul>
            </div>
          )}
          {verdict.safetyFlag && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200">
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
              <span>Safety Note: {verdict.safetyNote}</span>
            </div>
          )}
        </div>

        {/* Actions */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? 'Copied' : 'Copy Card'}
            </button>
            <button
              onClick={handleDownloadCard}
              className="flex items-center gap-1.5 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              Save Image
            </button>
            {onReport && (
              <button
                onClick={() => {
                  onReport('Verdict or battle safety concern');
                  setReported(true);
                }}
                disabled={reported}
                className="flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-200 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Flag className="h-3.5 w-3.5" />
                {reported ? 'Reported' : 'Report'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              onClick={onClose}
              className="rounded-lg border border-white/15 px-4 py-2.5 text-xs font-medium text-zinc-200 transition-colors hover:bg-white/10 whitespace-nowrap shrink-0"
            >
              Arena Home
            </button>
            <button
              onClick={onRematch}
              className="flex items-center gap-1.5 rounded-lg bg-[#ff1e3c] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#e11834] whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Rematch
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
