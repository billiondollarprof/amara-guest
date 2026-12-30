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
import { Monogram } from '../Monogram'
import { QrCard } from '../QrCard'
import styles from './concierge.module.css'

const WIFI_SIGN =
  'M3 9.5a13 13 0 0 1 18 0M6.2 13a8.3 8.3 0 0 1 11.6 0M9.3 16.3a3.9 3.9 0 0 1 5.4 0M12 19.4h.01'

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
          <QrCard
            value={wifiCode(details.wifiName, details.wifiPassword)}
            label="QR code to join the Wi-Fi"
            title="Scan to join"
            seal={<Monogram sign={WIFI_SIGN} />}
          />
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
