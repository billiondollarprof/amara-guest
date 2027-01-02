// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * tv/_concierge/PhoneCard.tsx: beside the Concierge's buttons, the QR code
 * that opens the same Concierge, and Private Opinions, on the guest's phone.
 *
 * Why: Anthony, 2026-12-28: "the QR code comes side by side with the
 * concierge interface ... not by the corner". And 2026-12-29: "more premium
 * ... with less text but understandable ... once someone sees". So: a
 * phone, three words, and the code in golden corners, as a camera shows it.
 *
 * Never: show in an empty room (there is no stay to order for); hold
 * anything but the stay's own address.
 */
import { Qr } from '../Qr'
import code from '../code.module.css'
import styles from './concierge.module.css'

export function PhoneCard({ address }: { address: string }) {
  return (
    <aside className={styles.phone} aria-label="On your phone">
      <p className={styles.phoneTitle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M8 2.5h8a1.5 1.5 0 0 1 1.5 1.5v16a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 20V4A1.5 1.5 0 0 1 8 2.5zM10.7 18.7h2.6" />
        </svg>
        Scan to order
      </p>
      <div className={code.paper}>
        <Qr value={address} label="QR code to order from your phone" />
      </div>
    </aside>
  )
}
