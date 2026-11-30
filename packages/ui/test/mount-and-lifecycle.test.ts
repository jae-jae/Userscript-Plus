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

describe('mountApp & page/popup lifecycle', () => {
  let mounted: MountedApp | null = null

  afterEach(() => {
    mounted?.destroy()
    mounted = null
  })

  it('injects styles into ShadowRoot and cleans up DOM and styles on destroy', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'badge', toastSeconds: 6 } },
    })
    await services.catalog.init()

    const hadAdoptedBefore = Array.isArray(shadow.adoptedStyleSheets) ? shadow.adoptedStyleSheets.length : 0

    mounted = mountApp(shadow, services, { mode: 'page' })

    if (hadAdoptedBefore !== undefined && shadow.adoptedStyleSheets?.length) {
      expect(shadow.adoptedStyleSheets.length).toBeGreaterThan(hadAdoptedBefore)
    } else {
      const styleEl = shadow.querySelector('style[data-usp-styles]')
      expect(styleEl).not.toBeNull()
      expect(styleEl?.textContent).toContain('--usp-z: 2147483646')
    }

    expect(shadow.querySelector('.usp-root')).not.toBeNull()

    mounted.destroy()
    mounted = null

    expect(shadow.querySelector('.usp-root')).toBeNull()
    expect(shadow.querySelector('style[data-usp-styles]')).toBeNull()
    if (Array.isArray(shadow.adoptedStyleSheets)) {
      expect(shadow.adoptedStyleSheets.length).toBe(hadAdoptedBefore)
    }
  })

  it('falls back to <style> element when adoptedStyleSheets throws', async () => {
    const { shadow } = createShadowHost()
    Object.defineProperty(shadow, 'adoptedStyleSheets', {
      configurable: true,
      get() {
        return []
      },
      set() {
        throw new Error('Not supported')
      },
    })

    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'badge', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const styleEl = shadow.querySelector('style[data-usp-styles]')
    expect(styleEl).not.toBeNull()
    expect(styleEl?.textContent).toContain(':host')

    mounted.destroy()
    mounted = null
    expect(shadow.querySelector('style[data-usp-styles]')).toBeNull()
  })

  it('shows toast in toast mode, collapses to badge after toastSeconds, and pauses on hover', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0), makeFakeScript(1), makeFakeScript(2)],
      initialSettings: { notify: { mode: 'toast', toastSeconds: 5 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)

    const toast = scope.getByRole('status')
    expect(toast.getAttribute('aria-live')).toBe('polite')
    expect(toast.textContent).toContain('3 scripts for github.com')
    expect(shadow.querySelector('.usp-badge')).toBeNull()

    // Hover pauses timer after 3 seconds
    vi.advanceTimersByTime(3000)
    fireEvent.mouseEnter(toast)
    vi.advanceTimersByTime(10000)
    // Still visible because hovered
    expect(shadow.querySelector('.usp-toast')).not.toBeNull()
    expect(shadow.querySelector('.usp-badge')).toBeNull()

    // Leave resumes remaining ~2s (+ 220ms collapse animation)
    fireEvent.mouseLeave(toast)
    await vi.advanceTimersByTimeAsync(1900)
    expect(shadow.querySelector('.usp-toast')).not.toBeNull()

    await vi.advanceTimersByTimeAsync(450)
    expect(shadow.querySelector('.usp-toast')).toBeNull()
    expect(shadow.querySelector('.usp-badge')).not.toBeNull()
  })

  it('renders badge mode directly and opens panel on badge click, closes on Escape returning focus to badge', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: Array.from({ length: 12 }, (_, i) => makeFakeScript(i)),
      initialSettings: { notify: { mode: 'badge', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    expect(shadow.querySelector('.usp-toast')).toBeNull()

    const scope = getAppScope(shadow)
    const badge = scope.getByRole('button', { name: /12 scripts for github\.com/i })
    expect(badge.textContent).toContain('12')

    fireEvent.click(badge)

    const dialog = await scope.findByRole('dialog', {
      name: /Userscript\+ scripts for github\.com/i,
    })
    expect(dialog).not.toBeNull()

    fireEvent.keyDown(window, { key: 'Escape' })

    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      const returnedBadge = shadow.querySelector('.usp-badge')
      expect(returnedBadge).not.toBeNull()
      expect(shadow.activeElement === returnedBadge || document.activeElement === returnedBadge).toBe(true)
    })
  })

  it('supports vertical dragging on badge without opening panel and persists offsetY', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: {
        notify: { mode: 'badge', toastSeconds: 6 },
        badge: { corner: 'br', offsetY: 24 },
      },
    })
    const updateSpy = vi.spyOn(services.settings, 'update')
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const badge = shadow.querySelector('.usp-badge') as HTMLButtonElement

    fireEvent.pointerDown(badge, { clientY: 500, button: 0, pointerType: 'mouse' })
    fireEvent.pointerMove(window, { clientY: 400 })
    fireEvent.pointerUp(window, { clientY: 400 })
    fireEvent.click(badge)

    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
    expect(updateSpy).toHaveBeenCalledWith({
      badge: { corner: 'br', offsetY: 124 },
    })
  })

  it('supports silent mode: renders nothing initially, open() opens panel, close() reveals badge', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'silent', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    expect(shadow.querySelector('.usp-toast')).toBeNull()
    expect(shadow.querySelector('.usp-badge')).toBeNull()
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    mounted.open()
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    })

    mounted.close()
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      expect(shadow.querySelector('.usp-badge')).not.toBeNull()
    })
  })

  it('hides page UI and updates disabledHosts when "Hide on this site" is clicked', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'example.com',
      scripts: [makeFakeScript(0)],
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page', initiallyOpen: true })
    const scope = getAppScope(shadow)

    const hideBtn = scope.getByRole('button', { name: /Hide on this site/i })
    fireEvent.click(hideBtn)

    await waitFor(() => {
      expect(services.settings.value.value.disabledHosts).toContain('example.com')
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      expect(shadow.querySelector('.usp-badge')).toBeNull()
      expect(shadow.querySelector('.usp-toast')).toBeNull()
    })
  })

  it('renders popup mode directly as panel without badge, toast, or close button', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const services = createFakeServices({
      domain: 'empty.example',
      scripts: [],
    })
    await services.catalog.init()

    mounted = mountApp(host, services, { mode: 'popup' })
    const scope = getAppScope(host)

    expect(host.querySelector('.usp-toast')).toBeNull()
    expect(host.querySelector('.usp-badge')).toBeNull()
    expect(scope.getByRole('dialog')).not.toBeNull()
    expect(scope.queryByRole('button', { name: /Close panel/i })).toBeNull()
    expect(scope.getByText(/No userscripts found for empty\.example/i)).not.toBeNull()
  })

  it('pauses toast on focus, supports View/Dismiss, singular pluralization, compact badge count, and toggle()', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'single.test',
      scripts: [makeFakeScript(0)],
      totalOverride: 1300,
      initialSettings: { notify: { mode: 'toast', toastSeconds: 4 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)
    const toast = scope.getByRole('status')
    expect(toast.textContent).toContain('1,300 scripts for single.test')

    const viewBtn = scope.getByRole('button', { name: 'View' })
    fireEvent.focus(viewBtn)
    await vi.advanceTimersByTimeAsync(8000)
    expect(shadow.querySelector('.usp-toast')).not.toBeNull()

    fireEvent.click(scope.getByRole('button', { name: 'Dismiss' }))
    await vi.advanceTimersByTimeAsync(260)
    expect(shadow.querySelector('.usp-toast')).toBeNull()

    const badge = shadow.querySelector('.usp-badge') as HTMLButtonElement
    expect(badge).not.toBeNull()
    expect(badge.textContent).toContain('1.3K')

    mounted.toggle()
    await vi.advanceTimersByTimeAsync(0)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()

    mounted.toggle()
    await vi.advanceTimersByTimeAsync(300)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
  })

  it('animates toast countdown bar and pauses/resumes WAAPI animation on hover and focus', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'toast', toastSeconds: 5 } },
    })
    await services.catalog.init()

    const pauseSpy = vi.fn()
    const playSpy = vi.fn()
    const origAnimate = HTMLElement.prototype.animate
    HTMLElement.prototype.animate = vi.fn(() => {
      return {
        pause: pauseSpy,
        play: playSpy,
        cancel: vi.fn(),
        onfinish: null,
        finished: Promise.resolve(),
      } as unknown as Animation
    })

    try {
      mounted = mountApp(shadow, services, { mode: 'page' })
      const toast = shadow.querySelector('.usp-toast') as HTMLElement
      expect(toast.querySelector('.usp-toast-timer-bar')).not.toBeNull()

      fireEvent.mouseEnter(toast)
      expect(pauseSpy).toHaveBeenCalled()

      fireEvent.mouseLeave(toast)
      expect(playSpy).toHaveBeenCalled()
    } finally {
      HTMLElement.prototype.animate = origAnimate
    }
  })

  it('renders and transitions immediately without errors under prefers-reduced-motion: reduce', async () => {
    vi.useFakeTimers()
    setMockReducedMotion(true)
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0), makeFakeScript(1)],
      initialSettings: { notify: { mode: 'toast', toastSeconds: 4 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)
    expect(shadow.querySelector('.usp-toast')).not.toBeNull()

    // Dismiss collapses immediately without waiting 220ms
    fireEvent.click(scope.getByRole('button', { name: 'Dismiss' }))
    expect(shadow.querySelector('.usp-toast')).toBeNull()
    expect(shadow.querySelector('.usp-badge')).not.toBeNull()

    // Open & close panel synchronously under reduced motion
    mounted.open()
    await vi.advanceTimersByTimeAsync(0)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    expect(shadow.querySelector('.usp-row--enter')).toBeNull()

    mounted.close()
    await vi.advanceTimersByTimeAsync(0)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
  })
})
