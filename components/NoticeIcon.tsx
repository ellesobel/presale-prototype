/**
 * The nine sale-tip illustrations, redrawn as inline SVG.
 *
 * Inline rather than bitmap so they stay crisp and carry no network cost. They
 * follow the house style of the originals: flat blue and white shapes on the
 * dark page, with a couple of short blue and white dashes floating around each
 * one.
 */

import type { NoticeIconName } from "../config/prototypeConfig";

const BLUE = "#026CDF";
const WHITE = "#ffffff";
const INK = "#121212";

interface NoticeIconProps {
  icon: NoticeIconName;
}

export default function NoticeIcon({ icon }: NoticeIconProps) {
  return (
    <svg
      className="notice-icon"
      viewBox="0 0 80 64"
      width="80"
      height="64"
      role="presentation"
      focusable="false"
      aria-hidden="true"
    >
      {ICONS[icon]}
    </svg>
  );
}

/** A short floating dash, the accent every illustration carries. */
const Dash = ({ x, y, w = 12, c = BLUE }: { x: number; y: number; w?: number; c?: string }) => (
  <rect x={x} y={y} width={w} height="3" fill={c} />
);

const ICONS: Record<NoticeIconName, React.ReactNode> = {
  /** An ID card with a person on it. */
  account: (
    <g>
      <Dash x={4} y={6} w={14} />
      <rect x="22" y="12" width="44" height="30" rx="2" fill={WHITE} />
      <rect x="22" y="12" width="44" height="6" fill={BLUE} />
      <rect x="40" y="24" width="20" height="3" fill={BLUE} />
      <rect x="40" y="30" width="16" height="3" fill={BLUE} opacity="0.6" />
      <circle cx="22" cy="28" r="7" fill={BLUE} />
      <path d="M8 52 Q8 38 22 38 Q36 38 36 52 Z" fill={BLUE} />
      <Dash x={6} y={56} w={22} c={WHITE} />
      <Dash x={50} y={56} w={22} c={WHITE} />
    </g>
  ),

  /** A shield with a tick — the verification code. */
  phone: (
    <g>
      <Dash x={46} y={8} w={18} />
      <path d="M26 12 L44 8 L62 12 V32 Q62 48 44 56 Q26 48 26 32 Z" fill={WHITE} />
      <path d="M31 16 L44 13 L57 16 V32 Q57 44 44 50 Q31 44 31 32 Z" fill={BLUE} />
      <path d="M37 31 L42 37 L52 25" stroke={INK} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <Dash x={8} y={52} w={14} c={WHITE} />
      <Dash x={14} y={58} w={12} />
    </g>
  ),

  /** A wallet with cards tucked in. */
  checkout: (
    <g>
      <Dash x={60} y={6} w={14} />
      <rect x="30" y="8" width="30" height="18" rx="2" fill={BLUE} transform="rotate(-14 45 17)" />
      <rect x="36" y="12" width="14" height="3" fill={WHITE} transform="rotate(-14 45 17)" />
      <rect x="22" y="22" width="44" height="30" rx="3" fill={BLUE} />
      <rect x="22" y="22" width="44" height="7" rx="3" fill={WHITE} />
      <rect x="50" y="34" width="16" height="10" rx="2" fill={WHITE} />
      <circle cx="55" cy="39" r="2" fill={BLUE} />
      <Dash x={6} y={56} w={18} c={WHITE} />
    </g>
  ),

  /** One phone, with the ticket "t" badge. */
  device: (
    <g>
      <Dash x={4} y={10} w={14} />
      <rect x="22" y="6" width="26" height="46" rx="4" fill={WHITE} transform="rotate(-10 35 29)" />
      <g transform="rotate(-10 35 29)">
        {[0, 1, 2].map((r) =>
          [0, 1, 2].map((c) => (
            <rect key={`${r}${c}`} x={27 + c * 6} y={12 + r * 6} width="4" height="4" fill={BLUE} />
          ))
        )}
      </g>
      <Dash x={52} y={22} w={12} c={WHITE} />
      <rect x="38" y="38" width="20" height="20" rx="3" fill={BLUE} />
      <path d="M44 43h8M48 43v9a2 2 0 0 0 2 2h2" stroke={WHITE} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    </g>
  ),

  /** Two overlapping phones/windows — the extra tab. */
  tabs: (
    <g>
      <rect x="26" y="8" width="38" height="26" rx="3" fill={BLUE} transform="rotate(-18 45 21)" />
      <rect x="31" y="13" width="28" height="16" rx="1" fill="none" stroke={WHITE} strokeWidth="2" transform="rotate(-18 45 21)" />
      <rect x="14" y="20" width="26" height="38" rx="4" fill={WHITE} transform="rotate(-24 27 39)" />
      <rect x="19" y="26" width="16" height="22" fill={BLUE} opacity="0.35" transform="rotate(-24 27 39)" />
      <Dash x={50} y={36} w={18} c={WHITE} />
      <Dash x={2} y={56} w={22} />
    </g>
  ),

  /** A padlock and a key. */
  bot: (
    <g>
      <Dash x={60} y={6} w={14} c={WHITE} />
      <path d="M22 26v-8a10 10 0 0 1 20 0v8" stroke={BLUE} strokeWidth="5" fill="none" />
      <rect x="14" y="24" width="34" height="30" rx="3" fill={WHITE} />
      <rect x="14" y="24" width="10" height="30" fill={BLUE} opacity="0.25" />
      <circle cx="33" cy="36" r="4" fill={BLUE} />
      <rect x="31" y="38" width="4" height="8" fill={BLUE} />
      <circle cx="56" cy="22" r="6" fill="none" stroke={BLUE} strokeWidth="3.5" />
      <path d="M54 28 L46 52 M48 46 l5 2 M50 41 l4 1.5" stroke={BLUE} strokeWidth="3.5" strokeLinecap="round" />
      <Dash x={4} y={58} w={12} />
    </g>
  ),

  /** Two people, one ahead of the other. */
  spot: (
    <g>
      <Dash x={6} y={12} w={12} c={WHITE} />
      <circle cx="34" cy="14" r="7" fill={BLUE} />
      <path d="M20 40 Q20 24 34 24 Q48 24 48 40 Z" fill={BLUE} />
      <circle cx="50" cy="20" r="7" fill={WHITE} />
      <path d="M36 50 Q36 30 50 30 Q64 30 64 50 Z" fill={WHITE} />
      <rect x="18" y="34" width="22" height="22" fill={BLUE} transform="rotate(-8 29 45)" />
      <path d="M60 6 l4 -4 M64 10 l5 -2 M56 4 l1 -4" stroke={BLUE} strokeWidth="2" strokeLinecap="round" />
      <Dash x={64} y={46} w={12} />
    </g>
  ),

  /** A desk calendar with dates dotted in. */
  dates: (
    <g>
      <Dash x={6} y={4} w={30} c={WHITE} />
      <rect x="14" y="12" width="48" height="36" rx="2" fill={WHITE} />
      <rect x="14" y="12" width="48" height="8" fill={BLUE} />
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3, 4].map((c) => (
          <circle key={`${r}${c}`} cx={21 + c * 8.5} cy={27 + r * 7} r="2.6" fill={r === 1 && c === 2 ? BLUE : INK} />
        ))
      )}
      <path d="M58 48 L66 54 L72 54" stroke={BLUE} strokeWidth="3" fill="none" />
      <Dash x={50} y={58} w={24} />
    </g>
  ),

  /** A clock — the allotted time to buy. */
  browse: (
    <g>
      <Dash x={6} y={8} w={18} c={WHITE} />
      <circle cx="38" cy="34" r="20" fill={BLUE} />
      <circle cx="40" cy="32" r="17" fill={INK} opacity="0.35" />
      <circle cx="40" cy="32" r="15" fill={BLUE} stroke={WHITE} strokeWidth="2" />
      <path d="M40 22 V32 L47 37" stroke={WHITE} strokeWidth="3" fill="none" strokeLinecap="round" />
      {[0, 1, 2, 3, 4].map((i) => {
        const a = (-70 + i * 30) * (Math.PI / 180);
        return <circle key={i} cx={40 + Math.cos(a) * 25} cy={32 + Math.sin(a) * 25} r="1.6" fill={WHITE} />;
      })}
      <Dash x={52} y={54} w={16} />
    </g>
  ),
};
