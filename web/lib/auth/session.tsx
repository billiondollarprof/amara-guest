// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * lib/auth/session.tsx: who is using this device, and whether the screen is
 * locked. Every screen reads it; only this file changes it.
 *
 * Why: sign in has several steps (email, code, first PIN, lock, forgotten
 * PIN). Keeping them in one place means no two screens disagree. The rules
 * themselves are in shared/src/sign-in.ts, with their tests.
 *
 * The statuses: loading, not-configured (a build with no Supabase address),
 * then those of signInStatus: signed-out, needs-pin, confirm-email, locked,
 * ready. "expired" is never shown: it signs out at once.
 *
 * Never: decide what a person may see from this. RLS in the database does.
 */
'use client'

import { NO_CONNECTION, noConnection, within } from '@/lib/net'
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { SupabaseClient, User } from '@supabase/supabase-js'
import { signInStatus, type PinState, type SignInStatus } from '@amara/shared'
import { supabase } from './client'
import { EXPIRE_AFTER_MS, LOCK_AFTER_MS } from './config'
import {
  forgetDevice,
  isUnlocked,
  lastUse,
  markUse,
  rememberEmail,
  rememberedEmail,
  saveNotice,
  savedNotice,
  setUnlocked,
} from './use-times'
import { forgetKept } from '@/lib/early/kept'
import { forgetCopies } from '@/lib/offline/copies'
import { personHere, SESSION_KEY } from '@/lib/offline/person'
import { wipeAll } from '@/lib/offline/store'
import { checkPinHere, forgetPin, rememberPin } from './offline-pin'
import { markLeft } from '@/lib/home/greeting'

// ===== 1. Shapes =============================================================
export type AuthStatus = 'loading' | 'not-configured' | Exclude<SignInStatus, 'expired'>
export type UnlockResult = 'ok' | 'wrong' | 'locked' | 'offline' | 'tries'

type AuthState = {
  status: AuthStatus
  email: string
  // The signed in person's id, or '' when nobody is.
  userId: string
  // The account was made today and has not been told Nice to meet you yet.
  newAccount: boolean
  // It has now: kept with the account, so no other device says it again.
  welcomed: () => void
  // A short line for the sign in page, such as why somebody was signed out.
  notice: string | null
  client: SupabaseClient | null
  requestCode: (email: string) => Promise<string | null>
  verifyCode: (email: string, code: string) => Promise<string | null>
  setPin: (pin: string) => Promise<string | null>
  unlock: (pin: string) => Promise<UnlockResult>
  forgotPin: () => void
  // Back from Forgot PIN to the PIN boxes. Only offered when Forgot PIN was
  // tapped: a PIN locked by 5 wrong tries has no way back (as Rhema's).
  cancelForgotPin: () => void
  canGoBackToPin: boolean
  lock: () => void
  signOut: () => Promise<void>
}

const AuthContext = createContext<AuthState | null>(null)

export function useAuth(): AuthState {
  const value = useContext(AuthContext)
  if (!value) throw new Error('useAuth must be used inside <AuthProvider>')
  return value
}

// ===== 2. Plain words for what went wrong ===================================
function say(error: { message?: string; status?: number } | null): string | null {
  if (!error) return null
  const m = (error.message ?? '').toLowerCase()
  if (error.status === 429 || m.includes('rate limit') || m.includes('security purposes'))
    return 'Too many codes asked for. Please wait a few minutes, then try again.'
  if (m.includes('expired') || m.includes('invalid') || m.includes('token'))
    return 'That code did not work. Check it, or ask for a new one.'
  if (noConnection(m)) return NO_CONNECTION
  if (m.includes('fresh_sign_in_needed'))
    return 'For your safety, confirm your email again before changing the PIN.'
  return 'Something went wrong. Please try again.'
}

// When this session's email code (or link) was used, from the token. The
// database allows a new PIN for 15 minutes after it, so the screens do too.
function signedInAt(accessToken: string): number {
  try {
    const part = accessToken.split('.')[1] ?? ''
    const claims = JSON.parse(atob(part.replace(/-/g, '+').replace(/_/g, '/'))) as {
      amr?: { timestamp?: number }[]
    }
    const times = (claims.amr ?? []).map((a) => Number(a.timestamp) * 1000).filter(Boolean)
    return times.length ? Math.max(...times) : 0
  } catch {
    return 0
  }
}
const FRESH_MS = 15 * 60 * 1000

const netOff = () => typeof navigator !== 'undefined' && navigator.onLine === false
const NOTHING = { message: 'Failed to fetch' }

// Made in the last day, and never greeted on any device.
function isNewAccount(user: User): boolean {
  const age = Date.now() - Date.parse(user.created_at ?? '')
  return age < 24 * 60 * 60 * 1000 && user.user_metadata?.welcomed !== true
}

