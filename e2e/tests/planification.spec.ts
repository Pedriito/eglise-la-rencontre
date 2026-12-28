/** Planification : pas deux services du même type le même jour, et le crayon propose toutes les
 *  équipes. Les dates sont calculées à partir d'aujourd'hui pour ne pas périmer. */
import { test, expect, isDesktop, waitForServerAction } from './helpers'
import { db, createPlan, must } from '../lib/db.mjs'
import type { Page } from '@playwright/test'

/** "YYYY-MM-DD" dans `n` jours. */
const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10)

const allPlans = async () => must(await db.from('plans').select('id, title, plan_type, service_date, team_ids').order('service_date'), 'plans')

async function openNewService(admin: Page) {
  await admin.goto('/benevoles/admin/plans/nouveau')
  await expect(admin.getByRole('heading', { name: 'Nouveau service' })).toBeVisible({ timeout: 60_000 })
  // Attend l'hydratation : sans elle, le clic sur « Envoyer » ne passerait pas par React.
  await admin.waitForLoadState('networkidle')
}
const dateField = (p: Page) => p.locator('input[name="service_date"]')
const submit = (p: Page) => p.getByRole('button', { name: /Créer (le service|la répétition|\d+ services?)/ })
// Next.js pose aussi un élément `role="alert"` (annonceur de route), vide : on l'écarte.
const alertBox = (p: Page) => p.getByRole('alert').filter({ hasText: /\S/ })

