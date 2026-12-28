/** Postes qui acceptent plusieurs bénévoles sur un même service.
 *
 *  Un poste est « multi » si la base le dit (`allow_multiple`, migrations 012 et 023) OU si son nom
 *  ou son équipe figure ci-dessous. Un `false` en base ne l'emporte pas : c'est la valeur par défaut
 *  de la colonne et aucun écran ne permet de la régler — un poste créé ou renommé après la migration
 *  resterait donc bloqué à une seule personne sur ordinateur, alors que le mobile en accepte plusieurs. */

/** Noms de postes, sans accent ni majuscule ; reconnus au singulier comme au pluriel. */
const MULTI_POSITION = /\b(chorales?|choristes?|cadreurs?|cadreuses?|hotes?|hotesses?|securite)\b/

/** Équipes dont TOUS les postes s'occupent à plusieurs. */
const MULTI_TEAMS: readonly string[] = ['accueil', 'securite']

const normalize = (name: string) => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()

export function isMultiPosition(positionName: string, teamName = ''): boolean {
  return MULTI_TEAMS.includes(normalize(teamName)) || MULTI_POSITION.test(normalize(positionName))
}

/** Garantit un `allow_multiple` booléen sur chaque poste de l'équipe `teamName`. */
export function withAllowMultiple<T extends { name: string; allow_multiple?: boolean | null }>(
  positions: T[],
  teamName?: string,
): (T & { allow_multiple: boolean })[] {
  return positions.map(p => ({
    ...p,
    allow_multiple: p.allow_multiple === true || isMultiPosition(p.name, teamName),
  }))
}
