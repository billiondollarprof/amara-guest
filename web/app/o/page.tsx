// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * o/page.tsx: Private Opinions, on the guest's phone, where the QR code on
 * a TV leads (PLAN.md item 6, BUILD 4.1). The address carries the stay's
 * or screen's code (/o/?c=...); Chat.tsx does the rest.
 *
 * Never: ask the guest to sign in, or for a name or phone.
 */
import { Chat } from './Chat'

export const metadata = { title: 'Private Opinions' }

export default function OpinionsPage() {
  return <Chat />
}
