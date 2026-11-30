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

    fireEvent.click(scope.getByRole('button', { name: /^Install GitHub Enhancer$/i }))
    expect(services.installedScripts).toHaveLength(1)
    expect(services.installedScripts[0]?.id).toBe(script.id)

    // Expand row details by clicking the row (not links/buttons)
    const row = scope.getByText('GitHub Enhancer').closest('.usp-card') as HTMLElement
    const rowToggle = row.querySelector('.usp-row-toggle') as HTMLElement
    fireEvent.click(row)
    expect(rowToggle.getAttribute('aria-expanded')).toBe('true')

    fireEvent.click(scope.getByRole('link', { name: 'Source page' }))
    expect(services.openedUrls).toContain('https://greasyfork.org/scripts/99')

    fireEvent.click(scope.getByRole('link', { name: 'alice' }))
    expect(services.openedUrls).toContain('https://greasyfork.org/users/42')

    fireEvent.click(scope.getByRole('link', { name: 'Support' }))
    expect(services.openedUrls).toContain('https://greasyfork.org/scripts/99/feedback')

    fireEvent.click(scope.getByRole('link', { name: /View all on Greasy Fork/i }))
    expect(services.openedUrls.some((u) => u.includes('scripts/by-site/github.com'))).toBe(true)

    // GitHub & Feedback links live in the Settings view footer
    fireEvent.click(scope.getByRole('button', { name: /Settings/i }))
    fireEvent.click(scope.getByRole('link', { name: 'GitHub' }))
    expect(services.openedUrls).toContain('https://github.com/jae-jae/Userscript-Plus')
    fireEvent.click(scope.getByRole('link', { name: 'Feedback' }))
    expect(services.openedUrls).toContain('https://github.com/jae-jae/Userscript-Plus/issues')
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

    // Sort by Total via column header (desc -> asc)
    const totalCol = scope.getByRole('button', { name: /Total/i })
    fireEvent.click(totalCol)
    expect(updateSpy).toHaveBeenCalledWith({
      sort: { key: 'total', dir: 'desc' },
    })
    expect(totalCol.classList.contains('usp-col-sorted')).toBe(true)
    expect(totalCol.classList.contains('usp-col-asc')).toBe(false)

    fireEvent.click(totalCol)
    expect(updateSpy).toHaveBeenCalledWith({
      sort: { key: 'total', dir: 'asc' },
    })
    expect(totalCol.classList.contains('usp-col-asc')).toBe(true)

    // Open filters popover
    fireEvent.click(scope.getByRole('button', { name: /Filters/i }))
    const zhCheckbox = scope.getByRole('checkbox', { name: /zh/i })
    fireEvent.click(zhCheckbox)

    fireEvent.click(scope.getByRole('button', { name: '10K' }))
    fireEvent.click(scope.getByRole('button', { name: '30 days' }))

    // Select Relevance from "More sorting" -> no column header highlighted
    fireEvent.click(scope.getByRole('button', { name: 'Relevance' }))
    expect(updateSpy).toHaveBeenCalledWith({
      sort: { key: 'relevance', dir: 'desc' },
    })
    expect(document.querySelectorAll('.usp-cols button.usp-col-sorted')).toHaveLength(0)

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

  it('shows source name in details when multiple sources are enabled, toggles one row at a time, and degrades gracefully without IntersectionObserver or matchMedia', async () => {
    const origIO = globalThis.IntersectionObserver
    const origMM = window.matchMedia
    // @ts-expect-error testing missing globals
    globalThis.IntersectionObserver = undefined
    // @ts-expect-error testing missing globals
    window.matchMedia = undefined

    try {
      const longDesc =
        'A very long userscript description that exceeds the two-line clamp threshold so the user can see the full description in the title tooltip.'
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

      // Description keeps full text in title
      expect(scope.getByText(longDesc).getAttribute('title')).toBe(longDesc)

      // Toggle details via row click & keyboard toggle; only one row open at a time
      const cards = host.querySelectorAll('.usp-card')
      const firstRow = cards[0] as HTMLElement
      const secondRow = cards[1] as HTMLElement
      const firstToggle = firstRow.querySelector('.usp-row-toggle') as HTMLButtonElement
      const secondToggle = secondRow.querySelector('.usp-row-toggle') as HTMLButtonElement

      fireEvent.click(firstRow)
      expect(firstToggle.getAttribute('aria-expanded')).toBe('true')
      expect(firstRow.classList.contains('usp-card--open')).toBe(true)
      expect(scope.getAllByText(/15\.0 KB/).length).toBeGreaterThan(0)

      // Activating second row's toggle opens it and closes first row
      fireEvent.click(secondToggle)
      expect(firstToggle.getAttribute('aria-expanded')).toBe('false')
      expect(secondToggle.getAttribute('aria-expanded')).toBe('true')

      // Fallback Load more button works when IntersectionObserver is absent
      expect(host.querySelectorAll('.usp-card')).toHaveLength(40)
      fireEvent.click(scope.getByRole('button', { name: 'Load more' }))
      expect(host.querySelectorAll('.usp-card')).toHaveLength(45)
    } finally {
      globalThis.IntersectionObserver = origIO
      window.matchMedia = origMM
    }
  })

  it('renders install button icon-only at rest and transitions idle -> busy -> done -> idle with fake timers', async () => {
    vi.useFakeTimers()
    const script = makeFakeScript(0, { name: 'Timer Script' })
    const services = createFakeServices({ scripts: [script] })
    await services.catalog.init()

    const { host, app, scope } = mountPopup(services)
    mounted = app

    const btn = scope.getByRole('button', { name: /^Install Timer Script$/i }) as HTMLButtonElement
    const labelEl = btn.querySelector('.usp-get-lab') as HTMLElement
    expect(btn.classList.contains('usp-get--busy')).toBe(false)
    expect(btn.classList.contains('usp-get--done')).toBe(false)
    expect(labelEl).not.toBeNull()
    expect(btn.textContent).toContain('Install')

    // At rest, CSS hides the label (max-width: 0; opacity: 0) so the button is icon-only
    const styleText =
      host.querySelector('style[data-usp-styles]')?.textContent ??
      document.head.querySelector('style[data-usp-styles]')?.textContent ??
      ''
    const labStyle = getComputedStyle(labelEl)
    if (styleText) {
      expect(labStyle.maxWidth).toBe('0px')
      expect(labStyle.opacity).toBe('0')
    }

    fireEvent.click(btn)
    expect(services.installedScripts).toHaveLength(1)
    expect(btn.classList.contains('usp-get--busy')).toBe(true)
    expect(btn.textContent).toContain('Opening…')

    await vi.advanceTimersByTimeAsync(600)
    expect(btn.classList.contains('usp-get--busy')).toBe(false)
    expect(btn.classList.contains('usp-get--done')).toBe(true)
    expect(btn.textContent).toContain('Opened')

    await vi.advanceTimersByTimeAsync(2000)
    expect(btn.classList.contains('usp-get--done')).toBe(false)
    expect(btn.textContent).toContain('Install')
  })

  it('renders narrow layout (< 640px) with meta line and no column header', async () => {
    const origWidth = window.innerWidth
    Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: 390 })

    try {
      const script = makeFakeScript(0, {
        name: 'Mobile Script',
        dailyInstalls: 65,
        totalInstalls: 140000,
        ratings: { good: 99, ok: 0, bad: 1 },
      })
      const services = createFakeServices({ scripts: [script] })
      await services.catalog.init()

      const { host, app, scope } = mountPopup(services)
      mounted = app

      expect(host.querySelector('.usp-cols')).toBeNull()
      expect(host.querySelector('.usp-panel')?.getAttribute('data-narrow')).toBe('true')
      expect(scope.getByRole('combobox', { name: /Sort by/i })).not.toBeNull()

      const metaLine = host.querySelector('.usp-row-pm') as HTMLElement
      expect(metaLine).not.toBeNull()
      expect(metaLine.textContent).toContain('65/day')
      expect(metaLine.textContent).toContain('140K')
      // Ratings are no longer part of the row; a healthy rating shows nothing.
      expect(metaLine.textContent).not.toContain('99%')
      expect(host.querySelector('.usp-row-flag')).toBeNull()
    } finally {
      Object.defineProperty(window, 'innerWidth', { configurable: true, writable: true, value: origWidth })
    }
  })

  it('flags mostly-negative ratings and stale updates, and keeps rating counts in the details', async () => {
    const twoYearsAgo = new Date(Date.now() - 730 * 86_400_000).toISOString()
    const services = createFakeServices({
      scripts: [
        makeFakeScript(0, {
          name: 'Disliked Script',
          ratings: { good: 2, ok: 0, bad: 2 },
          updatedAt: twoYearsAgo,
        }),
        makeFakeScript(1, { name: 'Liked Script', ratings: { good: 50, ok: 1, bad: 0 } }),
      ],
    })
    await services.catalog.init()
    const { host, app } = mountPopup(services)
    mounted = app

    const cards = [...host.querySelectorAll('.usp-card')] as HTMLElement[]
    const disliked = cards.find((c) => c.textContent?.includes('Disliked Script')) as HTMLElement
    const liked = cards.find((c) => c.textContent?.includes('Liked Script')) as HTMLElement
    expect(disliked.querySelector('.usp-row-flag')?.textContent).toContain('50% positive')
    expect(liked.querySelector('.usp-row-flag')).toBeNull()
    expect(host.querySelector('.usp-cols')?.textContent).not.toContain('Rating')
    expect(disliked.querySelector('.usp-row-updated--stale')).not.toBeNull()
    expect(liked.querySelector('.usp-row-updated--stale')).toBeNull()
    expect(disliked.querySelector('.usp-row-meta')?.textContent).toMatch(/2.*0.*2/)
  })

  it('does not highlight any column header when search is active and sort is relevance', async () => {
    vi.useFakeTimers()
    const services = createFakeServices({
      scripts: [makeFakeScript(0, { name: 'Alpha Script' }), makeFakeScript(1, { name: 'Beta Script' })],
      initialSettings: { sort: { key: 'relevance', dir: 'desc' } },
    })
    await services.catalog.init()

    const { host, app, scope } = mountPopup(services)
    mounted = app

    const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i })
    fireEvent.input(searchInput, { target: { value: 'Alpha' } })
    await vi.advanceTimersByTimeAsync(160)

    expect(host.querySelectorAll('.usp-cols button.usp-col-sorted')).toHaveLength(0)
  })
})
