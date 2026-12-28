// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { getActivityScope } from './activity.server'
import { makeFakeSupabase, ok } from '@/test/helpers/fakeSupabase'

const scopeOf = (permission: string, teams: string[] = [], church_id: string | null = 'c1') =>
  getActivityScope(makeFakeSupabase({
    profiles: [ok({ permission, church_id })],
    team_members: [ok(teams.map(team_id => ({ team_id })))],
  }) as unknown as Parameters<typeof getActivityScope>[0], 'u1')

describe('getActivityScope — qui voit la cloche', () => {
  it('un admin voit toute son église', async () => {
    expect(await scopeOf('admin')).toEqual({ churchId: 'c1', teamIds: null })
  })
  it('un éditeur ne voit que les équipes dont il est responsable', async () => {
    expect(await scopeOf('editor', ['louange'])).toEqual({ churchId: 'c1', teamIds: ['louange'] })
    expect(await scopeOf('editor')).toBeNull()
  })
  it('un simple bénévole ne voit rien, même responsable, et personne sans église', async () => {
    expect(await scopeOf('viewer', ['louange'])).toBeNull()
    expect(await scopeOf('admin', [], null)).toBeNull()
  })
})
