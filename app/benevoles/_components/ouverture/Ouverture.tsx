'use client'

import { useLayoutEffect, useRef, type CSSProperties } from 'react'
import { CLE_OUVERTURE, lancerOuverture } from './lancerOuverture'
import styles from './Ouverture.module.css'

const ID = 'ouverture'
const DEVISE = 'Choisis la vie'

/** Axe du trait de public/logo.png, dans le sens de l'écriture. */
const TRACE =
  'M34 219.7C46.3 209.6 58.8 203.9 78.5 204.8C102.1 205.8 135.9 224.6 141.5 263.1C145.6 291.7 153.8 314.2 180.9 313.5C212.8 312.7 280.9 262.6 307.6 245.9C314.2 241.8 378.7 195.2 387.2 180.7C387.2 180.7 405.7 161.3 402 137C401.8 135.7 399.4 110.8 379.4 105.6C379.4 105.6 373.5 127.5 396.3 149.8C409.2 162.3 431.7 170.9 450.8 170.8C494.3 170.6 530.1 139 581.2 142.2C584.2 167.5 557.5 193.3 559.4 223.2C561.3 254.7 590.2 281.6 628.5 281.5C701.9 281.2 819.6 203.7 882.3 159.5C977.5 92.6 1078 31.9 1177.5 33.7C1280.7 35.7 1341.5 93.1 1366.3 137.8'

const SCRIPT = `(${lancerOuverture.toString()})(document.getElementById(${JSON.stringify(ID)}),${JSON.stringify(CLE_OUVERTURE)})`

/** Écran d'ouverture : le logo se dessine d'un trait, puis la devise se tape en dessous. */
export function Ouverture() {
  const ref = useRef<HTMLDivElement>(null)

  // Arrivée par navigation interne (depuis le site public) : le script du HTML n'a pas été exécuté.
  useLayoutEffect(() => { lancerOuverture(ref.current, CLE_OUVERTURE) }, [])

  return (
    <>
      <div ref={ref} id={ID} className={styles.ecran} aria-hidden="true" suppressHydrationWarning>
        <svg className={styles.logo} viewBox="0 0 1400 347" fill="none">
          <path className={styles.trait} d={TRACE} pathLength={1} />
        </svg>
        <p className={styles.devise}>
          {[...DEVISE].map((lettre, i) => (
            <span key={i} className={styles.lettre} style={{ '--i': i } as CSSProperties}>{lettre}</span>
          ))}
        </p>
      </div>
      {/* `text/plain` côté client : React avertit s'il rend un script exécutable. */}
      <script
        type={typeof window === 'undefined' ? 'text/javascript' : 'text/plain'}
        suppressHydrationWarning
        dangerouslySetInnerHTML={{ __html: SCRIPT }}
      />
    </>
  )
}
