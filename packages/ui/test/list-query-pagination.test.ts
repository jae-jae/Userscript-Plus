import { fireEvent, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type MountedApp, mountApp } from '../src/index'
import { createFakeServices, makeFakeScript } from '../src/testing/fake-services'
import { triggerAllIntersectionObservers } from './setup'

function mountPopup(services: ReturnType<typeof createFakeServices>) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = mountApp(host, services, { mode: 'popup' })
  const root = host.querySelector('.usp-root') as HTMLElement
  return { host, app, scope: within(root) }
}

describe('script list, query, cards, pagination, and states', () => {
  let mounted: MountedApp | null = null

  afterEach(() => {
    mounted?.destroy()
    mounted = null
  })

  it('renders script name and description as plain text (no HTML parsing / XSS)', async () => {
    const xssName = '<img src="x" onerror="alert(1)"><b>Bold</b>'
    const xssDesc = '<script>window.__xss=1</script>Safe description'
    const services = createFakeServices({
      scripts: [
        makeFakeScript(0, {
          name: xssName,
          description: xssDesc,
        }),
      ],
    })
    await services.catalog.init()

    const { host, app, scope } = mountPopup(services)
    mounted = app

    expect(scope.getByText(xssName)).not.toBeNull()
    expect(scope.getByText(xssDesc)).not.toBeNull()
    expect(host.querySelector('img')).toBeNull()
    expect(host.querySelector('script')).toBeNull()
    expect(host.querySelector('.usp-card-name b')).toBeNull()
  })

  it('calls services.install and services.openUrl for install, script name, authors, details, and footer links', async () => {
    const script = makeFakeScript(0, {
      name: 'GitHub Enhancer',
      authors: [{ name: 'alice', url: 'https://greasyfork.org/users/42' }],
      url: 'https://greasyfork.org/scripts/99',
      supportUrl: 'https://greasyfork.org/scripts/99/feedback',
    })
    const services = createFakeServices({ scripts: [script] })
    await services.catalog.init()

    const { app, scope } = mountPopup(services)
    mounted = app

    fireEvent.click(scope.getByRole('button', { name: 'Install' }))
    expect(services.installedScripts).toHaveLength(1)
    expect(services.installedScripts[0]?.id).toBe(script.id)

    fireEvent.click(scope.getByRole('link', { name: /GitHub Enhancer/i }))
    expect(services.openedUrls).toContain('https://greasyfork.org/scripts/99')

    fireEvent.click(scope.getByRole('link', { name: 'alice' }))
    expect(services.openedUrls).toContain('https://greasyfork.org/users/42')

    fireEvent.click(scope.getByRole('button', { name: /Details/i }))
    fireEvent.click(scope.getByRole('link', { name: 'Support' }))
    expect(services.openedUrls).toContain('https://greasyfork.org/scripts/99/feedback')

    fireEvent.click(scope.getByRole('link', { name: /View all on Greasy Fork/i }))
    expect(services.openedUrls.some((u) => u.includes('scripts/by-site/github.com'))).toBe(true)

    fireEvent.click(scope.getByRole('link', { name: 'GitHub' }))
    expect(services.openedUrls).toContain('https://github.com/jae-jae/Userscript-Plus')
  })

  it('filters via services.query with debounced search and supports "/" focus shortcut', async () => {
    vi.useFakeTimers()
    const scripts = [
      makeFakeScript(0, { name: 'Dark Reader Helper' }),
      makeFakeScript(1, { name: 'Tab Auto Scroll' }),
      makeFakeScript(2, { name: 'Ad Blocker Plus' }),
    ]
    const services = createFakeServices({ scripts })
    const querySpy = vi.spyOn(services, 'query')
    await services.catalog.init()

    const { app, scope } = mountPopup(services)
    mounted = app

    const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i }) as HTMLInputElement
    fireEvent.keyDown(window, { key: '/' })
    expect(document.activeElement).toBe(searchInput)

    fireEvent.input(searchInput, { target: { value: 'Dark' } })
    await vi.advanceTimersByTimeAsync(160)

    expect(querySpy).toHaveBeenCalledWith(expect.any(Array), expect.objectContaining({ search: 'Dark' }))
    expect(scope.getByText('Dark Reader Helper')).not.toBeNull()
    expect(scope.queryByText('Tab Auto Scroll')).toBeNull()

    const clearBtn = scope.getByRole('button', { name: /Clear search/i })
    fireEvent.click(clearBtn)
    await vi.advanceTimersByTimeAsync(0)
    expect(scope.getByText('Tab Auto Scroll')).not.toBeNull()
  })

  it('persists sort and filter changes via settings.update and renders removable chips', async () => {
    const now = Date.now()
    const scripts = [
      makeFakeScript(0, {
        name: 'Chinese Helper',
        locale: 'zh-CN',
        totalInstalls: 15000,
        updatedAt: new Date(now - 5 * 86400_000).toISOString(),
      }),
      makeFakeScript(1, {
        name: 'Old English Tool',
        locale: 'en',
        totalInstalls: 50,
        updatedAt: new Date(now - 400 * 86400_000).toISOString(),
      }),
    ]
    const services = createFakeServices({ scripts })
    const updateSpy = vi.spyOn(services.settings, 'update')
    await services.catalog.init()

    const { app, scope } = mountPopup(services)
    mounted = app

    const sortSelect = scope.getByRole('combobox', { name: /Sort by/i })
    fireEvent.change(sortSelect, { target: { value: 'total' } })
    expect(updateSpy).toHaveBeenCalledWith({
      sort: { key: 'total', dir: 'desc' },
    })

    const dirBtn = scope.getByRole('button', { name: /Sort descending/i })
    fireEvent.click(dirBtn)
    expect(updateSpy).toHaveBeenCalledWith({
      sort: { key: 'total', dir: 'asc' },
    })

    // Open filters popover
    fireEvent.click(scope.getByRole('button', { name: /Filters/i }))
    const zhCheckbox = scope.getByRole('checkbox', { name: /zh/i })
    fireEvent.click(zhCheckbox)

    fireEvent.click(scope.getByRole('button', { name: '10K' }))
    fireEvent.click(scope.getByRole('button', { name: '30 days' }))

    await waitFor(() => {
      expect(scope.getByText('Chinese Helper')).not.toBeNull()
      expect(scope.queryByText('Old English Tool')).toBeNull()
    })

    // Remove filter chip
    const clearAll = scope.getByRole('button', { name: /Clear filters/i })
    fireEvent.click(clearAll)

    await waitFor(() => {
      expect(scope.getByText('Old English Tool')).not.toBeNull()
    })
  })

  it('renders incrementally (+40) and calls catalog.loadMore when sentinel intersects', async () => {
    // 100 scripts, pageSize 50 -> page 1 has 50 items, UI initially renders 40
    const scripts = Array.from({ length: 100 }, (_, i) =>
      makeFakeScript(i, { name: `Script Item ${String(i + 1).padStart(3, '0')}` }),
    )
    const services = createFakeServices({ scripts, pageSize: 50 })
    const loadMoreSpy = vi.spyOn(services.catalog, 'loadMore')
    await services.catalog.init()

    const { host, app } = mountPopup(services)
    mounted = app

    expect(host.querySelectorAll('.usp-card')).toHaveLength(40)

    // 1st sentinel hit reveals remaining 10 locally loaded items (40 -> 50)
    triggerAllIntersectionObservers(true)
    await waitFor(() => {
      expect(host.querySelectorAll('.usp-card')).toHaveLength(50)
    })

    // 2nd sentinel hit triggers remote loadMore (50 -> 100 loaded, 40+40=80 or 90 shown)
    triggerAllIntersectionObservers(true)
    await waitFor(() => {
      expect(loadMoreSpy).toHaveBeenCalled()
      expect(services.catalog.state.value.items).toHaveLength(100)
    })
  })

  it('shows "Load all" banner when filtering with more pages and loads all on click', async () => {
    const scripts = Array.from({ length: 60 }, (_, i) =>
      makeFakeScript(i, { name: i === 55 ? 'Target Needle Script' : `Other ${i}` }),
    )
    const services = createFakeServices({ scripts, pageSize: 20 })
    const loadAllSpy = vi.spyOn(services.catalog, 'loadAll')
    await services.catalog.init()

    const { app, scope } = mountPopup(services)
    mounted = app

    const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i })
    fireEvent.input(searchInput, { target: { value: 'Needle' } })

    const loadAllBtn = await scope.findByRole('button', { name: /Load all/i })
    expect(scope.getByText(/Showing matches in 20 of 60 scripts/i)).not.toBeNull()

    fireEvent.click(loadAllBtn)
    await waitFor(() => {
      expect(loadAllSpy).toHaveBeenCalled()
      expect(scope.getByText('Target Needle Script')).not.toBeNull()
    })
  })

  it('renders loading skeleton, error state with retry, and partial source error banner', async () => {
    const services = createFakeServices({
      scripts: [makeFakeScript(0, { sourceId: 'greasyfork' })],
      sources: [
        { id: 'greasyfork', name: 'Greasy Fork', defaultEnabled: true },
        { id: 'openuserjs', name: 'OpenUserJS', defaultEnabled: true },
      ],
      failingSourceIds: ['greasyfork', 'openuserjs'],
    })

    // Mount before init to verify loading skeleton
    const { host, app, scope } = mountPopup(services)
    mounted = app

    expect(host.querySelector('.usp-skeleton')).not.toBeNull()

    // Init with all sources failing -> error state
    await services.catalog.init()
    await waitFor(() => {
      expect(scope.getByText(/Could not load scripts/i)).not.toBeNull()
    })

    // Fix one source, keep one failing, click Retry -> partial warning banner + script card
    services.setFailingSources(['openuserjs'])
    fireEvent.click(scope.getByRole('button', { name: /Retry/i }))

    await waitFor(() => {
      expect(scope.getByText(/Sample Script 1/i)).not.toBeNull()
      expect(scope.getByText(/OpenUserJS failed to load/i)).not.toBeNull()
    })
  })

  it('shows source chips when multiple sources are enabled, card More/Less & details, and degrades gracefully without IntersectionObserver or matchMedia', async () => {
    const origIO = globalThis.IntersectionObserver
    const origMM = window.matchMedia
    // @ts-expect-error testing missing globals
    globalThis.IntersectionObserver = undefined
    // @ts-expect-error testing missing globals
    window.matchMedia = undefined

    try {
      const longDesc =
        'A very long userscript description that exceeds the two-line clamp threshold so the user can expand and collapse the full description text.'
      const scripts = Array.from({ length: 45 }, (_, i) =>
        makeFakeScript(i, {
          sourceId: i % 2 === 0 ? 'greasyfork' : 'openuserjs',
          description: i === 0 ? longDesc : `Short desc ${i}`,
          codeSize: 15360,
        }),
      )
      const services = createFakeServices({
        scripts,
        pageSize: 45,
        sources: [
          { id: 'greasyfork', name: 'Greasy Fork', defaultEnabled: true },
          { id: 'openuserjs', name: 'OpenUserJS', defaultEnabled: true },
        ],
      })
      await services.catalog.init()

      const { host, app, scope } = mountPopup(services)
      mounted = app

      expect(scope.getAllByText('Greasy Fork').length).toBeGreaterThan(0)
      expect(scope.getAllByText('OpenUserJS').length).toBeGreaterThan(0)

      // Expand description & details on first card
      fireEvent.click(scope.getByRole('button', { name: 'More' }))
      expect(scope.getByRole('button', { name: 'Less' })).not.toBeNull()

      const detailsBtns = scope.getAllByRole('button', { name: 'Details' })
      expect(detailsBtns.length).toBeGreaterThan(0)
      if (detailsBtns[0]) fireEvent.click(detailsBtns[0])
      expect(scope.getByText('15.0 KB')).not.toBeNull()

      // Fallback Load more button works when IntersectionObserver is absent
      expect(host.querySelectorAll('.usp-card')).toHaveLength(40)
      fireEvent.click(scope.getByRole('button', { name: 'Load more' }))
      expect(host.querySelectorAll('.usp-card')).toHaveLength(45)
    } finally {
      globalThis.IntersectionObserver = origIO
      window.matchMedia = origMM
    }
  })
})
