import { useState } from 'react';
import type { AICharacter } from '../types/arena.ts';

interface CharacterAvatarProps {
  character: AICharacter;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: 'h-10 w-10',
  md: 'h-14 w-14',
  lg: 'h-24 w-24',
  xl: 'h-40 w-40 md:h-48 md:w-48',
};

function EmblemArt({ character }: { character: AICharacter }) {
  if (character.emblemType === 'desi_dost') {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#231b0e] via-[#13110d] to-[#08080a]">
        <svg viewBox="0 0 120 120" className="h-3/4 w-3/4" aria-hidden="true">
          <defs>
            <linearGradient id="ddGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b45309" />
            </linearGradient>
          </defs>
          <polygon points="60,12 104,36 104,84 60,108 16,84 16,36" fill="none" stroke="url(#ddGrad)" strokeWidth="2.5" opacity="0.85" />
          <path d="M38 48 h44 v26 c0 12-10 18-22 18 s-22-6-22-18 Z" fill="rgba(245,158,11,0.14)" stroke="#fbbf24" strokeWidth="2.5" />
          <path d="M82 54 h7 a8 8 0 0 1 0 16 h-7" fill="none" stroke="#fbbf24" strokeWidth="2.5" />
          <path d="M50 38 q4-7 0-12 M62 36 q4-7 0-12 M72 38 q4-7 0-12" fill="none" stroke="#fde68a" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        </svg>
      </div>
    );
  }

  if (character.emblemType === 'dank_memer') {
    return (
      <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1f102b] via-[#110d17] to-[#08080a]">
        <svg viewBox="0 0 120 120" className="h-3/4 w-3/4" aria-hidden="true">
          <rect x="18" y="18" width="84" height="84" rx="14" fill="none" stroke="#a855f7" strokeWidth="2.5" opacity="0.8" />
          <path d="M32 48 l20 6 l-20 6 M88 48 l-20 6 l20 6" fill="none" stroke="#e9d5ff" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M40 80 q20-10 40 0" fill="none" stroke="#c084fc" strokeWidth="3" strokeLinecap="round" />
          <line x1="26" y1="30" x2="94" y2="30" stroke="#a855f7" strokeWidth="1.5" opacity="0.4" />
          <line x1="26" y1="90" x2="94" y2="90" stroke="#a855f7" strokeWidth="1.5" opacity="0.4" />
        </svg>
      </div>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1f2127] via-[#0e0f12] to-[#050506]">
      <svg viewBox="0 0 120 120" className="h-3/4 w-3/4" aria-hidden="true">
        <circle cx="60" cy="60" r="42" fill="none" stroke="#e4e4e7" strokeWidth="1.8" opacity="0.55" />
        <circle cx="60" cy="60" r="24" fill="none" stroke="#ff1e3c" strokeWidth="2" opacity="0.85" />
        <line x1="60" y1="8" x2="60" y2="112" stroke="#f4f4f5" strokeWidth="1.5" opacity="0.4" />
        <line x1="8" y1="60" x2="112" y2="60" stroke="#f4f4f5" strokeWidth="1.5" opacity="0.4" />
        <circle cx="60" cy="60" r="4" fill="#ff1e3c" />
      </svg>
    </div>
  );
}

export function CharacterAvatar({ character, size = 'md', className = '' }: CharacterAvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-lg bg-[#111319] ${SIZE_MAP[size]} ${className}`}
    >
      {character.imageUrl && !imgFailed ? (
        <>
          <img
            src={character.imageUrl}
            alt={character.name}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="h-full w-full object-cover object-top"
          />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
        </>
      ) : (
        <EmblemArt character={character} />
      )}
    </div>
  );
}
