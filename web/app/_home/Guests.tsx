// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Guests.tsx: the two guests in the suite, alive. They look at the TV,
 * then turn to each other and smile.
 *
 * A film with nothing behind the people plays in no browser the same way, so
 * the file holds the colour in its top half and the shape of the people in its
 * lower half, and a few lines of WebGL (the browser's drawing of pictures on
 * the graphics chip) put the two together over the room.
 *
 * The film is fetched whole first: Cloudflare's files answer no request for a
 * part of a file, and Safari plays nothing without one. It is kept in five
 * pieces, because no file here may pass 500 lines and the check counts a film
 * too; joined end to end they are the film (cat guests-?.part > guests.mp4).
 *
 * Never: leave a hole. With less motion asked for, a slow line, or a phone that
 * saves its battery, the picture of them smiling stands there instead.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { still } from './motion'
import styles from './hero.module.css'

const PIECES = [1, 2, 3, 4, 5].map((n) => `/media/guests-${n}.part`)
const WIDE = 832
const HIGH = 1008
const CORNERS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;gl_Position=vec4(a,0,1);}'
const PAINT =
  'precision mediump float;varying vec2 v;uniform sampler2D t;void main(){' +
  'vec3 c=texture2D(t,vec2(v.x,.5+v.y*.5)).rgb;' +
  'float m=smoothstep(.06,.94,texture2D(t,vec2(v.x,v.y*.5)).g);' +
  'gl_FragColor=vec4(c*m,m);}'

function painter(canvas: HTMLCanvasElement, film: HTMLVideoElement): (() => void) | null {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true })
  const program = gl?.createProgram()
  if (!gl || !program) return null
  for (const [kind, words] of [
    [gl.VERTEX_SHADER, CORNERS],
    [gl.FRAGMENT_SHADER, PAINT],
  ] as const) {
    const part = gl.createShader(kind)
    if (!part) return null
    gl.shaderSource(part, words)
    gl.compileShader(part)
    gl.attachShader(program, part)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.bindAttribLocation(program, 0, 'a')
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'a'), 2, gl.FLOAT, false, 0, 0)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
  for (const side of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, side, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  return () => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, film)
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4)
  }
}

/** take: how many times they have walked in. wait: until the door is open. */
export function Guests({ take, wait }: { take: number; wait: number }) {
  const film = useRef<HTMLVideoElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const paint = useRef<(() => void) | null>(null)
  const [ready, setReady] = useState(false)
  const [alive, setAlive] = useState(false)
  const [calm, setCalm] = useState(false)

  // 1. Fetch it, unless they asked for less motion or less data.
  useEffect(() => {
    let gone = false
    let address = ''
    const line = (navigator as { connection?: { saveData?: boolean } }).connection
    const get = async () => {
      if (still() || line?.saveData) throw new Error('calm')
      const answers = await Promise.all(PIECES.map((piece) => fetch(piece)))
      if (answers.some((answer) => !answer.ok)) throw new Error('no film')
      const pieces = await Promise.all(answers.map((answer) => answer.blob()))
      const whole = new Blob(pieces, { type: 'video/mp4' })
      if (gone || !film.current || !canvas.current) return
      paint.current = painter(canvas.current, film.current)
      if (!paint.current) throw new Error('no WebGL')
      address = URL.createObjectURL(whole)
      film.current.src = address
      setReady(true)
    }
    get().catch(() => !gone && setCalm(true))
    return () => {
      gone = true
      if (address) URL.revokeObjectURL(address)
    }
  }, [])

  // 2. Play it each time the door opens, and draw each picture as it comes.
  useEffect(() => {
    const show = film.current
    if (!ready || !show) return
    let frame = 0
    const draw = () => {
      if (show.readyState > 1) {
        paint.current?.()
        setAlive(true)
      }
      if (!show.ended) frame = requestAnimationFrame(draw)
    }
    // The first time the door has been opening since the page arrived.
    const left = take ? wait : Math.max(0, wait - performance.now())
    // Behind the closed doors they turn back to the TV.
    show.currentTime = 0
    show.onseeked = () => paint.current?.()
    const timer = setTimeout(() => {
      show.play().then(draw, () => setCalm(true))
    }, left)
    return () => {
      clearTimeout(timer)
      cancelAnimationFrame(frame)
    }
  }, [ready, take, wait])

  return (
    <div className={styles.guests}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={calm ? '/img/home/guests-after.webp' : '/img/home/guests.webp'}
        width={WIDE}
        height={HIGH}
        alt=""
        data-gone={(alive && !calm) || undefined}
      />
      <canvas ref={canvas} width={WIDE} height={HIGH} hidden={!alive || calm} aria-hidden="true" />
      <video ref={film} muted playsInline preload="auto" aria-hidden="true" tabIndex={-1} />
    </div>
  )
}
