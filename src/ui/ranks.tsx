/**
 * Rank emblems. Each one is a maker's mark punched into a hex plate, showing the metal at that
 * stage of the forge: rough ore, a poured ingot, a twisted wrought bar, a bar under the hammer,
 * a blade with temper colours, a folded Damascus blade, and meteoric iron with its crystal lattice.
 * Past the forge it goes to the sky: a faceted star of metal, a flaring nova, a neutron star with
 * its beams, a singularity, and then Starforge, an anvil under a star, numbered forever.
 * Drawn here, no images, so they stay sharp at any size and look the same in both themes.
 */
import { useId } from 'react';
import type { RankKey } from '../lib/rank';

const HEX = 'M32 2.5 L57.5 17.25 V46.75 L32 61.5 L6.5 46.75 V17.25 Z';
const HEX_IN = 'M32 7.5 L53 19.6 V44.4 L32 56.5 L11 44.4 V19.6 Z';

/** Rank colour as readable text in either theme (mixed toward the ink colour). */
export function rankText(rank: RankKey): string {
  return `color-mix(in srgb, ${RANK_COLOR[rank]} 62%, rgb(var(--ink)))`;
}

/** Ring colour per rank: the metal you're working at that stage. */
export const RANK_COLOR: Record<RankKey, string> = {
  ore: '#9A7B63',
  ingot: '#AEB7C0',
  wrought: '#7F8A93',
  forged: '#FF6A2B',
  tempered: '#C99A4A',
  damascus: '#C9D1D8',
  meteoric: '#FFCF33',
  starmetal: '#8FD3F5',
  nova: '#FF8FB1',
  neutron: '#B39DFF',
  singularity: '#E4E8EE',
  starforge: '#FF6A2B',
};

/** `level` is Starforge's number, written on the plate when the emblem is big enough to read it. */
export function RankEmblem({ rank, level = 0, size = 40, className }: { rank: RankKey; level?: number; size?: number; className?: string }) {
  const id = useId().replace(/:/g, '');
  const c = RANK_COLOR[rank];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}p`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#2A2622" />
          <stop offset="1" stopColor="#14120F" />
        </linearGradient>
        <clipPath id={`${id}c`}>
          <path d={HEX_IN} />
        </clipPath>
      </defs>
      <path d={HEX} fill={`url(#${id}p)`} stroke={c} strokeWidth="2.5" strokeLinejoin="round" />
      <path d={HEX_IN} fill="none" stroke={c} strokeOpacity="0.28" strokeWidth="1" />
      <g clipPath={`url(#${id}c)`}>{art(rank, id)}</g>
      {rank === 'starforge' && level > 0 && size >= 56 && (
        <text x="32" y="53.2" textAnchor="middle" fontSize={level > 99 ? 6.5 : 8} fontWeight="800" fill="#FFE2C7" fontFamily="Geist Variable, system-ui, sans-serif">
          {level}
        </text>
      )}
    </svg>
  );
}

