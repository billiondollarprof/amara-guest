// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/Chat.tsx: Private Opinions as a short chat (PLAN.md item 6). The venue
 * asks; the guest taps a face; the venue answers in kind and offers a box
 * for a note; Send; a thank you.
 *
 * Why: it should feel like being asked, not like filling in a form. Each
 * reply waits a moment behind a typing sign, then arrives with a soft
 * "pom"; the guest's own message leaves with one too (Anthony, 2026-12-15).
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
import { pom, wakeSound } from './pom'
import styles from './o.module.css'

// How long the typing sign shows before a reply (Anthony: "about 500
// milliseconds or something like that"). A little longer reads as a person.
export const TYPING_MS = 700

type Stage =
  | { kind: 'loading' }
  | { kind: 'nowhere' }
  | { kind: 'offline' }
  | { kind: 'already'; place: Place }
  | { kind: 'asking'; place: Place }
  | { kind: 'done'; place: Place }

// mark: the small words at the top. more: what stands under the chat, told
// whether this guest has already answered.
export function Chat({
  mark = 'Private Opinions',
  more,
}: {
  mark?: string
  more?: (answered: boolean) => React.ReactNode
}) {
  const [code, setCode] = useState<string | null>(null)
  const [stage, setStage] = useState<Stage>({ kind: 'loading' })
  const [mood, setMood] = useState<Mood | null>(null)
  const [note, setNote] = useState('')
  // Only asked where the code does not know the room (the restaurant, the gym).
  const [room, setRoom] = useState('')
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState('')
  // True from the first tap until the answer, before the screen redraws, so
  // two taps in the same instant still send once.
  const inFlight = useRef(false)
  // Which replies have arrived, and which one is being typed now.
  const [arrived, setArrived] = useState<string[]>([])
  const typing = useRef<string | null>(null)
  const [typingNow, setTypingNow] = useState<string | null>(null)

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
  const choose = (next: Mood) => {
    wakeSound()
    pom('sent')
    setMood(next)
  }
  const send = async () => {
    if (!code || !mood || stage.kind !== 'asking' || inFlight.current) return
    wakeSound()
    inFlight.current = true
    setSending(true)
    setProblem('')
    const answer = await sendOpinion(code, mood, note, room)
    inFlight.current = false
    setSending(false)
    if (answer === 'ok') {
      pom('sent')
      setStage({ kind: 'done', place: stage.place })
    } else if (answer === 'already') setStage({ kind: 'already', place: stage.place })
    else if (answer === 'nowhere') setStage({ kind: 'nowhere' })
    else if (answer === 'wait') setProblem('Please wait a minute, then press Send again.')
    else setProblem('We could not send it. Please check your connection and press Send again.')
  }

  // ===== 3. Each reply: the typing sign, then the reply and a pom ===========
  const place = 'place' in stage ? stage.place : null
  const chosen = MOODS.find((m) => m.mood === mood)
  const showing = stage.kind === 'asking' || stage.kind === 'done'
  // The replies due now, in order. A changed face is a new reply.
  const due: string[] = []
  if (place && showing) due.push('question')
  if (place && showing && chosen) due.push(`reply-${chosen.mood}`)
  if (place && stage.kind === 'done') due.push('thanks')
  const next = due.find((key) => !arrived.includes(key)) ?? null
  useEffect(() => {
    if (!next || typing.current === next) return
    typing.current = next
    const show = setTimeout(() => setTypingNow(next), 0)
    const land = setTimeout(() => {
      typing.current = null
      setTypingNow(null)
      setArrived((was) => [...was, next])
      pom('arrived')
    }, TYPING_MS)
    return () => {
      clearTimeout(show)
      clearTimeout(land)
      if (typing.current === next) typing.current = null
    }
  }, [next])
  const has = (key: string) => arrived.includes(key)

  // ===== 4. The screen =======================================================

  return (
    <main className={styles.page}>
      <header className={styles.head}>
        <p className={styles.mark}>{mark}</p>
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

      {place && showing && (
        <section className={styles.chat} aria-label="Conversation" aria-live="polite">
          {has('question') && (
            <p className={styles.them}>{opinionQuestion(place.kind, place.venue)}</p>
          )}

          {has('question') && !chosen && (
            <div className={styles.faces} role="group" aria-label="How do you feel?">
              {MOODS.map((m) => (
                <button
                  key={m.mood}
                  type="button"
                  className={styles.face}
                  aria-label={m.word}
                  onClick={() => choose(m.mood)}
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
              {has(`reply-${chosen.mood}`) && (
                <>
                  <p className={styles.them}>{opinionReply(chosen.mood)}</p>
                  {chosen.mood <= 2 && <p className={styles.small}>{opinionUrgent(place.kind)}</p>}
                </>
              )}
            </>
          )}

          {chosen && stage.kind === 'asking' && has(`reply-${chosen.mood}`) && (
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
              {place.asksRoom && (
                <>
                  <label className={styles.label} htmlFor="room">
                    Your room number, if you are staying with us
                  </label>
                  <input
                    id="room"
                    className={styles.room}
                    value={room}
                    maxLength={20}
                    disabled={sending}
                    autoComplete="off"
                    onChange={(e) => setRoom(e.target.value)}
                  />
                </>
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
              {has('thanks') && (
                <p className={styles.them} role="status">
                  {opinionThanks(place.venue)}
                </p>
              )}
            </>
          )}

          {typingNow && (
            <p className={styles.typing} aria-label={`${place.venue} is typing`}>
              <span />
              <span />
              <span />
            </p>
          )}
        </section>
      )}

      {/* The question and its faces come first; the rest lands under them. */}
      {place &&
        (!showing || has('question')) &&
        more?.(stage.kind === 'already' || stage.kind === 'done')}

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
