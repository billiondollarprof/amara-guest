// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Air.tsx: dust in the lamp light, and the city breathing at the window.
 * So small that nobody names it, and the room is not a photograph any more.
 *
 * Never: run when the first screen is out of sight, or when less motion is
 * asked for.
 */
'use client'

import { useEffect, useRef } from 'react'
import { still } from './motion'
import styles from './air.module.css'

const MOTES = 34
// Lights in the window of the wide picture: across, down, how big, when.
const CITY = [
  [90.2, 46, 1.1, 0],
  [91.6, 51.4, 1.4, 1.3],
  [93.2, 48.2, 1.2, 2.6],
  [90.9, 58.6, 1, 0.7],
  [94.1, 55.1, 1.5, 3.1],
  [92.1, 63.4, 1.2, 1.9],
  [91.1, 68.2, 1.3, 2.2],
] as const

export function Air() {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const box = canvas.current
    const pen = box?.getContext('2d')
    if (!box || !pen || still()) return
    let frame = 0
    const size = () => {
      box.width = box.clientWidth
      box.height = box.clientHeight
    }
    size()
    const motes = Array.from({ length: MOTES }, () => ({
      x: Math.random(),
      y: Math.random(),
      big: 0.5 + Math.random() * 1.5,
      up: 0.00005 + Math.random() * 0.00012,
      turn: Math.random() * 6.3,
    }))
    const draw = (now: number) => {
      pen.clearRect(0, 0, box.width, box.height)
      for (const mote of motes) {
        mote.y = mote.y < -0.02 ? 1.02 : mote.y - mote.up * 8
        const x = (mote.x + Math.sin(now / 5200 + mote.turn) * 0.018) * box.width
        const lit = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(now / 1900 + mote.turn * 3))
        pen.fillStyle = `rgba(255, 226, 160, ${lit})`
        pen.beginPath()
        pen.arc(x, mote.y * box.height, mote.big, 0, 6.3)
        pen.fill()
      }
      frame = requestAnimationFrame(draw)
    }
    const seen = new IntersectionObserver(([entry]) => {
      cancelAnimationFrame(frame)
      if (entry?.isIntersecting) frame = requestAnimationFrame(draw)
    })
    seen.observe(box)
    addEventListener('resize', size)
    return () => {
      cancelAnimationFrame(frame)
      seen.disconnect()
      removeEventListener('resize', size)
    }
  }, [])
  return <canvas ref={canvas} className={styles.air} aria-hidden="true" />
}

export function City() {
  return (
    <span className={styles.city} aria-hidden="true">
      {CITY.map(([x, y, big, when]) => (
        <i
          key={x}
          style={{
            left: `${x}%`,
            top: `${y}%`,
            width: `${big}%`,
            animationDelay: `${-when * 1.7}s`,
          }}
        />
      ))}
    </span>
  )
}
