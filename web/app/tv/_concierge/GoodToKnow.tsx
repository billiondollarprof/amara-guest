// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/GoodToKnow.tsx: the Concierge's Good to know panel. The
 * Wi-Fi large, with a QR code a phone camera scans to join it, then the
 * meals, checkout and the numbers to dial (InfoStrip).
 *
 * Why: the Wi-Fi is what a guest asks the desk for first. Scanning beats
 * typing a password read off a TV across the room.
 *
 * Never: show the code when the hotel gave no Wi-Fi name.
 */
import type { Details } from '../link'
import { InfoStrip } from '../InfoStrip'
import { Qr } from '../Qr'
import styles from './concierge.module.css'

// The text a phone camera reads as "join this Wi-Fi" (the WIFI: QR form,
// with \ ; , : and " escaped).
export function wifiCode(name: string, password: string | null): string {
  const esc = (s: string) => s.replace(/([\;,:"])/g, '\\$1')
  return password
    ? `WIFI:T:WPA;S:${esc(name)};P:${esc(password)};;`
    : `WIFI:T:nopass;S:${esc(name)};;`
}

export function GoodToKnow({ details }: { details: Details | undefined }) {
  if (!details) return null
  return (
    <div className={styles.panel} aria-label="Good to know">
      {details.wifiName && (
        <div className={styles.wifi}>
          <figure className={styles.card}>
            <Qr
              value={wifiCode(details.wifiName, details.wifiPassword)}
              label="QR code to join the Wi-Fi"
            />
            <figcaption>Scan to join the Wi-Fi</figcaption>
          </figure>
          <dl className={styles.wifiWords}>
            <dt>Wi-Fi</dt>
            <dd>{details.wifiName}</dd>
            {details.wifiPassword && (
              <>
                <dt>Password</dt>
                <dd>{details.wifiPassword}</dd>
              </>
            )}
          </dl>
        </div>
      )}
      <InfoStrip details={{ ...details, wifiName: null, wifiPassword: null }} inline />
    </div>
  )
}
