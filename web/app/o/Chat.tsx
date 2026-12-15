// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/Chat.tsx: Private Opinions as a short chat (PLAN.md item 6). The venue
 * asks; the guest taps a face; the venue answers in kind and offers a box
 * for a note; Send; a thank you.
 *
 * Why: it should feel like being asked, not like filling in a form.
 *
 * Never: show anything about the guest; promise that someone is coming
 * (this is not for emergencies); lose what the guest typed when sending
 * fails.
 */
'use client'

import { useEffect, useRef, useState } from 'react'
import {
  MOODS,
  NOTE_MAX,
  opinionQuestion,
  opinionReply,
  opinionThanks,
  opinionUrgent,
  type Mood,
} from '@amara/shared'
import { codeFromAddress, findPlace, sendOpinion, type Place } from './link'
import styles from './o.module.css'

type Stage =
  | { kind: 'loading' }
  | { kind: 'nowhere' }
  | { kind: 'offline' }
  | { kind: 'already'; place: Place }
  | { kind: 'asking'; place: Place }
  | { kind: 'done'; place: Place }

export function Chat() {
  const [code, setCode] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>({ kind: 'loading' })
  const [mood, setMood] = useState<Mood | null>(null)
  const [note, setNote] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  // True from the first tap until the answer, before the screen redraws, so
  // two taps in the same instant still send once.
  const inFlight = useRef(false)

  // ===== 1. Where does the code lead? ========================================
  const look = async (found: string) => {
    const answer = await findPlace(found)
    if (answer.kind === 'found')
      setStage({ kind: answer.place.already ? 'already' : 'asking', place: answer.place })
    else setStage({ kind: answer.kind })
  }
  useEffect(() => {
    const found = codeFromAddress(location.search)
    void Promise.resolve().then(() => {
      setCode(found)
      if (!found) setStage({ kind: 'nowhere' })
      else void look(found)
    })
  }, [])

  // ===== 2. Send =============================================================
  const send = async () => {
    if (!code || !mood || stage.kind !== 'asking' || inFlight.current) return
    inFlight.current = true
    setSending(true)
    setProblem('')
    const answer = await sendOpinion(code, mood, note)
    inFlight.current = false
    setSending(false)
    if (answer === 'ok') setStage({ kind: 'done', place: stage.place })
    else if (answer === 'already') setStage({ kind: 'already', place: stage.place })
    else if (answer === 'nowhere') setStage({ kind: 'nowhere' })
    else if (answer === 'wait') setProblem('Please wait a minute, then press Send again.')
    else setProblem('We could not send it. Please check your connection and press Send again.')
  }

  // ===== 3. The screen =======================================================
  const place = 'place' in stage ? stage.place : null
  const chosen = MOODS.find((m) => m.mood === mood)

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className={styles.mark}>Private Opinions</p>
        {place && <p className={styles.venue}>{place.venue}</p>}
      </header>

      {stage.kind === 'loading' && (
        <p className={styles.quiet} role="status">
          One moment
        </p>
      )}

      {stage.kind === 'nowhere' && (
        <Note title="This link has closed.">
          Please scan the QR code on the screen again. If it still does not open, a member of staff
          will be glad to hear from you.
        </Note>
      )}

      {stage.kind === 'offline' && (
        <Note title="We could not reach the page.">
          Please check your connection.{' '}
          <button
            type="button"
            className={styles.link}
            onClick={() => {
              setStage({ kind: 'loading' })
              if (code) void look(code)
            }}
          >
            Try again
          </button>
        </Note>
      )}

      {stage.kind === 'already' && (
        <Note title="Thank you.">
          You have already shared your opinion on this stay. It went privately to{' '}
          {stage.place.venue}.
        </Note>
      )}

      {place && (stage.kind === 'asking' || stage.kind === 'done') && (
        <section className={styles.chat} aria-label="Conversation">
          <p className={styles.them}>{opinionQuestion(place.kind, place.venue)}</p>

          {!chosen && (
            <div className={styles.faces} role="group" aria-label="How do you feel?">
              {MOODS.map((m) => (
                <button
                  key={m.mood}
                  type="button"
                  className={styles.face}
                  aria-label={m.word}
                  onClick={() => setMood(m.mood)}
                >
                  <span aria-hidden="true">{m.face}</span>
                  <small>{m.word}</small>
                </button>
              ))}
            </div>
          )}

          {chosen && (
            <>
              <p className={styles.mine}>
                <span aria-hidden="true">{chosen.face}</span> {chosen.word}
                {stage.kind === 'asking' && !sending && (
                  <button type="button" className={styles.change} onClick={() => setMood(null)}>
                    Change
                  </button>
                )}
              </p>
              <p className={styles.them}>{opinionReply(chosen.mood)}</p>
              {chosen.mood <= 2 && <p className={styles.small}>{opinionUrgent(place.kind)}</p>}
            </>
          )}

          {chosen && stage.kind === 'asking' && (
            <form
              className={styles.reply}
              onSubmit={(e) => {
                e.preventDefault()
                void send()
              }}
            >
              <label className={styles.label} htmlFor="note">
                Your note (you may leave it empty)
              </label>
              <textarea
                id="note"
                className={styles.box}
                rows={4}
                maxLength={NOTE_MAX}
                value={note}
                disabled={sending}
                onChange={(e) => setNote(e.target.value)}
              />
              {note.length > NOTE_MAX - 100 && (
                <p className={styles.small}>{NOTE_MAX - note.length} characters left</p>
              )}
              {problem && (
                <p className={styles.problem} role="alert">
                  {problem}
                </p>
              )}
              <button type="submit" className={styles.send} disabled={sending}>
                {sending ? 'Sending' : 'Send'}
              </button>
            </form>
          )}

          {stage.kind === 'done' && (
            <>
              {note.trim() && <p className={styles.mine}>{note.trim()}</p>}
              <p className={styles.them} role="status">
                {opinionThanks(place.venue)}
              </p>
            </>
          )}
        </section>
      )}

      <p className={styles.foot}>Private · No app needed</p>
    </main>
  )
}

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className={styles.note}>
      <h1 className={styles.title}>{title}</h1>
      <p className={styles.line}>{children}</p>
    </section>
  )
}