test.describe('A. Date déjà présente', () => {
  test('A.1 formulaire : avertissement dès la saisie, bouton bloqué, puis création sur une date libre', async ({ refs, as }) => {
    await createPlan({ title: 'Culte existant', paris: `${inDays(30)}T10:00` })
    const admin = await as('admin')
    await openNewService(admin)

    await dateField(admin).fill(`${inDays(30)}T17:00`)
    await expect(alertBox(admin)).toContainText('Cette date est déjà présente : un culte est déjà planifié')
    await expect(submit(admin)).toBeDisabled()

    await dateField(admin).fill(`${inDays(37)}T10:00`)
    await expect(alertBox(admin)).toHaveCount(0)
    await submit(admin).click()
    await admin.waitForURL(/\/benevoles\/admin\/plans\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    expect(await allPlans()).toHaveLength(2)
  })

  test('A.2 service créé pendant que le formulaire est ouvert → refus du serveur, saisie conservée', async ({ refs, as }) => {
    const admin = await as('admin')
    await openNewService(admin)
    await dateField(admin).fill(`${inDays(30)}T10:00`)
    await admin.getByRole('checkbox', { name: 'Accueil' }).check()
    await admin.locator('textarea[name="notes"]').fill('Notes à conserver')
    await expect(submit(admin)).toBeEnabled()

    await createPlan({ title: 'Créé par un autre', paris: `${inDays(30)}T09:00` })
    await submit(admin).click()

    await expect(alertBox(admin)).toContainText('déjà présente')
    await expect(admin.getByRole('checkbox', { name: 'Accueil' })).toBeChecked()
    await expect(admin.locator('textarea[name="notes"]')).toHaveValue('Notes à conserver')
    await expect(dateField(admin)).toHaveValue(`${inDays(30)}T10:00`)
    expect(await allPlans()).toHaveLength(1)
  })

  test('A.3 une répétition reste possible le jour d’un culte', async ({ refs, as }) => {
    await createPlan({ title: 'Culte existant', paris: `${inDays(30)}T10:00` })
    const admin = await as('admin')
    await openNewService(admin)
    await admin.getByRole('button', { name: 'Répétition', exact: true }).click()
    await dateField(admin).fill(`${inDays(30)}T18:00`)
    await expect(alertBox(admin)).toHaveCount(0)
    await submit(admin).click()
    await admin.waitForURL(/\/benevoles\/admin\/plans\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    expect((await allPlans()).map(p => p.plan_type).sort()).toEqual(['rehearsal', 'sunday_service'])
  })

  test('A.4 série de dates : la date prise est signalée et rien n’est créé tant qu’elle reste', async ({ refs, as }) => {
    await createPlan({ title: 'Culte existant', paris: `${inDays(30)}T10:00` })
    const admin = await as('admin')
    await openNewService(admin)
    await admin.getByRole('button', { name: 'Plusieurs dates' }).click()
    const adder = admin.locator('input[type="datetime-local"]').first()
    for (const day of [23, 30]) {
      await adder.fill(`${inDays(day)}T10:00`)
      await admin.getByRole('button', { name: '+ Ajouter' }).click()
    }
    await expect(admin.getByText('Déjà présente', { exact: true })).toHaveCount(1)
    await expect(submit(admin)).toBeDisabled()

    await admin.getByText('Déjà présente', { exact: true }).locator('..').getByRole('button', { name: '×' }).click()
    await submit(admin).click()
    await admin.waitForURL(/\/benevoles\/admin\/plans$/, { timeout: 30_000 })
    expect(await allPlans()).toHaveLength(2)
  })

  test('A.5 « Planifier une autre date » : refus affiché sur place, puis réussite', async ({ refs, as }, ti) => {
    const source = await createPlan({ title: 'Culte source', paris: `${inDays(23)}T10:00` })
    await createPlan({ title: 'Culte déjà là', paris: `${inDays(30)}T10:00` })
    const admin = await as('admin')
    await admin.goto(`/benevoles/admin/plans/${source.id}`)
    await admin.waitForLoadState('networkidle')
    // Sur ordinateur, l'action est rangée dans le menu « ⋯ » de la tuile.
    if (isDesktop(ti)) await admin.getByRole('button', { name: 'Autres actions' }).filter({ visible: true }).first().click()
    await admin.getByRole('button', { name: '+ Planifier une autre date' }).filter({ visible: true }).first().click()
    const field = admin.locator('input[name="service_date"]').filter({ visible: true }).first()
    const create = admin.getByRole('button', { name: 'Créer →' }).filter({ visible: true }).first()

    // La valeur proposée par défaut (+ 7 jours) tombe justement sur le service existant.
    await create.click()
    await expect(alertBox(admin).first()).toContainText('déjà présente')
    expect(await allPlans()).toHaveLength(2)

    await field.fill(`${inDays(44)}T10:00`)
    await create.click()
    await admin.waitForURL(url => /\/plans\/[0-9a-f-]{36}$/.test(url.pathname) && !url.pathname.endsWith(source.id), { timeout: 30_000 })
    expect(await allPlans()).toHaveLength(3)
  })

  test('A.6 [desktop] glisser un service sur un jour déjà pris → refusé et remis à sa place', async ({ refs, as }, ti) => {
    test.skip(!isDesktop(ti), 'glisser-déposer du calendrier desktop')
    // Deux jours voisins au milieu du mois prochain, visibles sur la même grille.
    const next = new Date(); next.setUTCMonth(next.getUTCMonth() + 1, 1)
    const month = next.toISOString().slice(0, 7)
    const moved = await createPlan({ title: 'Culte mobile', paris: `${month}-16T10:00` })
    await createPlan({ title: 'Culte fixe', paris: `${month}-17T10:00` })

    const admin = await as('admin')
    await admin.goto('/benevoles/admin/plans?view=calendar')
    await admin.waitForLoadState('networkidle')
    // Le calendrier s'ouvre toujours sur le mois courant : on passe au suivant.
    await admin.getByRole('button', { name: '›', exact: true }).click()
    const event = admin.locator('.fc-event').filter({ hasText: 'Culte mobile' }).first()
    await expect(event).toBeVisible({ timeout: 60_000 })
    await admin.waitForLoadState('networkidle')
    const answered = waitForServerAction(admin)
    const from = (await event.boundingBox())!
    const to = (await admin.locator(`td.fc-daygrid-day[data-date="${month}-17"]`).boundingBox())!
    await admin.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await admin.mouse.down()
    await admin.mouse.move(from.x + from.width / 2 + 5, from.y + from.height / 2 + 5, { steps: 5 })
    await admin.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 25 })
    await admin.mouse.up()
    await answered

    await expect(admin.getByText(/Cette date est déjà présente/).first()).toBeVisible()
    const after = (await allPlans()).find(p => p.id === moved.id)!
    expect(after.service_date).toBe(moved.service_date)
  })
})

