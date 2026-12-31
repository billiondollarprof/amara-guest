// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _shell/WaitingToSend.tsx: sends what waits on this device, and says how much
 * is left: "2 saves are waiting for the internet". Tapped, it lists them.
 *
 * Why: Anthony, 2026-12-31. As the pharmacy's components/offline/OutboxSender,
 * with one more: a count that was refused opens again as it was typed.
 *
 * When it sends: as the app opens, the moment the network or the person comes
 * back, and every 30 seconds.
 *
 * Never: hide a save that was refused; remove one without the person saying so.
 */
'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import type { SupabaseClient } from '@supabase/supabase-js'
import { countedWhen } from '@amara/shared'
import { keepCount, readCount, type Count } from '@/lib/inventory/count-draft'
import { MOVED, refusedWords, type StockPlace } from '@/lib/inventory/data'
import {
  dropWaiting,
  onWaiting,
  sendWaiting,
  waitingNow,
  type Waiting,
} from '@/lib/offline/waiting'
import { Icon } from '@/lib/ui/Icon'
import { FloatingWindow } from '@/lib/ui/FloatingWindow'
import panels from '@/lib/ui/panels.module.css'
import styles from './waiting.module.css'

const COUNT_REFUSED =
  'Drinks were sold or came in while you were counting, so this count was not used. Please count again.'

type Props = { db: SupabaseClient; userId: string; zone: string }

export function WaitingToSend({ db, userId, zone }: Props) {
  const [tasks, setTasks] = useState<Waiting[]>([])
  const [open, setOpen] = useState(false)
  const router = useRouter()

  // ===== 1. Send, now and again ==============================================
  useEffect(() => {
    // A save on a good network is in within a second: it is never shown.
    let timer: ReturnType<typeof setTimeout> | undefined
    const show = () => {
      clearTimeout(timer)
      timer = setTimeout(() => setTasks(waitingNow(userId)), 1000)
    }
    const send = () => void sendWaiting(db).then(show)
    const back = () => document.visibilityState === 'visible' && send()
    send()
    const every = setInterval(send, 30_000)
    const quiet = onWaiting(show)
    window.addEventListener('online', send)
    document.addEventListener('visibilitychange', back)
    return () => {
      clearTimeout(timer)
      clearInterval(every)
      quiet()
      window.removeEventListener('online', send)
      document.removeEventListener('visibilitychange', back)
    }
  }, [db, userId])

  if (tasks.length === 0) return null
  const refused = tasks.filter((t) => t.refused)
  const left = tasks.length - refused.length
  const kind = refused.every((t) => t.action === 'count') ? 'count' : 'save'

  // Back to the Count screen, with what was typed. Anything typed since wins.
  function countAgain(task: Waiting) {
    const place = task.args.place as StockPlace
    const owner = { userId, venueId: task.venueId, place }
    const before = task.back as Count
    // The device has no room for the draft: the save stays where it is.
    if (!keepCount(owner, { ...before, ...readCount(owner)?.value })) return
    dropWaiting(task.id)
    setOpen(false)
    router.push('/inventory/')
  }

  // ===== 2. The line, and the list ===========================================
  return (
    <>
      <div role="status">
        <button
          type="button"
          className={`${styles.line} ${refused.length ? styles.refused : ''}`}
          onClick={() => setOpen(true)}
        >
          {refused.length
            ? `${refused.length} ${kind}${refused.length === 1 ? ' was' : 's were'} not saved`
            : `${left} ${left === 1 ? 'save is' : 'saves are'} waiting for the internet`}
          <Icon name="arrow" size={18} />
        </button>
      </div>
      {open && (
        <FloatingWindow
          title={
            refused.length
              ? kind === 'count'
                ? 'Count not saved'
                : 'Not saved'
              : 'Waiting for the internet'
          }
          why={
            refused.length
              ? refused.length === 1
                ? 'Please look at this again.'
                : 'Please look at these again.'
              : 'They are safe on this device, and go in by themselves when the internet is back.'
          }
          onClose={() => setOpen(false)}
        >
          <ul className={styles.list}>
            {[...refused, ...tasks.filter((t) => !t.refused)].map((t) => (
              <li key={t.id}>
                <strong>{t.label}</strong>
                <span>
                  {t.refused ? 'Made' : 'Saved'} {countedWhen(new Date(t.at).toISOString(), zone)}
                </span>
                {t.refused && (
                  <span className={styles.why}>
                    {t.action === 'count' && refusedWords(t.refused) === MOVED
                      ? COUNT_REFUSED
                      : refusedWords(t.refused)}
                  </span>
                )}
                {t.refused && (
                  <span className={styles.next}>
                    {t.action === 'count' && refusedWords(t.refused) === MOVED && (
                      <button
                        type="button"
                        className={panels.primary}
                        onClick={() => countAgain(t)}
                      >
                        Count again
                      </button>
                    )}
                    <button
                      type="button"
                      className={`${panels.link} ${styles.remove}`}
                      onClick={() => dropWaiting(t.id)}
                    >
                      Remove this {t.action === 'count' ? 'count' : 'save'}
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
          <div className={styles.close}>
            <button type="button" className={panels.choice} onClick={() => setOpen(false)}>
              Close
            </button>
          </div>
        </FloatingWindow>
      )}
    </>
  )
}