// Every list on this device, in memory and scrambled. Saves still waiting for
// the network stay: they go when their person signs in here again.
async function forgetAll() {
  forgetKept()
  forgetCopies()
  await wipeAll()
}

// Off this device, whatever the network does. Supabase tells its server first
// and only then drops the sign in, so on a connection that hangs it would stay
// here, and a refresh would bring the person back.
async function endSession(client: SupabaseClient) {
  await within(client.auth.signOut({ scope: 'local' }))
  try {
    window.localStorage.removeItem(SESSION_KEY)
  } catch {
    // Storage blocked: nothing was kept.
  }
}

// ===== 3. The provider =======================================================
export function AuthProvider({ children }: { children: React.ReactNode }) {
  const client = supabase()
  const [status, setStatus] = useState<AuthStatus>(client ? 'loading' : 'not-configured')
  const [email, setEmail] = useState('')
  const [userId, setUserId] = useState('')
  const [newAccount, setNewAccount] = useState(false)
  const [notice, setNoticeNow] = useState<string | null>(savedNotice)
  const setNotice = useCallback((line: string | null) => {
    saveNotice(line)
    setNoticeNow(line)
  }, [])
  // Forgot PIN: an email code first, even though the PIN is not locked.
  const forgetting = useRef(false)
  const [forgot, setForgot] = useState(false)

  // Work out the screen from the session, the PIN and the clock.
  const refresh = useCallback(async () => {
    if (!client) return
    const read = await within(client.auth.getSession())
    // A day away signs out with no internet too, or the PIN would open it.
    const expire = async () => {
      // All before the sign out: that opens the sign in page, which would cut
      // the rest off. And once more, for a list that came in meanwhile.
      setNotice('You were signed out after a day away. Sign in again with your email.')
      forgetDevice()
      await forgetAll()
      await endSession(client)
      await forgetAll()
      setStatus('signed-out')
    }
    // The network failed: stay where they are, but an idle screen still
    // locks, and an app just opened waits at the PIN. A page only refreshed,
    // in a tab where the PIN was typed and still in use, carries on with the
    // copies on this device (Anthony, 2026-12-31).
    const stay = (why: { message?: string; status?: number }) => {
      if (lastUse() > 0 && Date.now() - lastUse() > EXPIRE_AFTER_MS) return expire()
      const open = isUnlocked() && Date.now() - lastUse() < LOCK_AFTER_MS
      const person = personHere()
      if (person) {
        setUserId(person.id)
        setEmail(person.email || rememberedEmail())
      }
      setNotice(say(why))
      setStatus((now) => {
        if (now !== 'loading' && now !== 'ready') return now
        return open && person ? 'ready' : 'locked'
      })
    }
    if (read === 'slow') return stay(NOTHING)
    const { data, error: unread } = read
    if (unread && noConnection(`${unread.name} ${unread.message}`)) return stay(unread)
    const session = data.session
    setEmail(session?.user.email ?? rememberedEmail())
    setUserId(session?.user.id ?? '')
    setNewAccount(session ? isNewAccount(session.user) : false)
    let pin: PinState = 'none'
    let fresh = false
    if (session) {
      const at = signedInAt(session.access_token)
      fresh = at > 0 && Date.now() - at < FRESH_MS
      // Just signed in: that is use, even if this device was idle for days.
      if (fresh && lastUse() < at) markUse(at)
      const answer = await within(client.rpc('my_pin_state'))
      if (answer === 'slow') return stay(NOTHING)
      if (answer.error) {
        // Cannot reach the database: keep the person where they were.
        return stay(answer.error)
      }
      pin = answer.data as PinState
    }
    const next = signInStatus({
      hasSession: Boolean(session),
      pinState: pin,
      lastUse: lastUse(),
      now: Date.now(),
      unlockedInThisTab: isUnlocked(),
      lockAfterMs: LOCK_AFTER_MS,
      expireAfterMs: EXPIRE_AFTER_MS,
    })
    if (next === 'expired') return expire()
    // Locked, or taken away: the mark on this device goes with it.
    if (session && pin !== 'set') void forgetPin(session.user.id)
    // Email just confirmed, and the PIN is locked or forgotten: a new PIN.
    if (fresh && (next === 'confirm-email' || (next === 'locked' && forgetting.current))) {
      setStatus('needs-pin')
      return
    }
    if (next === 'locked' && forgetting.current) {
      setStatus('confirm-email')
      return
    }
    setStatus(next)
  }, [client, setNotice])

  // First look, and again whenever Supabase signs somebody in or out (the
  // link in the email signs in this way).
  useEffect(() => {
    if (!client) return
    // After this render, never during it (React's rule for effects).
    void Promise.resolve().then(refresh)
    const { data } = client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT') void refresh()
    })
    return () => data.subscription.unsubscribe()
  }, [client, refresh])

  // Any tap or key counts as use; a check every 30 seconds locks when idle.
  useEffect(() => {
    if (status !== 'ready') return
    const used = () => markUse()
    window.addEventListener('pointerdown', used)
    window.addEventListener('keydown', used)
    const timer = window.setInterval(() => {
      if (Date.now() - lastUse() > LOCK_AFTER_MS) {
        setUnlocked(false)
        void refresh()
      }
    }, 30_000)
    return () => {
      window.removeEventListener('pointerdown', used)
      window.removeEventListener('keydown', used)
      window.clearInterval(timer)
    }
  }, [status, refresh])

  // ===== 4. The actions ======================================================
  const requestCode = useCallback(
    async (typed: string) => {
      if (!client) return 'Sign in is not set up on this build.'
      setNotice(null)
      const { error } = await client.auth.signInWithOtp({
        email: typed,
        options: { shouldCreateUser: true, emailRedirectTo: `${location.origin}/sign-in/` },
      })
      if (!error) {
        rememberEmail(typed)
        setEmail(typed)
      }
      return say(error)
    },
    [client, setNotice],
  )

  const verifyCode = useCallback(
    async (typed: string, code: string) => {
      if (!client) return 'Sign in is not set up on this build.'
      const { error } = await client.auth.verifyOtp({ email: typed, token: code, type: 'email' })
      if (error) return say(error)
      markUse()
      await refresh()
      return null
    },
    [client, refresh],
  )

  const setPin = useCallback(
    async (pin: string) => {
      if (!client) return 'Sign in is not set up on this build.'
      const { error } = await client.rpc('set_my_pin', { p_pin: pin })
      if (error) return say(error)
      forgetting.current = false
      setForgot(false)
      markUse()
      setUnlocked(true)
      const person = personHere()
      // Waited for: the page opened next would cut it off half way.
      if (person) await rememberPin(person.id, pin)
      await refresh()
      return null
    },
    [client, refresh],
  )

  const unlock = useCallback(
    async (pin: string): Promise<UnlockResult> => {
      if (!client) return 'offline'
      const person = personHere()
      // The database first, always. Only when it cannot be reached is the PIN
      // checked on this device.
      const answer = netOff() ? 'slow' : await within(client.rpc('check_my_pin', { p_pin: pin }))
      if (answer === 'slow' || (answer.error && noConnection(answer.error.message))) {
        if (!person) return 'offline'
        const here = await checkPinHere(person.id, pin)
        if (here !== 'ok') return here
        markUse()
        setUnlocked(true)
        setNotice(null)
        setUserId(person.id)
        setEmail(person.email || rememberedEmail())
        setStatus('ready')
        return 'ok'
      }
      const { data, error } = answer
      if (error) return 'offline'
      // Refused by the database: an old PIN must not open it here either. The
      // next right one is remembered again.
      if (person && data !== 'ok') await forgetPin(person.id)
      if (data === 'ok') {
        // Waited for: the page opened next would cut it off half way.
        if (person) await rememberPin(person.id, pin)
        markUse()
        setUnlocked(true)
        setNotice(null)
        await refresh()
        return 'ok'
      }
      if (data === 'locked') await refresh()
      return data === 'locked' ? 'locked' : 'wrong'
    },
    [client, refresh, setNotice],
  )

  const forgotPin = useCallback(() => {
    forgetting.current = true
    setForgot(true)
    setStatus('confirm-email')
  }, [])

  const cancelForgotPin = useCallback(() => {
    forgetting.current = false
    setForgot(false)
    void refresh()
  }, [refresh])

  const lock = useCallback(() => {
    setUnlocked(false)
    // At once, before the network answers: nobody reads on after Lock.
    setStatus((now) => (now === 'ready' ? 'locked' : now))
    void refresh()
  }, [refresh])

  const welcomed = useCallback(() => {
    // If it cannot be kept, the worst is a second Nice to meet you today.
    void client?.auth.updateUser({ data: { welcomed: true } }).catch(() => {})
  }, [client])

  const signOut = useCallback(async () => {
    if (userId) markLeft(userId)
    forgetting.current = false
    setForgot(false)
    setNotice(null)
    // Before the sign out, as above, and once more after it.
    forgetDevice()
    await forgetAll()
    if (client) await endSession(client)
    await forgetAll()
    setStatus('signed-out')
  }, [client, setNotice, userId])

  return (
    <AuthContext.Provider
      value={{
        status,
        email,
        userId,
        newAccount,
        welcomed,
        notice,
        client,
        requestCode,
        verifyCode,
        setPin,
        unlock,
        forgotPin,
        cancelForgotPin,
        canGoBackToPin: forgot,
        lock,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