function art(rank: RankKey, id: string) {
  switch (rank) {
    case 'ore':
      return (
        <g>
          <path d="M18 41 L15.5 31 L22 22.5 L33 19 L44 23.5 L48 33.5 L42.5 42.5 L29 45.5 Z" fill="#5E4C40" />
          <path d="M22 22.5 L33 19 L44 23.5 L36 27 L26 27.5 Z" fill="#7A6352" />
          <path d="M15.5 31 L22 22.5 L26 27.5 L21 35 Z" fill="#6B5647" />
          <circle cx="30" cy="34" r="2.2" fill="#D9853B" />
          <circle cx="38.5" cy="31" r="1.4" fill="#E9A15A" />
          <circle cx="25" cy="39.5" r="1.2" fill="#C9772F" />
          <circle cx="41" cy="38" r="1.1" fill="#B9B2AA" />
        </g>
      );
    case 'ingot':
      return (
        <g>
          <path d="M23 24 H41 L45 30 H19 Z" fill="#DCE2E7" />
          <path d="M19 30 H45 L49 42 H15 Z" fill="#98A2AB" />
          <path d="M45 30 L49 42 L45 42 L42.5 31 Z" fill="#7C858D" />
          <path d="M26 35.5 H38" stroke="#C4CBD1" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'wrought':
      return (
        <g>
          <rect x="11" y="27" width="42" height="11" rx="2" fill="#5D656C" />
          {[13, 19, 25, 31, 37, 43, 49].map((x) => (
            <path key={x} d={`M${x} 38 L${x + 5} 27`} stroke="#A7B0B7" strokeWidth="2.2" strokeLinecap="round" />
          ))}
          <rect x="11" y="27" width="42" height="11" rx="2" fill="none" stroke="#3E4449" strokeWidth="1" />
        </g>
      );
    case 'forged':
      return (
        <g>
          <defs>
            <linearGradient id={`${id}h`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#FFCF33" />
              <stop offset="0.55" stopColor="#FF6A2B" />
              <stop offset="1" stopColor="#B8320E" />
            </linearGradient>
          </defs>
          <rect x="12" y="38" width="40" height="7" rx="1.5" fill={`url(#${id}h)`} />
          <g transform="rotate(-28 32 26)">
            <rect x="22" y="17" width="20" height="9" rx="1.5" fill="#B9C1C8" />
            <rect x="30" y="26" width="4" height="15" rx="1" fill="#6E5A48" />
          </g>
          <path d="M23 35 L19 31 M41 35 L46 31.5 M32 34 L32 29.5 M27 33 L24.5 28" stroke="#FFCF33" strokeWidth="1.6" strokeLinecap="round" />
        </g>
      );
    case 'tempered':
      return (
        <g>
          <defs>
            <linearGradient id={`${id}t`} x1="0" y1="1" x2="1" y2="0">
              <stop offset="0" stopColor="#EBD08A" />
              <stop offset="0.3" stopColor="#C98B3E" />
              <stop offset="0.55" stopColor="#8E4F86" />
              <stop offset="0.8" stopColor="#3F6DB8" />
              <stop offset="1" stopColor="#6FA6D8" />
            </linearGradient>
          </defs>
          <path d="M17 47 L44 18 L49 15 L46 20.5 L20 50 Z" fill={`url(#${id}t)`} />
          <path d="M17 47 L44 18" stroke="#FFF3D6" strokeOpacity="0.55" strokeWidth="1" />
          <path d="M14 44 L23 53" stroke="#8B7355" strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'damascus':
      return (
        <g>
          <defs>
            <clipPath id={`${id}b`}>
              <rect x="13" y="21" width="38" height="23" rx="3" />
            </clipPath>
          </defs>
          <rect x="13" y="21" width="38" height="23" rx="3" fill="#8D97A1" />
          <g clipPath={`url(#${id}b)`} fill="none" strokeWidth="2.2">
            {[0, 1, 2, 3, 4, 5, 6, 7].map((n) => (
              <path key={n} d={`M8 ${18 + n * 4} C 16 ${14 + n * 4}, 22 ${24 + n * 4}, 32 ${19 + n * 4} S 46 ${13 + n * 4}, 56 ${20 + n * 4}`} stroke={n % 2 ? '#D9DFE4' : '#4E5761'} />
            ))}
          </g>
          <rect x="13" y="21" width="38" height="23" rx="3" fill="none" stroke="#2E2A27" strokeWidth="1" />
        </g>
      );
    case 'meteoric':
      return (
        <g>
          <defs>
            <radialGradient id={`${id}g`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#FFCF33" stopOpacity="0.32" />
              <stop offset="1" stopColor="#FFCF33" stopOpacity="0" />
            </radialGradient>
            <clipPath id={`${id}m`}>
              <circle cx="32" cy="32" r="15" />
            </clipPath>
          </defs>
          <circle cx="32" cy="32" r="22" fill={`url(#${id}g)`} />
          <circle cx="32" cy="32" r="15" fill="#2B2A2E" />
          <g clipPath={`url(#${id}m)`} stroke="#FFCF33" strokeWidth="1.1" strokeOpacity="0.9">
            {[-12, -6, 0, 6, 12].map((o) => (
              <g key={o}>
                <path d={`M10 ${32 + o} H54`} />
                <path d={`M10 ${32 + o} H54`} transform="rotate(60 32 32)" />
                <path d={`M10 ${32 + o} H54`} transform="rotate(-60 32 32)" />
              </g>
            ))}
          </g>
          <circle cx="32" cy="32" r="15" fill="none" stroke="#FFE38A" strokeWidth="1.4" />
        </g>
      );
    case 'starmetal':
      return (
        <g>
          <path d="M32 13 L36 28 L32 32 Z" fill="#E4F6FF" />
          <path d="M32 13 L28 28 L32 32 Z" fill="#9CCFE8" />
          <path d="M51 32 L36 28 L32 32 Z" fill="#C3E8FA" />
          <path d="M51 32 L36 36 L32 32 Z" fill="#6FA8C6" />
          <path d="M32 51 L36 36 L32 32 Z" fill="#82BBD8" />
          <path d="M32 51 L28 36 L32 32 Z" fill="#4F86A4" />
          <path d="M13 32 L28 36 L32 32 Z" fill="#7DB4D2" />
          <path d="M13 32 L28 28 L32 32 Z" fill="#B5DFF3" />
          <path d="M45 17.5 L46 20 L48.5 21 L46 22 L45 24.5 L44 22 L41.5 21 L44 20 Z" fill="#FFFFFF" fillOpacity="0.85" />
        </g>
      );
    case 'nova':
      return (
        <g>
          <defs>
            <radialGradient id={`${id}n`} cx="0.5" cy="0.5" r="0.5">
              <stop offset="0" stopColor="#FFFFFF" />
              <stop offset="0.25" stopColor="#FFD3E1" />
              <stop offset="0.6" stopColor="#FF8FB1" stopOpacity="0.55" />
              <stop offset="1" stopColor="#FF8FB1" stopOpacity="0" />
            </radialGradient>
          </defs>
          {[0, 45, 90, 135].map((a) => (
            <path key={a} d="M32 9 L33.4 32 L32 55 L30.6 32 Z" fill="#FFC2D4" fillOpacity={a % 90 ? 0.55 : 0.9} transform={`rotate(${a} 32 32)`} />
          ))}
          <circle cx="32" cy="32" r="15" fill={`url(#${id}n)`} />
          <circle cx="32" cy="32" r="4.2" fill="#FFFFFF" />
        </g>
      );
    case 'neutron':
      return (
        <g>
          <defs>
            <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#D9CCFF" stopOpacity="0" />
              <stop offset="0.5" stopColor="#E9E2FF" />
              <stop offset="1" stopColor="#D9CCFF" stopOpacity="0" />
            </linearGradient>
          </defs>
          <g transform="rotate(28 32 32)">
            <path d="M30.6 6 L33.4 6 L34.2 58 L29.8 58 Z" fill={`url(#${id}b)`} />
          </g>
          <ellipse cx="32" cy="32" rx="17" ry="6" fill="none" stroke="#B39DFF" strokeOpacity="0.75" strokeWidth="1.3" transform="rotate(-18 32 32)" />
          <circle cx="32" cy="32" r="6.5" fill="#B39DFF" />
          <circle cx="32" cy="32" r="3.6" fill="#F4F0FF" />
        </g>
      );
    case 'singularity':
      return (
        <g>
          <defs>
            <linearGradient id={`${id}a`} x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#FF9A3D" stopOpacity="0.15" />
              <stop offset="0.35" stopColor="#FFD9A8" />
              <stop offset="0.65" stopColor="#FFFFFF" />
              <stop offset="1" stopColor="#FF9A3D" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          <ellipse cx="32" cy="33" rx="21" ry="5.5" fill="none" stroke={`url(#${id}a)`} strokeWidth="3.2" />
          <circle cx="32" cy="32" r="10.5" fill="none" stroke="#FFE7C7" strokeWidth="1.6" />
          <circle cx="32" cy="32" r="9.4" fill="#050506" />
          <path d="M11 33 C 18 37.5, 46 37.5, 53 33" fill="none" stroke={`url(#${id}a)`} strokeWidth="3.2" />
        </g>
      );
    case 'starforge':
      return (
        <g>
          <defs>
            <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#FFE38A" />
              <stop offset="1" stopColor="#FF6A2B" />
            </linearGradient>
            <linearGradient id={`${id}v`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#C9D0D6" />
              <stop offset="1" stopColor="#6E767D" />
            </linearGradient>
          </defs>
          <path d="M32 10.5 L34.4 18.6 L42.5 21 L34.4 23.4 L32 31.5 L29.6 23.4 L21.5 21 L29.6 18.6 Z" fill={`url(#${id}s)`} />
          <path d="M14.5 31 H45 Q50.5 31 51.5 35 H44.5 V37 Q40.5 38.2 39.5 41.5 H44 V45.5 H21.5 V41.5 H26 Q25.2 38.4 21.5 37.4 V35.6 Q16.4 34.8 14.5 31 Z" fill={`url(#${id}v)`} />
          <path d="M14.5 31 H45" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="1" />
        </g>
      );
  }
}

/** The streak flame. Lit when today is counted, hollow while today is still to train. */
export function Flame({ size = 18, lit = true, className }: { size?: number; lit?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '');
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" className={className} aria-hidden>
      <defs>
        <linearGradient id={`${id}f`} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#FF5B1F" />
          <stop offset="1" stopColor="#FFCF33" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.5c.6 3.2 2.6 4.9 4.4 6.8 1.6 1.7 2.8 3.7 2.8 6.2A7.2 7.2 0 0 1 12 22.5a7.2 7.2 0 0 1-7.2-7c0-2.4 1-4.2 2.5-5.6.2 1.6.9 2.8 2.1 3.4-.4-3.9 1-7.6 2.6-10.8Z"
        fill={lit ? `url(#${id}f)` : 'none'}
        stroke={lit ? 'none' : 'currentColor'}
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      {lit && <path d="M12 13.5c.9 1.3 2.4 2.2 2.4 4a2.4 2.4 0 0 1-4.8 0c0-1 .5-1.8 1.1-2.4.3.6.7.9 1.1 1-.2-.9 0-1.8.2-2.6Z" fill="#FFF1B8" />}
    </svg>
  );
}
