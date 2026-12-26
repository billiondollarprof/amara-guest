// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/brand/Logo.tsx: the AmaraGuest logo. The mark (Amara's two arcs and
 * two gold dots on a deep green disc, inside a double gold ring, thick
 * outside and fine inside)
 * goes alone almost everywhere. Where the name is called
 * for, it sits under the mark, as wide as the mark: "Amara" in ivory or
 * emerald and "Guest" in gold, in Playfair, as one word.
 *
 * Why: Anthony, 2026-12-15: the app is called AmaraGuest, one word with a
 * capital G, and the mark is Amara's, upgraded to look "more crisp and
 * more premium": the arcs shade from deep emerald to mint, the top dot is
 * polished gold. Then the double gold ring made it a mark of its own,
 * "signatory: once you see the logo, you just remember Amara". The arcs
 * are Amara's (public/logo-mark.svg), so the family reads as one brand.
 *
 * The green disc is part of the mark (Anthony, 2026-12-16: "this logo, I
 * think it should always be on its green background. It makes it more
 * beautiful that way").
 *
 * Never: change the arcs' shape; stretch the mark; show it without its
 * green disc; write the name in
 * another typeface, with a space or with a hyphen.
 */
'use client'

import { useId } from 'react'
import styles from './brand.module.css'

// 1. The mark alone, at any size. Decorative unless given a label. Each
//    copy names its own colour fills, so two on one screen never clash.
export function LogoMark({ size = 34, label }: { size?: number; label?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg
      width={`${size / 16}rem`}
      height={`${size / 16}rem`}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <defs>
        <linearGradient id={`o${id}`} x1="8" y1="32" x2="34" y2="10" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#2F8A5E" />
          <stop offset="1" stopColor="#7FD6A8" />
        </linearGradient>
        <linearGradient
          id={`i${id}`}
          x1="14"
          y1="34"
          x2="34"
          y2="16"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0" stopColor="#2F8A5E" stopOpacity="0.55" />
          <stop offset="1" stopColor="#4FB07E" stopOpacity="0.85" />
        </linearGradient>
        <radialGradient id={`g${id}`} cx="33" cy="8.8" r="4.4" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#FBE6A6" />
          <stop offset="0.55" stopColor="#D9B456" />
          <stop offset="1" stopColor="#A9822C" />
        </radialGradient>
        <radialGradient id={`d${id}`} cx="16" cy="13" r="26" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#17583f" />
          <stop offset="0.6" stopColor="#0f3a2b" />
          <stop offset="1" stopColor="#082a1f" />
        </radialGradient>
        <linearGradient id={`r${id}`} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#F3D98C" />
          <stop offset="0.45" stopColor="#C9A84C" />
          <stop offset="1" stopColor="#8E6B1F" />
        </linearGradient>
      </defs>
      {/* Its own deep green ground, so the mark looks the same on white, on
          a photograph or on the TV (Anthony, 2026-12-16). */}
      <circle cx="20" cy="20" r="18.6" fill={`url(#d${id})`} />
      {/* The double gold ring: thick outside, fine inside. */}
      <circle cx="20" cy="20" r="18.6" stroke={`url(#r${id})`} strokeWidth="2" />
      <circle cx="20" cy="20" r="15.9" stroke="#C9A84C" strokeOpacity="0.55" strokeWidth="0.55" />
      {/* Amara's arcs and gold dots, centred inside the rings. */}
      <g transform="translate(5.344 6.816) scale(0.64)">
        <path
          d="M8 32 C8 18, 20 8, 33.2 10"
          stroke={`url(#o${id})`}
          strokeWidth="3.6"
          strokeLinecap="round"
        />
        <path
          d="M14 34 C14 22, 22 14, 33.4 16"
          stroke={`url(#i${id})`}
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <circle cx="34" cy="10" r="4.25" fill={`url(#g${id})`} />
        <circle cx="34" cy="16" r="2.1" fill="#C9A84C" opacity="0.6" />
      </g>
    </svg>
  )
}

// 2. The whole logo, for the few places that call for the name too: the
//    mark on top and "AmaraGuest" under it, as wide as the mark's drawing
//    and on the same centre (Anthony, 2026-12-15). Everywhere else the
//    mark goes alone (LogoMark). "light" sits on a dark ground.
type Props = { size?: number; tone?: 'light' | 'dark'; className?: string }
export function Logo({ size = 64, tone = 'light', className }: Props) {
  return (
    <span className={`${styles.logo} ${className ?? ''}`} role="img" aria-label="AmaraGuest">
      <LogoMark size={size} />
      <span
        className={`${styles.name} ${tone === 'dark' ? styles.onLight : ''}`}
        style={{ fontSize: `${nameSize(size) / 16}rem` }}
        aria-hidden="true"
      >
        Amara<em>Guest</em>
      </span>
    </span>
  )
}

// The name in Playfair is about 6 times as wide as its size (measured);
// this sets its size so it spans the mark from side to side (checked in
// scripts/screens/brand.mjs).
export function nameSize(markSize: number): number {
  return Math.round((markSize / 6) * 10) / 10
}
