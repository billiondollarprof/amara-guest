// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * home/AreaChart.tsx: the drawing of the arrivals chart on Insights. A smooth
 * emerald line over a soft fill for this period, a thin dashed line for
 * the period before, three hairlines with their numbers, and the labels
 * under it. Touch, hover or the arrow keys pick a slot and say its number.
 *
 * Why: Anthony, 2026-12-18: "a high quality area chart, like Rhema's".
 * Rhema's (app/_home/SeenChart.tsx) stretches one drawing to fit, which
 * thickens the line and squashes the curve on a wide screen; this one is
 * drawn at the card's real width, in pixels, so it stays crisp at every
 * size, and adds the comparison, the scale and the reading of one slot.
 *
 * Never: draw past "now" (today's later hours are not drawn as nought);
 * show a number that is not in the data.
 */
'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { niceTop, smoothPath, type Point } from '@amara/shared'
import styles from './trend.module.css'

type Props = {
  labels: string[]
  // What a picked slot says, e.g. "Fri 18 Dec".
  longLabels: string[]
  values: number[]
  earlier: number[]
  // The last slot that has begun; later ones are not drawn.
  upTo: number
  // "the week before", for the reading of one slot.
  beforeWords: string
  // What the chart says in words, under it and to a screen reader.
  note: string
}

// How much the screen has grown the app: 1 on a laptop (globals.css, part 3).
const growth = () => parseFloat(getComputedStyle(document.documentElement).fontSize) / 16

export function AreaChart({ labels, longLabels, values, earlier, upTo, beforeWords, note }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  const [height, setHeight] = useState(0)
  const [grow, setGrow] = useState(1)
  const [picked, setPicked] = useState<number | null>(null)
  const fill = useId().replace(/:/g, '')

  // ===== 1. Draw at the card's real width ===================================
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([entry]) => {
      setWidth(Math.floor(entry!.contentRect.width))
      setHeight(Math.floor(entry!.contentRect.height))
      setGrow(growth())
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  // ===== 2. Where each slot sits =============================================
  // As tall as the screen leaves room for (.plot, trend.module.css).
  const HEIGHT = height
  const TOP = 12 * grow
  const BOTTOM = 8 * grow
  const LEFT = 30 * grow
  const RIGHT = 10 * grow
  const count = values.length
  const top = niceTop(Math.max(0, ...values.slice(0, upTo + 1), ...earlier))
  const inner = Math.max(1, width - LEFT - RIGHT)
  const x = (i: number) => LEFT + (count > 1 ? (i * inner) / (count - 1) : inner / 2)
  const y = (v: number) => TOP + (1 - v / top) * (HEIGHT - TOP - BOTTOM)
  const now: Point[] = values.slice(0, upTo + 1).map((v, i) => [x(i), y(v)])
  const before: Point[] = earlier.map((v, i) => [x(i), y(v)])
  const line = smoothPath(now)
  const last = now[now.length - 1]
  const area = line && last ? `${line}L${last[0]} ${y(0)}L${x(0)} ${y(0)}Z` : ''

  // A week names every day. Otherwise at most 7 labels, 4 on a phone, spread
  // evenly, always the first.
  const step = count <= 7 ? 1 : Math.max(1, Math.ceil(count / (width / grow < 420 ? 4 : 7)))

  // ===== 3. Picking a slot ===================================================
  function pickAt(clientX: number) {
    const rect = box.current?.getBoundingClientRect()
    if (!rect || count === 0) return
    const i = Math.round(((clientX - rect.left - LEFT) / inner) * (count - 1))
    setPicked(Math.min(upTo, Math.max(0, i)))
  }
  function onKey(e: React.KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const from = picked ?? upTo
    setPicked(Math.min(upTo, Math.max(0, from + (e.key === 'ArrowRight' ? 1 : -1))))
  }
  const p = picked !== null && picked <= upTo ? picked : null
  const reading =
    p === null
      ? null
      : `${longLabels[p]}: ${values[p]} ${values[p] === 1 ? 'guest' : 'guests'}, ${earlier[p] ?? 0} ${beforeWords}`

  return (
    <div className={styles.chartWrap}>
      <div
        ref={box}
        className={styles.plot}
        role="img"
        aria-label={note}
        tabIndex={0}
        onPointerMove={(e) => pickAt(e.clientX)}
        onPointerDown={(e) => pickAt(e.clientX)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
        onKeyDown={onKey}
        onBlur={() => setPicked(null)}
      >
        {width > 0 && height > 0 && (
          <svg width={width} height={HEIGHT} aria-hidden="true">
            <defs>
              <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--brand)" stopOpacity="0.28" />
                <stop offset="1" stopColor="var(--brand)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[0, top / 2, top].map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(v)} y2={y(v)} className={styles.grid} />
                <text
                  x={LEFT - 8 * grow}
                  y={y(v) + 4 * grow}
                  textAnchor="end"
                  className={styles.tick}
                >
                  {v}
                </text>
              </g>
            ))}
            <path d={smoothPath(before)} className={styles.before} />
            {area && <path d={area} fill={`url(#${fill})`} />}
            {line && <path d={line} className={styles.line} />}
            {last && p === null && (
              <circle cx={last[0]} cy={last[1]} r={4.5 * grow} className={styles.dot} />
            )}
            {p !== null && (
              <>
                <line x1={x(p)} x2={x(p)} y1={TOP} y2={y(0)} className={styles.guide} />
                <circle
                  cx={x(p)}
                  cy={y(earlier[p] ?? 0)}
                  r={3 * grow}
                  className={styles.beforeDot}
                />
                <circle cx={x(p)} cy={y(values[p] ?? 0)} r={5 * grow} className={styles.dot} />
              </>
            )}
          </svg>
        )}
      </div>
      <div className={styles.axis}>
        {labels.map((label, i) =>
          i % step === 0 ? (
            <span
              key={`${label}-${i}`}
              style={{
                left: `calc(${LEFT}px + ${count > 1 ? i / (count - 1) : 0.5} * (100% - ${LEFT + RIGHT}px))`,
              }}
            >
              {label}
            </span>
          ) : null,
        )}
      </div>
      {/* The note, and in its place the reading of a slot while one is picked,
          so the panel never changes height. */}
      <div className={styles.words}>
        <p className={styles.reading} aria-live="polite">
          {reading ?? '\u00a0'}
        </p>
        <p className={`${styles.note} ${reading ? styles.away : ''}`}>{note}</p>
      </div>
    </div>
  )
}
