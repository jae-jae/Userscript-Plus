import { fireEvent, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type MountedApp, mountApp } from '../src/index'
import { createFakeServices, makeFakeScript } from '../src/testing/fake-services'
import { setMockReducedMotion } from './setup'

function createShadowHost() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const shadow = host.attachShadow({ mode: 'open' })
  return { host, shadow }
}

function getAppScope(root: ShadowRoot | HTMLElement) {
  const el = root.querySelector('.usp-root')
  if (!el) throw new Error('Expected .usp-root to be mounted')
  return within(el as HTMLElement)
}

describe('pending total ("100+" -> exact transition)', () => {
  let mounted: MountedApp | null = null

  afterEach(() => {
    mounted?.destroy()
    mounted = null
  })

  it('shows "100+" on ring text and aria-label, animates transition to exact total, and keeps countdown running', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const scripts = Array.from({ length: 142 }, (_, i) => makeFakeScript(i))
    const services = createFakeServices({
      domain: 'github.com',
      scripts,
      pageSize: 100,
      exactTotalDelayMs: 1500,
      initialSettings: { notify: { mode: 'toast', toastSeconds: 5 } },
    })
    await services.catalog.init()

    expect(services.catalog.state.value.total).toBe(100)
    expect(services.catalog.state.value.totalExact).toBe(false)

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)

    // First render: "100+" with no animation classes
    const ring = scope.getByRole('button', { name: '100+ scripts for github.com' })
    expect(ring.getAttribute('title')).toBe('100+ scripts for github.com')
    expect(ring.textContent).toBe('100+')
    expect(ring.getAttribute('data-pill')).toBe('false')
    expect(ring.querySelector('.usp-count-out')).toBeNull()
    expect(ring.querySelector('.usp-count-in')).toBeNull()

    // Still pending just before 1500 ms
    await vi.advanceTimersByTimeAsync(1499)
    expect(ring.textContent).toBe('100+')
    expect(services.catalog.state.value.totalExact).toBe(false)

    // At 1500 ms: exact total arrives -> animates old out & new in
    await vi.advanceTimersByTimeAsync(1)
    expect(services.catalog.state.value.total).toBe(142)
    expect(services.catalog.state.value.totalExact).toBe(true)
    expect(ring.getAttribute('aria-label')).toBe('142 scripts for github.com')
    expect(ring.getAttribute('title')).toBe('142 scripts for github.com')
    expect(ring.querySelector('.usp-count-out')?.textContent).toBe('100+')
    expect(ring.querySelector('.usp-count-in')?.textContent).toBe('142')

    // After 220 ms transition completes, only exact value remains without animation classes
    await vi.advanceTimersByTimeAsync(220)
    expect(ring.textContent).toBe('142')
    expect(ring.querySelector('.usp-count-out')).toBeNull()
    expect(ring.querySelector('.usp-count-in')).toBeNull()

    // Original 5000 ms countdown was NOT restarted at 1500 ms (1720 ms elapsed so far -> 3280 ms left)
    await vi.advanceTimersByTimeAsync(3279)
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    // Crosses 5000 ms + 260 ms exit animation fallback -> ring dismisses on schedule
    await vi.advanceTimersByTimeAsync(300)
    expect(shadow.querySelector('.usp-ring')).toBeNull()
  })

  it('keeps countdown running across circle-to-pill total update and preserves hover pause/resume', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const scripts = Array.from({ length: 120 }, (_, i) => makeFakeScript(i))
    const services = createFakeServices({
      domain: 'github.com',
      scripts,
      pageSize: 100,
      totalOverride: 123_500,
      exactTotalDelayMs: 1500,
      initialSettings: { notify: { mode: 'toast', toastSeconds: 4 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement
    expect(ring.getAttribute('data-pill')).toBe('false')
    expect(ring.textContent).toBe('100+')

    // Update at 1500 ms changes layout from circle to pill ("123.5K")
    await vi.advanceTimersByTimeAsync(1500)
    expect(ring.getAttribute('data-pill')).toBe('true')
    expect(ring.getAttribute('aria-label')).toBe('123,500 scripts for github.com')
    await vi.advanceTimersByTimeAsync(220)
    expect(ring.textContent).toBe('123.5K')

    // Hover pauses the remaining 2280 ms countdown
    fireEvent.mouseEnter(ring)
    await vi.advanceTimersByTimeAsync(200)
    fireEvent.mouseLeave(ring)

    // Still alive 2000 ms after resume (2280 ms left)
    await vi.advanceTimersByTimeAsync(2000)
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    // Dismisses after the remaining ~280 ms + exit animation
    await vi.advanceTimersByTimeAsync(600)
    expect(shadow.querySelector('.usp-ring')).toBeNull()
  })

  it('shows "100+" in panel header and footer, and animates header when exact total arrives', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const scripts = Array.from({ length: 142 }, (_, i) =>
      makeFakeScript(i, { name: i === 0 ? 'Needle Script' : `Other Script ${i}` }),
    )
    const services = createFakeServices({
      domain: 'github.com',
      scripts,
      pageSize: 100,
      exactTotalDelayMs: 1500,
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    // Header and footer show "100+" on initial render without animation classes
    const headerTotal = shadow.querySelector('.usp-header-total') as HTMLElement
    expect(headerTotal.textContent).toBe('100+')
    expect(headerTotal.getAttribute('title')).toBe('100+ scripts')
    expect(headerTotal.querySelector('.usp-count-out')).toBeNull()
    expect(headerTotal.querySelector('.usp-count-in')).toBeNull()
    expect(scope.getByText('Loaded 40 / 100+ · Scroll for more')).not.toBeNull()

    // Active search also shows "100+" in partialMatches footer
    const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i })
    fireEvent.input(searchInput, { target: { value: 'Needle' } })
    await vi.advanceTimersByTimeAsync(160)
    expect(scope.getByText('Showing matches in 100 of 100+ scripts')).not.toBeNull()

    // Clear search, then let exact total arrive at 1500 ms
    fireEvent.click(scope.getByRole('button', { name: /Clear search/i }))
    await vi.advanceTimersByTimeAsync(1340)

    expect(headerTotal.getAttribute('title')).toBe('142 scripts')
    expect(headerTotal.querySelector('.usp-count-out')?.textContent).toBe('100+')
    expect(headerTotal.querySelector('.usp-count-in')?.textContent).toBe('142')
    expect(scope.getByText('Loaded 40 / 142 · Scroll for more')).not.toBeNull()

    await vi.advanceTimersByTimeAsync(220)
    expect(headerTotal.textContent).toBe('142')
    expect(headerTotal.querySelector('.usp-count-out')).toBeNull()
    expect(headerTotal.querySelector('.usp-count-in')).toBeNull()
  })

  it('renders new total immediately without animation classes when prefers-reduced-motion is enabled', async () => {
    vi.useFakeTimers()
    setMockReducedMotion(true)
    const { shadow } = createShadowHost()
    const scripts = Array.from({ length: 142 }, (_, i) => makeFakeScript(i))
    const services = createFakeServices({
      domain: 'github.com',
      scripts,
      pageSize: 100,
      exactTotalDelayMs: 1500,
      initialSettings: { notify: { mode: 'badge', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement
    expect(ring.textContent).toBe('100+')

    // Trigger exact total -> updates immediately with zero animation classes
    await vi.advanceTimersByTimeAsync(1500)
    expect(ring.textContent).toBe('142')
    expect(ring.getAttribute('aria-label')).toBe('142 scripts for github.com')
    expect(ring.querySelector('.usp-count-out')).toBeNull()
    expect(ring.querySelector('.usp-count-in')).toBeNull()

    // Also verify Panel header under reduced motion
    mounted.destroy()
    mounted = null

    const panelServices = createFakeServices({
      domain: 'github.com',
      scripts,
      pageSize: 100,
      exactTotalDelayMs: 1500,
    })
    await panelServices.catalog.init()

    const { shadow: panelShadow } = createShadowHost()
    mounted = mountApp(panelShadow, panelServices, { mode: 'page', initiallyOpen: true })
    const headerTotal = panelShadow.querySelector('.usp-header-total') as HTMLElement
    expect(headerTotal.textContent).toBe('100+')

    await vi.advanceTimersByTimeAsync(1500)
    expect(headerTotal.textContent).toBe('142')
    expect(headerTotal.querySelector('.usp-count-out')).toBeNull()
    expect(headerTotal.querySelector('.usp-count-in')).toBeNull()
  })

  it('fits "100+", "1.3万", and "4,057" inside the circular ring chip without switching to pill', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: Array.from({ length: 120 }, (_, i) => makeFakeScript(i)),
      pageSize: 100,
      exactTotalDelayMs: -1,
      initialSettings: {
        language: 'zh-CN',
        notify: { mode: 'badge', toastSeconds: 6 },
      },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement
    const countEl = ring.querySelector('.usp-ring-count') as HTMLElement

    // "100+" -> 4 ASCII chars -> circular chip, size="sm"
    expect(ring.textContent).toBe('100+')
    expect(ring.getAttribute('data-pill')).toBe('false')
    expect(countEl.getAttribute('data-size')).toBe('sm')

    // "1.3万" (zh-CN compact) -> 4 chars -> circular chip, size="sm"
    setMockReducedMotion(true)
    services.resolveExactTotal(13_000)
    await waitFor(() => {
      expect(ring.textContent).toBe('1.3万')
    })
    expect(ring.getAttribute('data-pill')).toBe('false')
    expect(countEl.getAttribute('data-size')).toBe('sm')

    // "4,057" (zh-CN < 10,000) -> 5 ASCII chars -> circular chip, size="xs"
    services.resolveExactTotal(4057)
    await waitFor(() => {
      expect(ring.textContent).toBe('4,057')
    })
    expect(ring.getAttribute('data-pill')).toBe('false')
    expect(countEl.getAttribute('data-size')).toBe('xs')
  })
})
