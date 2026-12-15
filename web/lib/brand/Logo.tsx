// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/brand/Logo.tsx: Amara's logo. The mark (two green arcs and two gold
 * dots) and the name, "Am" in ivory or emerald and "ara" in gold, in
 * Playfair.
 *
 * Why: Anthony, 2026-12-15: "get the Amara complete logo and use it
 * cleanly ... The name of this app is also Amara." Drawn exactly as Amara
 * draws it (Amara index.html, .logo-mark and .logo-name; public/
 * logo-mark.svg), so the two products are one brand.
 *
 * Never: redraw or recolour the mark; stretch it; write the name in another
 * typeface.
 */
import styles from './brand.module.css'

// 1. The mark alone, at any size. Decorative unless given a label.
export function LogoMark({ size = 34, label }: { size?: number; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <path d="M8 32 C8 18, 20 8, 34 10" stroke="#4A9E6A" strokeWidth="2.5" strokeLinecap="round" />
      <path
        d="M14 34 C14 22, 22 14, 34 16"
        stroke="#4A9E6A"
        strokeWidth="1.5"
        strokeLinecap="round"
        opacity="0.5"
      />
      <circle cx="34" cy="10" r="3.5" fill="#C9A84C" />
      <circle cx="34" cy="16" r="2" fill="#C9A84C" opacity="0.4" />
    </svg>
  )
}

// 2. The whole logo: mark and name. "light" sits on a dark ground.
type Props = { size?: number; tone?: 'light' | 'dark'; className?: string }
export function Logo({ size = 34, tone = 'light', className }: Props) {
  return (
    <span className={`${styles.logo} ${className ?? ''}`} role="img" aria-label="Amara">
      <LogoMark size={size} />
      <span
        className={`${styles.name} ${tone === 'dark' ? styles.onLight : ''}`}
        style={{ fontSize: Math.round(size * 0.66) }}
        aria-hidden="true"
      >
        Am<em>ara</em>
      </span>
    </span>
  )
}
