import { describe, expect, it, vi } from 'vitest'
import {
  createAppServices,
  memoryStore,
  type PlatformAdapter,
  type ScriptSource,
  type UserScript,
} from '../src/index'

function makeAdapter(): PlatformAdapter {
  return {
    kind: 'userscript',
    storage: memoryStore({
      'usp:settings': { language: 'ja' },
    }),
    http: { getJson: vi.fn() },
    openUrl: vi.fn(),
    uiLanguage: () => 'en-US',
  }
}

const source: ScriptSource = {
  id: 'gf',
  name: 'Greasy Fork',
  homepage: 'https://greasyfork.org',
  nsfw: false,
  defaultEnabled: true,
  connectHosts: ['greasyfork.org'],
  list: vi.fn(async () => ({ items: [], page: 1, hasMore: false })),
  browseUrl: () => 'https://greasyfork.org',
}

describe('createAppServices', () => {
  it('returns null for IP addresses and localhost', async () => {
    const adapter = makeAdapter()
    expect(await createAppServices({ adapter, sources: [source], hostname: '127.0.0.1' })).toBeNull()
    expect(await createAppServices({ adapter, sources: [source], hostname: '[::1]' })).toBeNull()
    expect(await createAppServices({ adapter, sources: [source], hostname: 'localhost' })).toBeNull()
  })

  it('wires domain, settings, i18n, catalog (uninitialized), query, and navigation', async () => {
    const adapter = makeAdapter()
    const services = await createAppServices({
      adapter,
      sources: [source],
      hostname: 'gist.github.com',
    })

    expect(services).not.toBeNull()
    if (!services) return

    expect(services.host).toBe('gist.github.com')
    expect(services.domain).toBe('github.com')
    expect(services.platform).toBe('userscript')
    expect(services.sources).toEqual([source])
    expect(services.i18n.locale.value).toBe('ja')
    expect(services.catalog.state.value.status).toBe('idle')
    expect(source.list).not.toHaveBeenCalled()

    const script: UserScript = {
      sourceId: 'gf',
      id: '42',
      name: 'Demo',
      description: 'Demo script',
      version: '1.0.0',
      authors: [],
      url: 'https://greasyfork.org/scripts/42',
      installUrl: 'https://greasyfork.org/scripts/42.user.js',
      totalInstalls: 10,
      dailyInstalls: 1,
      ratings: { good: 1, ok: 0, bad: 0 },
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
    }

    services.install(script)
    expect(adapter.openUrl).toHaveBeenCalledWith(script.installUrl, { active: true })

    services.openUrl('https://greasyfork.org')
    expect(adapter.openUrl).toHaveBeenCalledWith('https://greasyfork.org', { active: true })

    expect(
      services.query([script], {
        search: 'demo',
        sort: services.settings.value.value.sort,
        filters: services.settings.value.value.filters,
      }),
    ).toEqual([script])
  })
})
