export const CLE_OUVERTURE = 'ouverture-vue'

/**
 * Joue l'animation d'ouverture, sur téléphone uniquement, une seule fois par lancement de l'appli : `sessionStorage`
 * survit aux rechargements et aux changements de page, mais pas à la fermeture de l'appli.
 *
 * Cette fonction est aussi injectée telle quelle dans le HTML (voir Ouverture.tsx) pour
 * s'exécuter avant le premier affichage : elle ne doit dépendre de rien d'extérieur.
 */
export function lancerOuverture(el: HTMLElement | null, cle: string) {
  if (!el) return
  // Téléphone : écran tactile dont le petit côté fait moins de 600px (portrait ou paysage).
  if (!matchMedia('(pointer: coarse) and (max-width: 599px), (pointer: coarse) and (max-height: 599px)').matches) return
  // Pages ouvertes depuis un e-mail (réponse, activation…) : on ne fait pas patienter.
  if (/^\/benevoles\/(repondre|activer|auth|set-password|rejoindre)/.test(location.pathname)) return
  try {
    if (sessionStorage.getItem(cle)) return
    sessionStorage.setItem(cle, '1')
  } catch {
    return // stockage inaccessible : mieux vaut aucune animation qu'une animation à chaque page
  }

  el.dataset.etat = 'joue'
  // Un appui passe l'animation.
  el.addEventListener('pointerdown', () => { el.dataset.etat = 'sortie' })
  // Seul le fondu final porte sur le conteneur lui-même ; les autres animations viennent des enfants.
  el.addEventListener('animationend', (e) => { if (e.target === el) delete el.dataset.etat })
}
