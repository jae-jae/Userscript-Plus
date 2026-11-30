import { fireEvent, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type MountedApp, mountApp } from '../src/index'
import { createFakeServices, makeFakeScript } from '../src/testing/fake-services'
import { observerRecords, triggerAllIntersectionObservers } from './setup'

function createClosedShadowHost() {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const shadow = host.attachShadow({ mode: 'closed' })
  return { host, shadow }
}

function getAppScope(root: ShadowRoot | HTMLElement) {
  const el = root.querySelector('.usp-root')
  if (!el) throw new Error('Expected .usp-root to be mounted')
  return within(el as HTMLElement)
}

describe('closed shadow root and review fixes', () => {
  let mounted: MountedApp | null = null

  afterEach(() => {
    mounted?.destroy()
    mounted = null
  })

  it('keeps filter popover open on checkbox click, applies filter, and closes on outside click or Escape', async () => {
    const { host, shadow } = createClosedShadowHost()
    expect(host.shadowRoot).toBeNull()

    const services = createFakeServices({
      scripts: [
        makeFakeScript(0, { name: 'English Script', locale: 'en' }),
        makeFakeScript(1, { name: 'Japanese Script', locale: 'ja' }),
      ],
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    // Open filter popover
    const filterBtn = scope.getByRole('button', { name: /Filters/i })
    fireEvent.click(filterBtn)
    expect(shadow.querySelector('.usp-filter-popover')).not.toBeNull()

    // Click language checkbox inside closed ShadowRoot using composed pointerdown + click
    const jaCheckbox = scope.getByRole('checkbox', { name: /ja/i }) as HTMLInputElement
    jaCheckbox.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))
    fireEvent.click(jaCheckbox)

    await waitFor(() => {
      expect(services.settings.value.value.filters.locales).toEqual(['ja'])
      expect(scope.getByText('Japanese Script')).not.toBeNull()
      expect(scope.queryByText('English Script')).toBeNull()
    })
    // Popover must remain open after clicking inside it
    expect(shadow.querySelector('.usp-filter-popover')).not.toBeNull()

    // Clicking outside the shadow host closes the popover
    const outsideEl = document.createElement('div')
    document.body.appendChild(outsideEl)
    outsideEl.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))

    await waitFor(() => {
      expect(shadow.querySelector('.usp-filter-popover')).toBeNull()
    })

    // Re-open popover and press Escape -> closes popover without closing panel
    fireEvent.click(filterBtn)
    expect(shadow.querySelector('.usp-filter-popover')).not.toBeNull()

    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(shadow.querySelector('.usp-filter-popover')).toBeNull()
      expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    })
  })

  it('closes filter popover when clicking inside the panel outside the popover in closed shadow root', async () => {
    const { shadow } = createClosedShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    fireEvent.click(scope.getByRole('button', { name: /Filters/i }))
    expect(shadow.querySelector('.usp-filter-popover')).not.toBeNull()

    const headerDomain = shadow.querySelector('.usp-header-domain') as HTMLElement
    headerDomain.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }))

    await waitFor(() => {
      expect(shadow.querySelector('.usp-filter-popover')).toBeNull()
    })
  })

  it('stops key events from leaking to document and scopes "/" shortcut to open panel vs page', async () => {
    vi.useFakeTimers()
    const { shadow } = createClosedShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0, { name: 'Foo/Bar Script' }), makeFakeScript(1, { name: 'Plain Script' })],
      initialSettings: { notify: { mode: 'badge', toastSeconds: 6 } },
    })
    await services.catalog.init()

    const docKeyDownSpy = vi.fn()
    const docKeyPressSpy = vi.fn()
    const docKeyUpSpy = vi.fn()
    document.addEventListener('keydown', docKeyDownSpy)
    document.addEventListener('keypress', docKeyPressSpy)
    document.addEventListener('keyup', docKeyUpSpy)

    try {
      // Mount with panel closed initially
      mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: false })
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()

      // 1. With panel closed, "/" on the page is NOT intercepted and reaches document
      const closedPageSlash = new KeyboardEvent('keydown', {
        key: '/',
        bubbles: true,
        cancelable: true,
        composed: true,
      })
      document.body.dispatchEvent(closedPageSlash)
      expect(closedPageSlash.defaultPrevented).toBe(false)
      expect(docKeyDownSpy).toHaveBeenCalledTimes(1)

      // Open the panel
      docKeyDownSpy.mockClear()
      mounted.open()
      await vi.advanceTimersByTimeAsync(0)

      const scope = getAppScope(shadow)
      const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i }) as HTMLInputElement
      const refreshBtn = scope.getByRole('button', { name: /Refresh scripts/i })

      // 2. With panel open and non-editable page focus, "/" focuses search and document listener does NOT see it
      document.body.focus()
      const openPageSlash = new KeyboardEvent('keydown', {
        key: '/',
        bubbles: true,
        cancelable: true,
        composed: true,
      })
      document.body.dispatchEvent(openPageSlash)
      expect(openPageSlash.defaultPrevented).toBe(true)
      expect(shadow.activeElement).toBe(searchInput)
      expect(docKeyDownSpy).not.toHaveBeenCalled()

      // 3. With panel open and page input focused, "/" is NOT intercepted
      const pageInput = document.createElement('input')
      document.body.appendChild(pageInput)
      pageInput.focus()
      const pageInputSlash = new KeyboardEvent('keydown', {
        key: '/',
        bubbles: true,
        cancelable: true,
        composed: true,
      })
      pageInput.dispatchEvent(pageInputSlash)
      expect(pageInputSlash.defaultPrevented).toBe(false)
      expect(docKeyDownSpy).toHaveBeenCalledTimes(1)

      // 4. With non-editable element inside closed shadow root focused, "/" focuses search without leaking
      docKeyDownSpy.mockClear()
      refreshBtn.focus()
      const internalSlash = new KeyboardEvent('keydown', {
        key: '/',
        bubbles: true,
        cancelable: true,
        composed: true,
      })
      refreshBtn.dispatchEvent(internalSlash)
      expect(internalSlash.defaultPrevented).toBe(true)
      expect(shadow.activeElement).toBe(searchInput)
      expect(docKeyDownSpy).not.toHaveBeenCalled()

      // 5. Typing keys (including "/") in search input inserts them and document listeners never see them
      searchInput.focus()
      for (const key of ['a', '/', 'b', 'Enter']) {
        const kd = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, composed: true })
        const kp = new KeyboardEvent('keypress', { key, bubbles: true, cancelable: true, composed: true })
        const ku = new KeyboardEvent('keyup', { key, bubbles: true, cancelable: true, composed: true })
        searchInput.dispatchEvent(kd)
        searchInput.dispatchEvent(kp)
        searchInput.dispatchEvent(ku)
        expect(kd.defaultPrevented).toBe(false)
      }
      expect(docKeyDownSpy).not.toHaveBeenCalled()
      expect(docKeyPressSpy).not.toHaveBeenCalled()
      expect(docKeyUpSpy).not.toHaveBeenCalled()

      fireEvent.input(searchInput, { target: { value: 'Foo/' } })
      expect(searchInput.value).toBe('Foo/')
      await vi.advanceTimersByTimeAsync(160)
      expect(scope.getByText('Foo/Bar Script')).not.toBeNull()
      expect(scope.queryByText('Plain Script')).toBeNull()
    } finally {
      document.removeEventListener('keydown', docKeyDownSpy)
      document.removeEventListener('keypress', docKeyPressSpy)
      document.removeEventListener('keyup', docKeyUpSpy)
    }
  })

  it('does not call loadMore from sentinel during active search and calls loadMore once per intersection without search', async () => {
    vi.useFakeTimers()
    const { shadow } = createClosedShadowHost()
    const scripts = Array.from({ length: 60 }, (_, i) =>
      makeFakeScript(i, { name: i < 5 ? `Needle ${i}` : `Script ${i}` }),
    )
    const services = createFakeServices({ scripts, pageSize: 20 })
    const loadMoreSpy = vi.spyOn(services.catalog, 'loadMore')
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    // Observer is created once for the mounted list
    expect(observerRecords).toHaveLength(1)

    // Activate search -> sentinel must NOT call loadMore even when triggered repeatedly
    const searchInput = scope.getByRole('searchbox', { name: /Search scripts/i }) as HTMLInputElement
    fireEvent.input(searchInput, { target: { value: 'Needle' } })
    await vi.advanceTimersByTimeAsync(160)

    expect(scope.getByRole('button', { name: /Load all/i })).not.toBeNull()

    triggerAllIntersectionObservers(true)
    triggerAllIntersectionObservers(false)
    triggerAllIntersectionObservers(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(loadMoreSpy).not.toHaveBeenCalled()

    // Clear search -> observer still not recreated unnecessarily, and infinite scroll resumes
    fireEvent.click(scope.getByRole('button', { name: /Clear search/i }))
    await vi.advanceTimersByTimeAsync(0)
    expect(observerRecords).toHaveLength(1)

    // Triggering true multiple times in the same intersection calls loadMore at most once
    triggerAllIntersectionObservers(true)
    await vi.advanceTimersByTimeAsync(0)
    triggerAllIntersectionObservers(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(loadMoreSpy).toHaveBeenCalledTimes(1)
    expect(services.catalog.state.value.items).toHaveLength(40)

    // Observer is still the single instance (not recreated when items/hasMore changed)
    expect(observerRecords).toHaveLength(1)

    // Leaving intersection and re-entering triggers the next page once
    triggerAllIntersectionObservers(false)
    triggerAllIntersectionObservers(true)
    await vi.advanceTimersByTimeAsync(0)
    expect(loadMoreSpy).toHaveBeenCalledTimes(2)
    expect(services.catalog.state.value.items).toHaveLength(60)
  })

  it('blocks unsafe URLs from click handlers, disables unsafe installUrl, and renders unsafe links as plain text', async () => {
    const { shadow } = createClosedShadowHost()
    const unsafeScript = makeFakeScript(0, {
      name: 'Unsafe Script',
      url: 'javascript:alert(1)',
      installUrl: 'javascript:alert(2)',
      supportUrl: 'data:text/html,<script>alert(3)</script>',
      authors: [{ name: 'BadActor', url: 'javascript:alert(4)' }],
    })
    const services = createFakeServices({ scripts: [unsafeScript] })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    // Name & author render as plain text, not links
    expect(scope.queryByRole('link', { name: /Unsafe Script/i })).toBeNull()
    expect(scope.getByText('Unsafe Script')).not.toBeNull()
    expect(scope.queryByRole('link', { name: 'BadActor' })).toBeNull()
    expect(scope.getAllByText('BadActor').length).toBeGreaterThan(0)

    // Clicking title/author plain text opens details instead of calling openUrl
    fireEvent.click(scope.getByText('Unsafe Script'))
    expect(services.openedUrls).toHaveLength(0)

    // Install button is disabled with explanatory title and clicking does not call services.install
    const installBtn = scope.getByRole('button', { name: /Install/i }) as HTMLButtonElement
    expect(installBtn.disabled).toBe(true)
    expect(installBtn.title).toContain('unsafe')
    fireEvent.click(installBtn)
    expect(services.installedScripts).toHaveLength(0)

    // Details support & source page render as plain text and do not call openUrl
    const rowToggle = shadow.querySelector('.usp-row-toggle') as HTMLElement
    expect(rowToggle.getAttribute('aria-expanded')).toBe('true')
    expect(scope.queryByRole('link', { name: 'Support' })).toBeNull()
    expect(scope.queryByRole('link', { name: 'Source page' })).toBeNull()
    fireEvent.click(scope.getByText('Support'))
    fireEvent.click(scope.getByText('Source page'))
    expect(services.openedUrls).toHaveLength(0)
  })

  it('uses pointer capture on badge drag and does not swallow the next click when drag ends outside without click', async () => {
    vi.useFakeTimers()
    const { shadow } = createClosedShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: {
        notify: { mode: 'badge', toastSeconds: 6 },
        badge: { corner: 'br', offsetY: 24 },
      },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const badge = shadow.querySelector('.usp-badge') as HTMLButtonElement
    const setCaptureSpy = vi.fn()
    const releaseCaptureSpy = vi.fn()
    badge.setPointerCapture = setCaptureSpy
    badge.releasePointerCapture = releaseCaptureSpy

    // Drag badge and release outside (no click event fires after pointerup)
    fireEvent.pointerDown(badge, { clientY: 500, button: 0, pointerType: 'mouse', pointerId: 7 })
    fireEvent.pointerMove(window, { clientY: 420, pointerId: 7 })
    expect(setCaptureSpy).toHaveBeenCalledWith(7)

    fireEvent.pointerUp(window, { clientY: 420, pointerId: 7 })
    expect(releaseCaptureSpy).toHaveBeenCalledWith(7)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    // Next macrotask clears the stale justDragged flag
    await vi.advanceTimersByTimeAsync(0)

    // Subsequent click opens the panel normally
    fireEvent.click(badge)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
  })
})
