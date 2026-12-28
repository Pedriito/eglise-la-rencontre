import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ok, makeFakeSupabase } from '@/test/helpers/fakeSupabase'

// Même montage que `getPlanDetail.test.ts` : `getStableCatalog` est construit au chargement du
// module via `unstable_cache(fn, keyParts, options)`, qu'on transforme en passe-plat pour que
// chaque test rejoue la vraie fonction (sans cache ni TTL) sur un faux client admin.
const { unstableCacheMock, createAdminClientMock } = vi.hoisted(() => ({
  unstableCacheMock: vi.fn((fn: (...a: unknown[]) => unknown) => fn),
  createAdminClientMock: vi.fn(),
}))

vi.mock('next/cache', () => ({
  unstable_cache: unstableCacheMock,
  revalidatePath: vi.fn(),
  revalidateTag: vi.fn(),
  refresh: vi.fn(),
}))

vi.mock('@/lib/supabase/admin', () => ({
  createAdminClient: createAdminClientMock,
}))

const { getPlanDetail, INVITE_EXT_ID } = await import('./getPlanDetail')

// ---------------------------------------------------------------------------
// Faux client qui enregistre AUSSI les filtres appliqués
// ---------------------------------------------------------------------------
// `makeFakeSupabase` ignore les filtres (il sert des fixtures en FIFO par table) : pour
// verrouiller des exclusions côté requête (`.neq('status', 'declined')`, bornes de mois...),
// on enveloppe son builder pour mémoriser les appels chaînés, requête par requête.
type RecordedQuery = { table: string; calls: { method: string; args: unknown[] }[] }

const CHAINABLE = ['select', 'eq', 'neq', 'gte', 'lt', 'lte', 'in', 'order', 'limit', 'range'] as const

function makeRecordingSupabase(queues: Parameters<typeof makeFakeSupabase>[0]) {
  const inner = makeFakeSupabase(queues)
  const queries: RecordedQuery[] = []

  function from(table: string) {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const base: any = inner.from(table)
    const entry: RecordedQuery = { table, calls: [] }
    queries.push(entry)

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const recorder: any = {
      single: () => base.single(),
      maybeSingle: () => base.maybeSingle(),
      then: (resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) =>
        base.then(resolve, reject),
    }
    for (const method of CHAINABLE) {
      recorder[method] = (...args: unknown[]) => {
        entry.calls.push({ method, args })
        base[method](...args)
        return recorder
      }
    }
    return recorder
  }

  return { from, queries }
}

/** N-ième requête (0-indexée) émise sur une table donnée. */
function queryAt(queries: RecordedQuery[], table: string, index: number) {
  return queries.filter(q => q.table === table)[index]
}

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------
const POS_CHANT = { id: 'pos-chant', name: 'Chant lead', archived: false }
const POS_ORDI = { id: 'pos-ordi', name: 'Ordi - clic/track', archived: true }
/** Poste sans la colonne `archived` (migration 021 pas encore appliquée) : doit rester visible. */
const POS_SON = { id: 'pos-son', name: 'Son' }

const TEAM_LOUANGE = {
  id: 'team-louange', name: 'Louange', allows_guests: false, is_coordination: false,
  hide_positions: false, is_prayer_meeting: false, positions: [POS_CHANT, POS_ORDI, POS_SON],
}
const TEAM_PROD = {
  id: 'team-prod', name: 'Production', allows_guests: false, is_coordination: false,
  hide_positions: false, is_prayer_meeting: false, positions: [],
}
const TEAM_PRIERE = {
  id: 'team-priere', name: 'Réunion de prière', allows_guests: true, is_coordination: false,
  hide_positions: false, is_prayer_meeting: true, positions: [],
}
const TEAM_COORD = {
  id: 'team-coord', name: 'Coordination', allows_guests: false, is_coordination: true,
  hide_positions: false, is_prayer_meeting: false, positions: [],
}

