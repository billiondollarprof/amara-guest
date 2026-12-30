// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/Monogram.tsx: the venue's first letter in a double gold ring with four
 * small diamonds, from Anthony's TV design (TV-APP.md section 6,
 * tv-design/2-brand.webp). Drawn, so it is sharp on a 4K TV.
 *
 * Never: speak to a screen reader; the venue's name is always beside it.
 */
// The Palm Court is P: half the hotels in a town start with The.
const initial = (venue: string) =>
  venue
    .trim()
    .replace(/^the\s+(?=\S)/i, '')
    .charAt(0)
    .toUpperCase()

// sign: a drawing on a 24 by 24 square, in the letter's place (the Wi-Fi seal).
export function Monogram({
  venue = '',
  sign,
  className,
}: {
  venue?: string
  sign?: string
  className?: string
}) {
  const gold = '#d9bd6a'
  const points = [
    [60, 4],
    [116, 60],
    [60, 116],
    [4, 60],
  ]
  return (
    <svg className={className} viewBox="0 0 120 120" aria-hidden="true">
      <circle cx="60" cy="60" r="56" fill="none" stroke={gold} strokeWidth="1.3" />
      <circle cx="60" cy="60" r="50" fill="none" stroke={gold} strokeWidth="0.7" opacity="0.7" />
      {points.map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y! - 4}l4 4-4 4-4-4z`} fill="#f0d98c" />
      ))}
      {sign ? (
        <path
          d={sign}
          transform="translate(33 32) scale(2.25)"
          fill="none"
          stroke="#f3dd93"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
      ) : (
        <>
          <text
            x="60"
            y="76"
            textAnchor="middle"
            fontSize="54"
            fontWeight="600"
            fill="#f3dd93"
            style={{ fontFamily: 'var(--tv-serif), serif' }}
          >
            {initial(venue)}
          </text>
          <path d="M42 90h13M65 90h13" stroke={gold} strokeWidth="0.9" />
          <path d="M60 87.4l2.6 2.6-2.6 2.6-2.6-2.6z" fill="#f0d98c" />
        </>
      )}
    </svg>
  )
}
