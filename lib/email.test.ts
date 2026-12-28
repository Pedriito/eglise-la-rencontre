import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

const send = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({ Resend: class { emails = { send } } }))

import { sendCancellationNotificationEmail } from './email'

const ORIGINAL_TZ = process.env.TZ

describe('e-mails — date et heure du service', () => {
  beforeEach(() => {
    process.env.TZ = 'UTC' // comme un serveur hébergé, qui n'est pas à l'heure de Paris
    vi.stubEnv('RESEND_API_KEY', 'test')
    send.mockReset().mockResolvedValue({ error: null })
  })
  afterEach(() => {
    vi.unstubAllEnvs()
    if (ORIGINAL_TZ === undefined) delete process.env.TZ
    else process.env.TZ = ORIGINAL_TZ
  })

  const sentFor = async (serviceDate: string) => {
    await sendCancellationNotificationEmail({
      to: 'a@example.com', volunteerName: 'Ada', planTitle: 'Louange',
      serviceDate, positionName: null, teamName: null,
    })
    return send.mock.calls[0][0] as { html: string }
  }

  it('affiche l\'heure de Paris, en hiver comme en été', async () => {
    expect((await sentFor('2027-01-02T18:30:00Z')).html).toContain('19:30')
    send.mockClear()
    expect((await sentFor('2027-07-03T17:30:00Z')).html).toContain('19:30')
  })

  it('affiche le bon jour quand il est déjà minuit passé à Paris', async () => {
    const { html } = await sentFor('2027-01-02T23:30:00Z')
    expect(html).toContain('dimanche 3 janvier 2027')
  })
})
