// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/live.ts: the TV's live line to its venue (BUILD 3.3, worker/src/live.ts).
 *
 * Why: when a guest is checked in, the venue's line says "look" and the TV
 * asks again at once, so the welcome appears in under a second instead of
 * within a minute. While the line is up the TV asks far less often, which
 * keeps every hotel on Cloudflare's free daily allowance for longer. The
 * line is only a doorbell: the TV still asks the Worker for everything it
 * shows, so a lost word, a dropped line or a TV that was off never matters.
 *
 * Never: put the key in the address (it travels as the WebSocket protocol,
 * "amara-tv, <key>"); treat anything that comes down the line as content;
 * reconnect in a tight loop.
 */

// How long to wait before trying again: 2 s, doubling to 60 s, with a
// little randomness so a hotel's TVs do not all knock at the same moment
// after the network comes back.
export function retryIn(tries: number): number {
  const base = Math.min(60_000, 2_000 * 2 ** Math.max(0, tries))
  return Math.round(base * (0.8 + Math.random() * 0.4))
}

// The TV says "ping" every 50 seconds, so the network does not drop a
// quiet line. The venue answers "pong" without waking (hibernation).
const PING_EVERY = 50_000

type Line = { close: () => void }

export function openLine(token: string, onLook: () => void, onUp: (up: boolean) => void): Line {
  let ws: WebSocket | null = null
  let ping: ReturnType<typeof setInterval> | undefined
  let retry: ReturnType<typeof setTimeout> | undefined
  let tries = 0
  let stopped = false

  const connect = () => {
    if (stopped) return
    const url = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/tv/live`
    try {
      ws = new WebSocket(url, ['amara-tv', token])
    } catch {
      again()
      return
    }
    ws.onopen = () => {
      tries = 0
      onUp(true)
      ping = setInterval(() => {
        if (ws?.readyState === WebSocket.OPEN) ws.send('ping')
      }, PING_EVERY)
    }
    ws.onmessage = (event) => {
      if (event.data === 'look') onLook()
    }
    ws.onclose = () => {
      clearInterval(ping)
      onUp(false)
      again()
    }
  }
  const again = () => {
    if (stopped) return
    clearTimeout(retry)
    retry = setTimeout(connect, retryIn(tries++))
  }

  connect()
  return {
    close: () => {
      stopped = true
      clearTimeout(retry)
      clearInterval(ping)
      if (ws) {
        ws.onclose = null
        ws.close()
      }
      onUp(false)
    },
  }
}
