// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/Pictures.tsx: the venue's own pictures for its TVs (BUILD 3.2).
 * Admin access adds up to 12, gives each a short title, puts them in
 * order and removes them (kept in Removed for 30 days). Everyone else sees
 * them. Until the venue adds its own, Amara's pictures play.
 *
 * Never: send the original file (lib/venues/photos.ts shrinks it first);
 * show a waiting upload as if it were on the TVs.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import {
  addPhoto,
  listPhotos,
  MAX_PHOTOS,
  photoAddress,
  savePhoto,
  TITLE_MAX,
  type Photo,
} from '@/lib/venues/photos'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import styles from '@/lib/ui/panels.module.css'
import own from './pictures.module.css'

type Props = { db: SupabaseClient; venueId: string; canEdit: boolean }

export function Pictures({ db, venueId, canEdit }: Props) {
  const [photos, setPhotos] = useState<Photo[] | null>(null)
  // The picture waiting for "Remove it?" to be answered.
  const [removing, setRemoving] = useState<Photo | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  // ===== 1. Load =============================================================
  const load = useCallback(async () => {
    const answer = await listPhotos(db, venueId)
    if (answer.data === null) return setProblem(answer.problem)
    setPhotos(answer.data.filter((p) => p.state === 'ready' && !p.archived_at))
  }, [db, venueId])
  useEffect(() => {
    void Promise.resolve().then(load)
  }, [load])

  // ===== 2. Change ===========================================================
  async function act(id: string, done: string, run: () => Promise<{ problem: string | null }>) {
    setBusy(id)
    setProblem(null)
    setSaved(null)
    const answer = await run()
    setBusy(null)
    if (answer.problem) return setProblem(answer.problem)
    setSaved(done)
    await load()
  }

  async function add(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    await act('new', 'The picture is on the TVs.', () => addPhoto(db, venueId, file))
  }

  // Swap with the picture before or after.
  async function move(at: number, by: -1 | 1) {
    const list = photos ?? []
    const a = list[at]
    const b = list[at + by]
    if (!a || !b) return
    await act(a.id, 'The order is saved.', async () => {
      const first = await savePhoto(db, a.id, {
        sort_order: b.sort_order === a.sort_order ? a.sort_order + by : b.sort_order,
      })
      if (first.problem) return first
      return savePhoto(db, b.id, { sort_order: a.sort_order })
    })
  }

  // ===== 3. The panel ========================================================
  const list = photos ?? []
  const full = list.length >= MAX_PHOTOS
  return (
    <section className={styles.panel} aria-label="Pictures on the TVs">
      <h2 className={styles.panelTitle}>Pictures on the TVs</h2>
      <p className={styles.quiet}>
        {list.length === 0
          ? 'Your own pictures play on every TV between welcomes. Until you add some, AmaraGuest’s pictures play.'
          : `${list.length} of ${MAX_PHOTOS}. They play on every TV in this order. The first is also behind the guest’s name on the welcome.`}
      </p>

      {photos === null && !problem && <p className={styles.quiet}>Loading…</p>}

      {list.length > 0 && (
        <ul className={own.grid}>
          {list.map((p, i) => (
            <li key={p.id} className={own.card}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                className={own.picture}
                src={photoAddress(p.object_key)}
                alt={p.title ?? `Picture ${i + 1}`}
              />
              {canEdit ? (
                <>
                  <label className={own.titleLabel}>
                    Title on the TV
                    <input
                      className={styles.field}
                      defaultValue={p.title ?? ''}
                      maxLength={TITLE_MAX}
                      placeholder="For example, The pool at dusk"
                      onBlur={(e) => {
                        const title = e.target.value.trim() || null
                        if (title !== p.title)
                          void act(p.id, 'The title is saved.', () =>
                            savePhoto(db, p.id, { title }),
                          )
                      }}
                    />
                  </label>
                  <div className={own.tools}>
                    <button
                      type="button"
                      className={own.tool}
                      disabled={i === 0 || busy !== null}
                      onClick={() => void move(i, -1)}
                      aria-label={`Move ${p.title ?? `picture ${i + 1}`} earlier`}
                    >
                      Earlier
                    </button>
                    <button
                      type="button"
                      className={own.tool}
                      disabled={i === list.length - 1 || busy !== null}
                      onClick={() => void move(i, 1)}
                      aria-label={`Move ${p.title ?? `picture ${i + 1}`} later`}
                    >
                      Later
                    </button>
                    <button
                      type="button"
                      className={`${own.tool} ${own.remove}`}
                      disabled={busy !== null}
                      onClick={() => setRemoving(p)}
                    >
                      Remove
                    </button>
                  </div>
                </>
              ) : (
                p.title && <p className={own.caption}>{p.title}</p>
              )}
            </li>
          ))}
        </ul>
      )}

      {problem && (
        <p className={styles.problem} role="alert">
          {problem}
        </p>
      )}
      {saved && (
        <p className={styles.saved} role="status">
          {saved}
        </p>
      )}

      {canEdit && !full && (
        <label className={`${styles.primary} ${own.add} ${busy === 'new' ? own.adding : ''}`}>
          {busy === 'new' ? 'Adding the picture…' : 'Add a picture'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            className={own.file}
            disabled={busy !== null}
            onChange={(e) => {
              void add(e.target.files)
              e.target.value = ''
            }}
          />
        </label>
      )}
      {canEdit && full && (
        <p className={styles.quiet}>
          That is the most a venue can have. Remove one to add another.
        </p>
      )}
      {removing && (
        <ConfirmWindow
          title="Remove this picture?"
          why="Your TVs stop showing it. It stays in Removed for 30 days, where you can put it back."
          action="Remove"
          doing="Removing…"
          danger
          run={async () =>
            (await savePhoto(db, removing.id, { archived_at: new Date().toISOString() })).problem
          }
          onDone={() => {
            setRemoving(null)
            setProblem(null)
            setSaved('Removed. It is in Removed for 30 days.')
            void load()
          }}
          onCancel={() => setRemoving(null)}
        />
      )}
    </section>
  )
}
