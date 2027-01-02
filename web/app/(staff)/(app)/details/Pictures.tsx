// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * details/Pictures.tsx: the venue's own pictures for its TVs (BUILD 3.2).
 * Admin access adds up to 4 to a label (Rooms, Gym, Adverts), gives each a
 * short title, puts them in order and removes them (kept in Removed for 30
 * days). Until the venue adds its own, Amara's pictures play.
 *
 * Why: Anthony, 2026-12-30: one place where pictures are uploaded, "each
 * labelled", and nothing uploaded a second time. The label says where a picture
 * plays. A dish's picture is added with the dish, in the Menu.
 *
 * Never: send the original file (lib/venues/photos.ts shrinks it first);
 * show a waiting upload as if it were on the TVs.
 */
'use client'

import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import { PICTURES_A_LABEL, PICTURE_LABELS, labelsFor, type PictureLabel } from '@amara/shared'
import {
  addPhoto,
  listPhotos,
  photoAddress,
  savePhoto,
  TITLE_MAX,
  type Photo,
} from '@/lib/venues/photos'
import { nudgeTvs } from '@/lib/stays/nudge'
import type { Venue } from '@/lib/venues/data'
import { ConfirmWindow } from '@/lib/ui/ConfirmWindow'
import { Pick } from '@/lib/ui/Pick'
import styles from '@/lib/ui/panels.module.css'
import own from './pictures.module.css'

type Props = { db: SupabaseClient; venue: Venue; canEdit: boolean }

export function Pictures({ db, venue, canEdit }: Props) {
  const venueId = venue.id
  // The label for the next pictures, as picked.
  const [label, setLabel] = useState<PictureLabel | null>(null)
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
    setPhotos(
      answer.data.filter((p) => p.state === 'ready' && !p.archived_at && p.label !== 'dish'),
    )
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
    nudgeTvs(db, venueId)
    await load()
  }

  async function add(chosen: File[]) {
    if (!chosen.length) return
    if (!label) return setProblem('Please pick the label first.')
    // Several at once, one after another. The first problem stops the rest, and
    // the ones before it are kept.
    let done = 0
    await act(
      'new',
      chosen.length === 1
        ? 'The picture is on the TVs.'
        : `${chosen.length} pictures are on the TVs.`,
      async () => {
        for (const file of chosen) {
          const answer = await addPhoto(db, venueId, file, { label })
          if (answer.problem !== null) {
            if (done > 0) await load()
            return {
              problem: chosen.length > 1 ? `${file.name}: ${answer.problem}` : answer.problem,
            }
          }
          done += 1
        }
        return { problem: null }
      },
    )
  }

  // Swap with the picture before or after.
  async function move(list: Photo[], at: number, by: -1 | 1) {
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
  const labels = labelsFor(venue.kind)
  const under = (l: PictureLabel | null) => list.filter((p) => (p.label ?? null) === l)
  // The labels with pictures, in their order. Ones from before labels come last.
  const groups = ([...labels, null] as const).flatMap((l) => {
    const mine = under(l)
    return mine.length ? [{ label: l, mine }] : []
  })
  const full = label !== null && under(label).length >= PICTURES_A_LABEL
  return (
    <section className={styles.panel} aria-label="Pictures on the TVs">
      <h2 className={styles.panelTitle}>Pictures on the TVs</h2>
      <p className={styles.quiet}>
        {list.length === 0
          ? 'Until you add some, AmaraGuest’s pictures play.'
          : 'Each TV plays the ones for its place. A dish’s picture is added in the Menu.'}
      </p>

      {photos === null && !problem && <p className={styles.quiet}>Loading…</p>}

      {canEdit && (
        <div className={own.adder}>
          <Pick
            caption="Add pictures to"
            label="Add pictures to"
            empty="Pick a label"
            options={labels.map((v) => ({
              value: v,
              label: under(v).length
                ? `${PICTURE_LABELS[v]} (${under(v).length})`
                : PICTURE_LABELS[v],
            }))}
            value={label}
            disabled={busy !== null}
            onPick={(next) => {
              setProblem(null)
              setSaved(null)
              setLabel(next)
            }}
          />
          {full ? (
            <p className={styles.quiet}>
              {PICTURE_LABELS[label]} has {PICTURES_A_LABEL}, the most for one label. Remove one to
              add another.
            </p>
          ) : (
            <label
              className={`${styles.primary} ${own.add} ${busy === 'new' ? own.adding : ''}`}
              aria-disabled={busy !== null || !label}
            >
              {busy === 'new' ? 'Adding…' : 'Add pictures'}
              <input
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                className={own.file}
                disabled={busy !== null || !label}
                onChange={(e) => {
                  // Read before the box is emptied: the list empties with it.
                  const files = e.target.files ? [...e.target.files] : []
                  e.target.value = ''
                  void add(files)
                }}
              />
            </label>
          )}
        </div>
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

      {groups.map(({ label: l, mine }) => (
        <div key={l ?? 'none'}>
          <h3 className={own.groupTitle}>
            {l ? PICTURE_LABELS[l] : 'No label yet'}
            {l && (
              <span>
                {mine.length} of {PICTURES_A_LABEL}
              </span>
            )}
          </h3>
          <ul className={own.grid}>
            {mine.map((p, i) => (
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
                    <Pick
                      caption="Label"
                      label={`Label of ${p.title ?? `picture ${i + 1}`}`}
                      empty="Pick its label"
                      options={labels.map((v) => ({ value: v, label: PICTURE_LABELS[v] }))}
                      value={l}
                      disabled={busy !== null}
                      onPick={(next) => {
                        if (next !== l)
                          void act(p.id, `Moved to ${PICTURE_LABELS[next]}.`, () =>
                            savePhoto(db, p.id, { label: next }),
                          )
                      }}
                    />
                    <div className={own.tools}>
                      {i > 0 && (
                        <button
                          type="button"
                          className={styles.link}
                          disabled={busy !== null}
                          onClick={() => void move(mine, i, -1)}
                          aria-label={`Move ${p.title ?? `picture ${i + 1}`} earlier`}
                        >
                          Earlier
                        </button>
                      )}
                      {i < mine.length - 1 && (
                        <button
                          type="button"
                          className={styles.link}
                          disabled={busy !== null}
                          onClick={() => void move(mine, i, 1)}
                          aria-label={`Move ${p.title ?? `picture ${i + 1}`} later`}
                        >
                          Later
                        </button>
                      )}
                      <button
                        type="button"
                        className={`${styles.link} ${own.remove}`}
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
        </div>
      ))}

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
