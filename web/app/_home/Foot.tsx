// Copyright (c) 2026 StellaXafe Technologies Limited. All rights reserved.
/*
 * _home/Foot.tsx: the foot of the page: the places on it, sign in, the name as
 * wide as the screen and who made it.
 *
 * Never: link to a page that is not there yet (the policies come later).
 */
import { SignInLink } from '../SignInLink'
import { HELLO } from './contact'
import { Name } from './Name'
import { KINDS, WORDS } from './words'
import styles from './contact.module.css'

export function Foot() {
  return (
    <footer className={styles.foot}>
      <nav className={styles.footLinks} aria-label="Foot of the page">
        <a href="#top">Top of the page</a>
        {KINDS.map((kind) => (
          <a key={kind} href={WORDS[kind].path}>
            For {kind === 'lounge' ? 'lounges and bars' : `${kind}s`}
          </a>
        ))}
        <SignInLink />
        <a href={`mailto:${HELLO}`}>{HELLO}</a>
      </nav>
      <p className={styles.big} aria-hidden="true">
        amara<em>GUEST</em>
      </p>
      <p className={styles.small}>
        <span>Built by StellaXafe Technologies Limited</span>
        <span>
          © 2027 <Name />. The guests and the people pictured here are made up.
        </span>
      </p>
    </footer>
  )
}
