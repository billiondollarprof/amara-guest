// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tvs/ScanWindow.tsx: the camera, looking for the square code on a TV. It
 * closes by itself the moment it reads one, so there is no button to press.
 *
 * Why: an iPhone's own camera opens the code in the browser, which does not
 * know who is signed in to the app. Inside the app they already are.
 *
 * Never: leave the camera on after the window closes, or pair anything. It
 * only brings back the 6 letters.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import { lettersFromScan } from '@amara/shared'
import { startCamera, type CameraProblem } from '@/lib/scan/camera'
import { FloatingWindow, floatingStyles } from '@/lib/ui/FloatingWindow'
import own from './tvs.module.css'

const WORDS: Record<CameraProblem, string> = {
  'not allowed':
    'The camera is not allowed. Allow it for amaraGUEST in your phone’s settings, or type the 6 letters.',
  none: 'No camera was found here. Type the 6 letters on the TV.',
  failed: 'The camera could not start. Try again, or type the 6 letters.',
}

type Props = { onLetters: (letters: string) => void; onClose: () => void }

export function ScanWindow({ onLetters, onClose }: Props) {
  const video = useRef<HTMLVideoElement>(null)
  const [problem, setProblem] = useState<CameraProblem | null>(null)
  const [notOurs, setNotOurs] = useState(false)
  const tell = useRef(onLetters)
  useEffect(() => {
    tell.current = onLetters
  })

  useEffect(() => {
    if (!video.current) return
    let quiet: ReturnType<typeof setTimeout>
    const stop = startCamera(
      video.current,
      (code) => {
        const letters = lettersFromScan(code, location.origin)
        if (letters) tell.current(letters)
        else {
          // Said while a wrong code is in view, and a moment after.
          clearTimeout(quiet)
          setNotOurs(true)
          quiet = setTimeout(() => setNotOurs(false), 2500)
        }
        return letters !== null
      },
      setProblem,
    )
    return () => {
      clearTimeout(quiet)
      stop()
    }
  }, [])

  return (
    <FloatingWindow
      title="Scan the TV"
      why={problem ? WORDS[problem] : 'Point the camera at the TV’s square code.'}
      warn={notOurs && !problem ? 'That code is not for pairing a TV.' : null}
      onClose={onClose}
    >
      {!problem && (
        <div className={own.camera}>
          <video ref={video} muted playsInline aria-label="What the camera sees" />
          <span className={own.frame} aria-hidden="true" />
        </div>
      )}
      <div className={floatingStyles.buttons}>
        <button type="button" className={floatingStyles.button} onClick={onClose}>
          {problem ? 'Close' : 'Cancel'}
        </button>
      </div>
    </FloatingWindow>
  )
}
