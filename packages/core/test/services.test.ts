import { afterEach, describe, expect, it, vi } from 'vitest'
import { isSafeHttpUrl as isSafeHttpUrlFromApi } from '../src/api'
import {
  createAppServices,
  isSafeHttpUrl,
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

  describe('URL protocol guard', () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })

    it('blocks unsafe URLs in install and openUrl and warns instead of calling adapter.openUrl', async () => {
      const adapter = makeAdapter()
      const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
      const services = await createAppServices({
        adapter,
        sources: [source],
        hostname: 'gist.github.com',
      })
      if (!services) throw new Error('expected services')

      const unsafeUrls = [
        'javascript:alert(1)',
        'JaVaScRiPt:alert(1)',
        'data:text/html,<script>alert(1)</script>',
        'file:///etc/passwd',
        'chrome://settings',
        '/relative/path.user.js',
        'not a url',
        '',
      ]

      for (const badUrl of unsafeUrls) {
        services.openUrl(badUrl)
        services.install({
          sourceId: 'gf',
          id: '1',
          name: 'Bad',
          description: '',
          version: '1.0.0',
          authors: [],
          url: badUrl,
          installUrl: badUrl,
          totalInstalls: 0,
          dailyInstalls: 0,
          ratings: { good: 0, ok: 0, bad: 0 },
          createdAt: '2026-01-01T00:00:00.000Z',
          updatedAt: '2026-01-01T00:00:00.000Z',
        })
      }

      expect(adapter.openUrl).not.toHaveBeenCalled()
      expect(warn).toHaveBeenCalledTimes(unsafeUrls.length * 2)
      for (const badUrl of unsafeUrls) {
        expect(warn).toHaveBeenCalledWith('[Userscript+] blocked unsafe URL', badUrl)
      }

      services.openUrl('http://example.com/script.user.js')
      expect(adapter.openUrl).toHaveBeenCalledWith('http://example.com/script.user.js', { active: true })
    })
  })
})

describe('isSafeHttpUrl', () => {
  it('re-exports from src/api.ts and allows only valid http/https URLs', () => {
    expect(isSafeHttpUrl).toBe(isSafeHttpUrlFromApi)

    expect(isSafeHttpUrl('http://example.com')).toBe(true)
    expect(isSafeHttpUrl('https://greasyfork.org/scripts/42.user.js?v=1#top')).toBe(true)
    expect(isSafeHttpUrl('HTTP://EXAMPLE.COM')).toBe(true)

    expect(isSafeHttpUrl('javascript:alert(1)')).toBe(false)
    expect(isSafeHttpUrl('JaVaScRiPt:alert(1)')).toBe(false)
    expect(isSafeHttpUrl('data:text/plain;base64,SGVsbG8=')).toBe(false)
    expect(isSafeHttpUrl('file:///etc/passwd')).toBe(false)
    expect(isSafeHttpUrl('chrome://extensions')).toBe(false)
    expect(isSafeHttpUrl('/scripts/42')).toBe(false)
    expect(isSafeHttpUrl('scripts/42.user.js')).toBe(false)
    expect(isSafeHttpUrl('//evil.example/foo')).toBe(false)
    expect(isSafeHttpUrl('not a valid url')).toBe(false)
    expect(isSafeHttpUrl('http://')).toBe(false)
    expect(isSafeHttpUrl('')).toBe(false)
    expect(isSafeHttpUrl(null)).toBe(false)
    expect(isSafeHttpUrl(undefined)).toBe(false)
    expect(isSafeHttpUrl(42)).toBe(false)
  })
})