test.describe('B. Tuile du service', () => {
  test('B.1 service créé avec une équipe précise → « Ajouter une équipe » les propose toutes et l’ajout fonctionne', async ({ refs, as }) => {
    const admin = await as('admin')
    await openNewService(admin)
    await dateField(admin).fill(`${inDays(30)}T10:00`)
    await admin.getByRole('checkbox', { name: 'Accueil' }).check()
    await submit(admin).click()
    await admin.waitForURL(/\/benevoles\/admin\/plans\/[0-9a-f-]{36}$/, { timeout: 30_000 })
    expect((await allPlans())[0].team_ids).toEqual([refs.accueil])

    await admin.waitForLoadState('networkidle')
    await admin.getByRole('button', { name: '+ Ajouter une équipe' }).filter({ visible: true }).first().click()
    // Louange est marquée « réunion de prière » : c'est elle qui disparaissait.
    const louange = admin.getByRole('checkbox', { name: 'Louange' }).filter({ visible: true }).first()
    await expect(louange).toBeVisible()
    await expect(louange).not.toBeChecked()
    await expect(admin.getByRole('checkbox', { name: 'Accueil' }).filter({ visible: true }).first()).toBeChecked()

    await louange.check()
    await admin.getByRole('button', { name: 'Enregistrer' }).filter({ visible: true }).first().click()
    await expect.poll(async () => [...((await allPlans())[0].team_ids ?? [])].sort()).toEqual([refs.accueil, refs.louange].sort())
    // La tuile liste désormais les deux équipes, chacune avec son avancement.
    for (const team of ['Accueil', 'Louange']) {
      await expect(admin.getByRole('listitem').filter({ hasText: team }).filter({ visible: true }).first()).toBeVisible()
    }
    await expect(admin.getByRole('button', { name: /^\s*Louange/ }).filter({ visible: true }).first()).toBeVisible()
  })

  test('B.2 [desktop] « Supprimer le service » demande confirmation', async ({ refs: _refs, as }, ti) => {
    test.skip(!isDesktop(ti), 'la suppression n’est proposée que sur ordinateur')
    const plan = await createPlan({ title: 'Culte à supprimer', paris: `${inDays(23)}T10:00` })
    const admin = await as('admin')
    await admin.goto(`/benevoles/admin/plans/${plan.id}`)
    await admin.waitForLoadState('networkidle')
    await admin.getByRole('button', { name: 'Autres actions' }).filter({ visible: true }).first().click()
    const remove = admin.getByRole('button', { name: 'Supprimer le service' }).filter({ visible: true }).first()

    admin.once('dialog', dialog => dialog.dismiss())
    await remove.click()
    await admin.waitForTimeout(1000)
    expect(await allPlans()).toHaveLength(1)

    admin.once('dialog', dialog => dialog.accept())
    await remove.click()
    await expect.poll(async () => (await allPlans()).length).toBe(0)
  })
})

test.describe('B bis. Total des postes', () => {
  test('B.3 un poste retiré du service ne compte plus dans le total', async ({ refs, as }) => {
    const plan = await createPlan({ title: 'Culte allégé', paris: `${inDays(23)}T10:00`, teamIds: [refs.louange] })
    const admin = await as('admin')
    const total = async () => {
      await admin.goto(`/benevoles/admin/plans/${plan.id}`)
      await admin.waitForLoadState('networkidle')
      const title = admin.getByText(/Équipes · \d+ postes? sur \d+/).filter({ visible: true }).first()
      return Number((await title.innerText()).match(/sur (\d+)/)![1])
    }

    const before = await total()
    must(await db.from('plans').update({ excluded_position_ids: [refs.pos.Piano] }).eq('id', plan.id), 'retrait du poste')
    expect(await total()).toBe(before - 1)
  })
})

test.describe('C. Copie dans le calendrier', () => {
  test('C.1 [desktop] Cmd + glisser : la copie garde les équipes choisies', async ({ refs, as }, ti) => {
    test.skip(!isDesktop(ti), 'glisser-déposer du calendrier desktop')
    const next = new Date(); next.setUTCMonth(next.getUTCMonth() + 1, 1)
    const month = next.toISOString().slice(0, 7)
    const source = await createPlan({ title: 'Culte à copier', paris: `${month}-16T10:00`, teamIds: [refs.accueil] })

    const admin = await as('admin')
    await admin.goto('/benevoles/admin/plans?view=calendar')
    await admin.waitForLoadState('networkidle')
    await admin.getByRole('button', { name: '›', exact: true }).click()
    const event = admin.locator('.fc-event').filter({ hasText: 'Culte à copier' }).first()
    await expect(event).toBeVisible({ timeout: 60_000 })

    const answered = waitForServerAction(admin)
    const from = (await event.boundingBox())!
    const to = (await admin.locator(`td.fc-daygrid-day[data-date="${month}-18"]`).boundingBox())!
    // Cmd (Meta) : FullCalendar ignore un glisser commencé avec Ctrl enfoncé.
    await admin.keyboard.down('Meta')
    await admin.mouse.move(from.x + from.width / 2, from.y + from.height / 2)
    await admin.mouse.down()
    await admin.mouse.move(from.x + from.width / 2 + 5, from.y + from.height / 2 + 5, { steps: 5 })
    await admin.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 25 })
    await admin.mouse.up()
    // Le calendrier signale le dépôt un instant après le relâchement de la souris : relâcher la
    // touche aussitôt, comme le ferait un robot, transformerait la copie en déplacement.
    await admin.waitForTimeout(500)
    await admin.keyboard.up('Meta')
    await answered

    await expect.poll(async () => (await allPlans()).length).toBe(2)
    const copy = (await allPlans()).find(p => p.id !== source.id)!
    expect(copy.team_ids).toEqual([refs.accueil])
    expect((await allPlans()).find(p => p.id === source.id)!.service_date).toBe(source.service_date)
  })
})