const ALICE = { id: 'user-alice', first_name: 'Alice', last_name: 'Martin', desired_frequency: '2x/mois' }
const BOB = { id: 'user-bob', first_name: 'Bob', last_name: 'Durand', desired_frequency: null }
/** Profil dont la colonne `desired_frequency` n'est pas renseignée du tout. */
const CLARA = { id: 'user-clara', first_name: 'Clara', last_name: 'Petit' }

/** Alice : Louange + Production. Bob : Production. Clara : aucune équipe. */
const MEMBERSHIPS = [
  { user_id: 'user-alice', team_id: 'team-louange' },
  { user_id: 'user-alice', team_id: 'team-prod' },
  { user_id: 'user-bob', team_id: 'team-prod' },
]

const MEMBER_POSITIONS = [
  { user_id: 'user-alice', position_id: 'pos-chant' },
  { user_id: 'user-bob', position_id: 'pos-chant' },
  { user_id: 'user-clara', position_id: 'pos-son' },
]

const PLAN = {
  id: 'plan-1',
  title: 'Culte du dimanche',
  service_date: '2026-06-07T10:00:00.000Z',
  notes: null,
  plan_type: 'sunday_service',
  team_ids: null as string[] | null,
  excluded_position_ids: null,
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function assignment(over: Record<string, any> = {}) {
  return {
    id: 'a1',
    status: 'confirmed',
    user_id: 'user-alice',
    position_id: null,
    team_id: null,
    external_name: null,
    external_email: null,
    invitation_sent_at: null,
    profiles: { first_name: 'Alice', last_name: 'Martin' },
    positions: null,
    ...over,
  }
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Rows = Record<string, any>[]

type Scenario = {
  plan?: Record<string, unknown>
  assignments?: Rows
  teams?: Rows
  /** Réponses successives de la table `teams` (remplace `teams`) — pour simuler un échec puis un repli. */
  teamsResponses?: Parameters<typeof makeFakeSupabase>[0][string]
  profiles?: Rows
  teamMembers?: Rows
  memberPositions?: Rows
  blockouts?: Rows
  recentPlans?: Rows
  monthPlans?: Rows
  recentAssignments?: Rows
  monthAssignments?: Rows
  userId?: string
  isAdmin?: boolean
  /** Admin OU éditeur ; par défaut = `isAdmin` (comme la signature de `getPlanDetail`). */
  canManage?: boolean
}

/** Joue `getPlanDetail` sur un scénario complet et renvoie le résultat + les requêtes observées.
 *  Les files FIFO respectent l'ordre d'émission du code source :
 *  `plans` = [plan courant, plans récents (60 j), plans du mois],
 *  `plan_assignments` = [affectations du plan, affectations récentes, affectations du mois]. */
async function runPlanDetail(scenario: Scenario = {}) {
  const s = {
    plan: PLAN,
    assignments: [] as Rows,
    teams: [TEAM_LOUANGE, TEAM_PROD, TEAM_PRIERE, TEAM_COORD] as Rows,
    profiles: [ALICE, BOB, CLARA] as Rows,
    teamMembers: MEMBERSHIPS as Rows,
    memberPositions: MEMBER_POSITIONS as Rows,
    blockouts: [] as Rows,
    recentPlans: [{ id: 'plan-recent' }] as Rows,
    monthPlans: [{ id: 'plan-mois' }] as Rows,
    recentAssignments: [] as Rows,
    monthAssignments: [] as Rows,
    userId: 'user-alice',
    isAdmin: false,
    ...scenario,
  }

  // Client service : catalogue stable + indisponibilités (lues ici, avec le client service, pour
  // contourner la RLS et le plafond de 1000 lignes — voir lib/availability.ts).
  const admin = makeRecordingSupabase({
    teams: s.teamsResponses ?? [ok(s.teams)],
    profiles: [ok(s.profiles)],
    team_members: [ok(s.teamMembers)],
    member_positions: [ok(s.memberPositions)],
    songs: [ok([])],
    recurring_announcements: [ok([])],
    blockout_dates: [ok(s.blockouts)],
  })
  createAdminClientMock.mockReturnValue(admin)

  const supabase = makeRecordingSupabase({
    plans: [ok(s.plan), ok(s.recentPlans), ok(s.monthPlans)],
    plan_assignments: [ok(s.assignments), ok(s.recentAssignments), ok(s.monthAssignments)],
    plan_songs: [ok([])],
    plan_announcements: [ok([])],
    plan_sermons: [ok([])],
    plan_videos: [ok([])],
  })

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const result = await getPlanDetail(supabase as any, 'plan-1', s.userId, s.isAdmin, scenario.canManage)
  return { result: result!, queries: supabase.queries, adminQueries: admin.queries }
}

beforeEach(() => {
  createAdminClientMock.mockReset()
})

// ---------------------------------------------------------------------------
describe('isMyTeam', () => {
  it('est vrai pour une équipe dont le viewer est membre, même sans aucune affectation sur ce service', async () => {
    // Régression : le dépliage automatique se basait sur « avoir une affectation sur ce service »,
    // donc une équipe encore vide (Production) ne se dépliait jamais pour ses propres membres.
    const { result } = await runPlanDetail({ userId: 'user-alice', assignments: [] })

    const prod = result.teams.find(t => t.id === 'team-prod')!
    expect(prod.assignments).toHaveLength(0)
    expect(prod.isMyTeam).toBe(true)
  })

  it('est faux pour une équipe où le viewer est seulement affecté sans en être membre', async () => {
    const { result } = await runPlanDetail({
      userId: 'user-clara',
      assignments: [assignment({
        user_id: 'user-clara',
        position_id: 'pos-chant',
        profiles: { first_name: 'Clara', last_name: 'Petit' },
        positions: { id: 'pos-chant', name: 'Chant lead', team_id: 'team-louange' },
      })],
    })

    const louange = result.teams.find(t => t.id === 'team-louange')!
    expect(louange.assignments).toHaveLength(1)
    expect(louange.assignments[0].user_id).toBe('user-clara')
    expect(louange.isMyTeam).toBe(false)
  })

  it('est faux pour une équipe dont le viewer n’est ni membre ni affecté', async () => {
    const { result } = await runPlanDetail({ userId: 'user-alice' })

    expect(result.teams.find(t => t.id === 'team-priere')!.isMyTeam).toBe(false)
    expect(result.teams.find(t => t.id === 'team-coord')!.isMyTeam).toBe(false)
  })
})

// ---------------------------------------------------------------------------
describe('postes archivés (migration 021)', () => {
  it('exclut les postes archivés des créneaux à pourvoir et de leurs pools de candidats', async () => {
    const { result } = await runPlanDetail()

    const louange = result.teams.find(t => t.id === 'team-louange')!
    // `pos-son` n'a pas la colonne `archived` : rétrocompatible, il reste proposé.
    expect(louange.positions.map(p => p.id)).toEqual(['pos-chant', 'pos-son'])
    expect(Object.keys(louange.candidatesByPosition)).toEqual(['pos-chant', 'pos-son'])
    expect(louange.candidatesByPosition['pos-ordi']).toBeUndefined()
  })

  it('continue d’afficher une affectation déjà enregistrée sur un poste archivé', async () => {
    const { result } = await runPlanDetail({
      assignments: [assignment({
        id: 'a-archivee',
        position_id: 'pos-ordi',
        positions: { id: 'pos-ordi', name: 'Ordi - clic/track', team_id: 'team-louange' },
      })],
    })

    const louange = result.teams.find(t => t.id === 'team-louange')!
    expect(louange.assignments.map(a => a.id)).toEqual(['a-archivee'])
    expect(louange.assignments[0].positions!.id).toBe('pos-ordi')
    // ...sans pour autant faire réapparaître le poste comme créneau à pourvoir.
    expect(louange.positions.map(p => p.id)).not.toContain('pos-ordi')
  })
})

// ---------------------------------------------------------------------------
describe('servedThisMonth et desired_frequency des candidats', () => {
  afterEach(() => {
    vi.useRealTimers()
  })

  it('compte les services du mois indépendamment de la charge des 60 derniers jours', async () => {
    const { result } = await runPlanDetail({
      recentAssignments: [
        { user_id: 'user-alice' }, { user_id: 'user-alice' }, { user_id: 'user-alice' },
        { user_id: 'user-bob' },
      ],
      monthAssignments: [{ user_id: 'user-alice' }, { user_id: 'user-alice' }],
    })

    const prod = result.teams.find(t => t.id === 'team-prod')!
    expect(prod.candidateProfiles.map(p => p.id)).toEqual(['user-alice', 'user-bob'])
    expect(prod.candidateProfiles[0]).toMatchObject({ recentCount: 3, servedThisMonth: 2 })
    expect(prod.candidateProfiles[1]).toMatchObject({ recentCount: 1, servedThisMonth: 0 })
  })

  it('remonte le rythme souhaité du profil, et null quand il n’est pas renseigné', async () => {
    const { result } = await runPlanDetail({
      // Équipe sans membres déclarés : le pool retombe sur tous les profils.
      teamMembers: [],
    })

    const prod = result.teams.find(t => t.id === 'team-prod')!
    expect(prod.candidateProfiles.map(p => p.desired_frequency)).toEqual(['2x/mois', null, null])
  })

  it('exclut les affectations refusées et l’invité externe du comptage du mois', async () => {
    const { queries } = await runPlanDetail()

    const monthAssignmentsQuery = queryAt(queries, 'plan_assignments', 2)
    expect(monthAssignmentsQuery.calls).toContainEqual({ method: 'neq', args: ['status', 'declined'] })
    expect(monthAssignmentsQuery.calls).toContainEqual({ method: 'neq', args: ['user_id', INVITE_EXT_ID] })
    expect(monthAssignmentsQuery.calls).toContainEqual({ method: 'in', args: ['plan_id', ['plan-mois']] })

    // La requête des 60 derniers jours, elle, exclut l'invité externe mais pas les refus.
    const recentAssignmentsQuery = queryAt(queries, 'plan_assignments', 1)
    expect(recentAssignmentsQuery.calls).toContainEqual({ method: 'neq', args: ['user_id', INVITE_EXT_ID] })
    expect(recentAssignmentsQuery.calls).not.toContainEqual({ method: 'neq', args: ['status', 'declined'] })
  })

  it('borne le comptage aux services du mois calendaire courant', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-15T12:00:00Z'))

    const { queries } = await runPlanDetail()

    const monthPlansQuery = queryAt(queries, 'plans', 2)
    const bounds = monthPlansQuery.calls.filter(c => c.method === 'gte' || c.method === 'lt')
    // Les bornes doivent correspondre au mois calendaire LOCAL. Une construction via
    // `new Date(y, m, 1).toISOString()` convertirait minuit local (Europe/Paris) en UTC et
    // reculerait les deux bornes d'un jour — le compteur incluait alors le dernier jour du
    // mois précédent et ignorait le dernier jour du mois courant.
    expect(bounds).toEqual([
      { method: 'gte', args: ['service_date', '2026-09-01'] },
      { method: 'lt', args: ['service_date', '2026-10-01'] },
    ])
  })

  it('ne compte aucun service du mois quand aucun plan n’est trouvé sur la période', async () => {
    const { result, queries } = await runPlanDetail({
      monthPlans: [],
      monthAssignments: [{ user_id: 'user-alice' }],
    })

    // Sans plan sur le mois, la requête d'affectations du mois n'est même pas émise.
    expect(queries.filter(q => q.table === 'plan_assignments')).toHaveLength(2)
    const prod = result.teams.find(t => t.id === 'team-prod')!
    expect(prod.candidateProfiles.every(p => p.servedThisMonth === 0)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
describe('visible', () => {
  it('masque une équipe dont le viewer n’est ni admin, ni coordinateur, ni membre', async () => {
    const { result } = await runPlanDetail({ userId: 'user-alice', isAdmin: false })

    expect(result.teams.find(t => t.id === 'team-louange')!.visible).toBe(true)
    expect(result.teams.find(t => t.id === 'team-priere')!.visible).toBe(false)
    expect(result.teams.find(t => t.id === 'team-coord')!.visible).toBe(false)
  })

  it('rend toutes les équipes visibles pour un admin', async () => {
    const { result } = await runPlanDetail({ userId: 'user-clara', isAdmin: true })

    expect(result.teams.every(t => t.visible)).toBe(true)
    // Visible ne veut pas dire « mon équipe » : l'admin n'est membre d'aucune.
    expect(result.teams.every(t => !t.isMyTeam)).toBe(true)
  })

  it('rend toutes les équipes visibles pour un coordinateur affecté sur ce service', async () => {
    const { result } = await runPlanDetail({
      userId: 'user-clara',
      isAdmin: false,
      assignments: [assignment({
        user_id: 'user-clara',
        team_id: 'team-coord',
        profiles: { first_name: 'Clara', last_name: 'Petit' },
      })],
    })

    expect(result.teams.every(t => t.visible)).toBe(true)
  })
})

// ---------------------------------------------------------------------------
describe('filtrage des équipes du service', () => {
  it('ne retourne que les équipes listées dans plan.team_ids', async () => {
    const { result } = await runPlanDetail({
      plan: { ...PLAN, team_ids: ['team-prod', 'team-coord'] },
    })

    expect(result.teams.map(t => t.id)).toEqual(['team-prod', 'team-coord'])
  })

  it('retourne toutes les équipes quand plan.team_ids est nul ou vide', async () => {
    const { result: sansListe } = await runPlanDetail({ plan: { ...PLAN, team_ids: null } })
    expect(sansListe.teams.map(t => t.id)).toEqual(['team-louange', 'team-prod', 'team-priere', 'team-coord'])

    const { result: listeVide } = await runPlanDetail({ plan: { ...PLAN, team_ids: [] } })
    expect(listeVide.teams.map(t => t.id)).toEqual(['team-louange', 'team-prod', 'team-priere', 'team-coord'])
  })

  it('ne retourne que les équipes de prière pour un service de type prayer_meeting', async () => {
    const { result } = await runPlanDetail({
      // team_ids est ignoré : le type de service prime.
      plan: { ...PLAN, plan_type: 'prayer_meeting', team_ids: ['team-louange'] },
    })

    expect(result.teams.map(t => t.id)).toEqual(['team-priere'])
  })
})

// ---------------------------------------------------------------------------
describe('indisponibilités déclarées', () => {
  const blockout = (user_id: string, start_date: string, end_date = start_date) => ({ user_id, start_date, end_date })
  const BLOCKOUT_ARGS = (adminQueries: RecordedQuery[]) => queryAt(adminQueries, 'blockout_dates', 0).calls

  it('marque indisponibles (candidats ET affectés) les bénévoles dont une indispo couvre le jour du service', async () => {
    const { result } = await runPlanDetail({
      canManage: true,
      blockouts: [blockout('user-alice', '2026-06-07'), blockout('user-bob', '2026-06-08', '2026-06-10')],
      assignments: [assignment({
        position_id: 'pos-chant',
        positions: { id: 'pos-chant', name: 'Chant lead', team_id: 'team-louange' },
      })],
    })

    const louange = result.teams.find(t => t.id === 'team-louange')!
    expect(louange.assignments[0].unavailable).toBe(true)
    const prod = result.teams.find(t => t.id === 'team-prod')!
    const alice = prod.candidateProfiles.find(p => p.id === 'user-alice')!
    const bob = prod.candidateProfiles.find(p => p.id === 'user-bob')!
    expect(alice.unavailable).toBe(true)
    expect(bob.unavailable).toBe(false) // indispo qui commence le lendemain du service
  })

  it('interroge le jour du service EN HEURE DE PARIS : un culte à 00h30 est rattaché au bon jour', async () => {
    // 2026-06-06T22:30Z = dimanche 7 juin 00h30 à Paris (CEST). Lu en UTC, ce serait le 6.
    const { adminQueries, result } = await runPlanDetail({
      canManage: true,
      plan: { ...PLAN, service_date: '2026-06-06T22:30:00.000Z' },
      blockouts: [blockout('user-alice', '2026-06-07')],
    })

    const args = BLOCKOUT_ARGS(adminQueries)
    expect(args).toContainEqual({ method: 'lte', args: ['start_date', '2026-06-07'] })
    expect(args).toContainEqual({ method: 'gte', args: ['end_date', '2026-06-07'] })
    expect(result.teams.find(t => t.id === 'team-prod')!.candidateProfiles.find(p => p.id === 'user-alice')!.unavailable).toBe(true)
  })

  it('un gestionnaire lit les indispos de TOUS les bénévoles (aucun filtre user_id)', async () => {
    const { adminQueries } = await runPlanDetail({ canManage: true, blockouts: [] })

    expect(BLOCKOUT_ARGS(adminQueries).some(c => c.method === 'in')).toBe(false)
  })

  it('un simple bénévole ne lit QUE ses propres indispos (confidentialité préservée)', async () => {
    const { adminQueries } = await runPlanDetail({ userId: 'user-alice', isAdmin: false, canManage: false, blockouts: [] })

    expect(BLOCKOUT_ARGS(adminQueries)).toContainEqual({ method: 'in', args: ['user_id', ['user-alice']] })
  })

  it('un éditeur (canManage sans être admin) voit toutes les indispos', async () => {
    const { adminQueries } = await runPlanDetail({ isAdmin: false, canManage: true })

    expect(BLOCKOUT_ARGS(adminQueries).some(c => c.method === 'in')).toBe(false)
  })

  it("ne lit jamais les indispos avec le client « cookie » (RLS : invisibles pour un bénévole sans église)", async () => {
    const { queries } = await runPlanDetail({ canManage: true })

    expect(queries.some(q => q.table === 'blockout_dates')).toBe(false)
  })

  it("si la lecture des indispos échoue, la page s'affiche quand même (la garde serveur reste fermée)", async () => {
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    createAdminClientMock.mockReturnValue(makeFakeSupabase({
      teams: [ok([TEAM_PROD])], profiles: [ok([ALICE])], team_members: [ok([])], member_positions: [ok([])],
      songs: [ok([])], recurring_announcements: [ok([])],
      blockout_dates: [{ data: null, error: { message: 'connection reset' } }],
    }))
    const supabase = makeFakeSupabase({
      plans: [ok(PLAN), ok([]), ok([])], plan_assignments: [ok([]), ok([]), ok([])],
      plan_songs: [ok([])], plan_announcements: [ok([])], plan_sermons: [ok([])], plan_videos: [ok([])],
    })

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const result = await getPlanDetail(supabase as any, 'plan-1', 'user-alice', true)

    expect(result).not.toBeNull()
    expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('indisponibilités'), 'connection reset')
    errorSpy.mockRestore()
  })
})

// ---------------------------------------------------------------------------
describe('postes ouverts à plusieurs bénévoles (allow_multiple)', () => {
  const choriste = (extra: Record<string, unknown> = {}) => ({ id: 'pos-choriste', name: 'Choriste', archived: false, ...extra })
  const piano = (extra: Record<string, unknown> = {}) => ({ id: 'pos-piano', name: 'Piano', archived: false, ...extra })
  const teamWith = (positions: Rows) => ({ ...TEAM_LOUANGE, positions })

  /** Réponse PostgREST quand la colonne n'existe pas (migration 012 non appliquée). */
  const missingColumn = { data: null, error: { message: 'column positions_1.allow_multiple does not exist', code: '42703' } }

  function louangePositions(result: Awaited<ReturnType<typeof runPlanDetail>>['result']) {
    return Object.fromEntries(result.teams.find(t => t.id === 'team-louange')!.positions.map(p => [p.name, p.allow_multiple]))
  }

  it('sélectionne allow_multiple et reprend la valeur de la base telle quelle', async () => {
    const { result, adminQueries } = await runPlanDetail({
      teams: [teamWith([choriste({ allow_multiple: true }), piano({ allow_multiple: false })])],
    })

    expect(louangePositions(result)).toEqual({ Choriste: true, Piano: false })
    const teamsQueries = adminQueries.filter(q => q.table === 'teams')
    expect(teamsQueries).toHaveLength(1)
    expect(JSON.stringify(teamsQueries[0].calls)).toContain('allow_multiple')
  })

  it('un poste « Choriste » laissé à false (valeur par défaut) accepte quand même plusieurs personnes', async () => {
    const { result } = await runPlanDetail({ teams: [teamWith([choriste({ allow_multiple: false })])] })
    expect(louangePositions(result)).toEqual({ Choriste: true })
  })

  it('colonne absente en base : retombe sur une sélection sans elle ET garde Chorale/Choriste multi-bénévoles', async () => {
    // Situation réelle de la prod : migration 012 jamais appliquée. Sans repli, la requête
    // `teams` échouait en bloc (équipes vides) ou le desktop n'offrait plus de 2e choriste.
    const { result, adminQueries } = await runPlanDetail({
      teamsResponses: [
        missingColumn as never,
        ok([teamWith([choriste(), { id: 'pos-chorale', name: 'Chorale', archived: false }, piano()])]),
      ],
    })

    expect(louangePositions(result)).toEqual({ Choriste: true, Chorale: true, Piano: false })
    const teamsQueries = adminQueries.filter(q => q.table === 'teams')
    expect(teamsQueries).toHaveLength(2)
    expect(JSON.stringify(teamsQueries[0].calls)).toContain('allow_multiple')
    expect(JSON.stringify(teamsQueries[1].calls)).not.toContain('allow_multiple')
    // L'équipe reste exploitable (le catalogue n'est pas vidé par l'échec de la 1re requête).
    expect(result.teams.find(t => t.id === 'team-louange')).toBeDefined()
  })

  it('une autre erreur de base n\'est pas retentée (pas de masquage d\'une vraie panne)', async () => {
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { adminQueries } = await runPlanDetail({
      teamsResponses: [{ data: null, error: { message: 'connection reset' } }],
    })
    expect(adminQueries.filter(q => q.table === 'teams')).toHaveLength(1)
    expect(errSpy).toHaveBeenCalled()
    errSpy.mockRestore()
  })

  it('un poste multi déjà occupé reste proposé aux AUTRES bénévoles qualifiés, jamais à celui déjà affecté dessus', async () => {
    const { result } = await runPlanDetail({
      userId: 'user-alice',
      isAdmin: true,
      teams: [teamWith([choriste({ allow_multiple: true })])],
      teamMembers: [
        { user_id: 'user-alice', team_id: 'team-louange' },
        { user_id: 'user-bob', team_id: 'team-louange' },
        { user_id: 'user-clara', team_id: 'team-louange' },
      ],
      memberPositions: [
        { user_id: 'user-alice', position_id: 'pos-choriste' },
        { user_id: 'user-bob', position_id: 'pos-choriste' },
        { user_id: 'user-clara', position_id: 'pos-choriste' },
      ],
      assignments: [assignment({
        id: 'a-alice', user_id: 'user-alice', position_id: 'pos-choriste', team_id: 'team-louange',
        positions: { id: 'pos-choriste', name: 'Choriste', team_id: 'team-louange' },
      })],
    } as never)

    const louange = result.teams.find(t => t.id === 'team-louange')!
    expect(louange.candidatesByPosition['pos-choriste'].map(p => p.id)).toEqual(['user-bob', 'user-clara'])
  })
  // -------------------------------------------------------------------------
  // Équipe Production : plusieurs cadreurs (caméras) sur un même service (migration 023).
  // -------------------------------------------------------------------------
  describe('équipe Production : poste Cadreur', () => {
    const cadreur = (extra: Record<string, unknown> = {}) => ({ id: 'pos-cadreur', name: 'Cadreur', archived: false, ...extra })
    const prodWith = (positions: Rows) => ({ ...TEAM_PROD, positions })
    const prodPositions = (result: Awaited<ReturnType<typeof runPlanDetail>>['result']) =>
      Object.fromEntries(result.teams.find(t => t.id === 'team-prod')!.positions.map(p => [p.name, p.allow_multiple]))

    it('Cadreur est ouvert à plusieurs bénévoles quand la base le dit', async () => {
      const { result } = await runPlanDetail({ teams: [prodWith([cadreur({ allow_multiple: true })])] })
      expect(prodPositions(result)).toEqual({ Cadreur: true })
    })

    it('colonne absente en base (prod) : Cadreur reste multi-bénévoles grâce au repli par nom', async () => {
      const { result } = await runPlanDetail({
        teamsResponses: [missingColumn as never, ok([prodWith([cadreur(), { id: 'pos-regie', name: 'Régie', archived: false }])])],
      })
      expect(prodPositions(result)).toEqual({ Cadreur: true, Régie: false })
    })

    it('plusieurs cadreurs déjà affectés : chacun reste affiché et reste exclu des candidats, les autres qualifiés restent proposés', async () => {
      const cadreurAssignment = (id: string, userId: string, first: string) => assignment({
        id, user_id: userId, position_id: 'pos-cadreur', team_id: 'team-prod',
        profiles: { first_name: first, last_name: 'X' },
        positions: { id: 'pos-cadreur', name: 'Cadreur', team_id: 'team-prod' },
      })
      const { result } = await runPlanDetail({
        userId: 'user-alice',
        isAdmin: true,
        teams: [prodWith([cadreur({ allow_multiple: true })])],
        teamMembers: [
          { user_id: 'user-alice', team_id: 'team-prod' },
          { user_id: 'user-bob', team_id: 'team-prod' },
          { user_id: 'user-clara', team_id: 'team-prod' },
        ],
        memberPositions: [
          { user_id: 'user-alice', position_id: 'pos-cadreur' },
          { user_id: 'user-bob', position_id: 'pos-cadreur' },
          { user_id: 'user-clara', position_id: 'pos-cadreur' },
        ],
        assignments: [
          cadreurAssignment('a-alice', 'user-alice', 'Alice'),
          cadreurAssignment('a-bob', 'user-bob', 'Bob'),
        ],
      } as never)

      const prod = result.teams.find(t => t.id === 'team-prod')!
      expect(prod.assignments.filter(a => a.position_id === 'pos-cadreur').map(a => a.user_id).sort())
        .toEqual(['user-alice', 'user-bob'])
      expect(prod.candidatesByPosition['pos-cadreur'].map(p => p.id)).toEqual(['user-clara'])
    })
  })
})

describe('getPlanDetail — équipes proposées par le crayon', () => {
  const offered = async (plan_type: string) => {
    const { result } = await runPlanDetail({ plan: { ...PLAN, plan_type, team_ids: ['team-coord'] } })
    return result!.availableTeams.map(t => t.id)
  }

  it('propose TOUTES les équipes sur un culte, y compris celles qui servent aussi à la prière', async () => {
    expect(await offered('sunday_service')).toEqual(['team-louange', 'team-prod', 'team-priere', 'team-coord'])
  })

  it('se limite aux équipes de prière sur une réunion de prière', async () => {
    expect(await offered('prayer_meeting')).toEqual(['team-priere'])
  })
})
