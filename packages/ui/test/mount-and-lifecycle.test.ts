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

  it('shows the logo first, then switches the ring to the script count', async () => {
    vi.useFakeTimers()
    try {
      const { shadow } = createShadowHost()
      const services = createFakeServices({
        scripts: [makeFakeScript(0), makeFakeScript(1), makeFakeScript(2)],
      })
      await services.catalog.init()
      mounted = mountApp(shadow, services, { mode: 'page' })

      const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement
      const center = ring.querySelector('.usp-ring-center') as HTMLElement
      expect(ring.getAttribute('data-phase')).toBe('logo')
      expect(center.getAttribute('data-phase')).toBe('logo')
      expect(center.querySelector('.usp-ring-logo svg')).not.toBeNull()
      expect(center.querySelector('.usp-ring-logo')?.getAttribute('aria-hidden')).toBe('true')
      // The accessible name is the count from the start; the logo is decorative.
      expect(ring.getAttribute('aria-label')).toBe('3 scripts for github.com')

      await vi.advanceTimersByTimeAsync(650)
      expect(ring.getAttribute('data-phase')).toBe('logo')
      await vi.advanceTimersByTimeAsync(100)
      expect(ring.getAttribute('data-phase')).toBe('count')
      expect(center.getAttribute('data-phase')).toBe('count')
      expect(center.querySelector('.usp-ring-count')?.textContent).toBe('3')
    } finally {
      vi.useRealTimers()
    }
  })

  it('skips the logo phase with reduced motion', async () => {
    setMockReducedMotion(true)
    const { shadow } = createShadowHost()
    const services = createFakeServices({ scripts: [makeFakeScript(0)] })
    await services.catalog.init()
    mounted = mountApp(shadow, services, { mode: 'page' })
    const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement
    expect(ring.getAttribute('data-phase')).toBe('count')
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

  it('shows countdown ring with count and accessible name, removes it after toastSeconds, and pauses on hover/focus', async () => {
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

    expect(shadow.querySelector('.usp-toast')).toBeNull()
    expect(shadow.querySelector('.usp-badge')).toBeNull()

    const ring = scope.getByRole('button', { name: '3 scripts for github.com' })
    expect(ring.classList.contains('usp-ring')).toBe(true)
    expect(ring.getAttribute('title')).toBe('3 scripts for github.com')
    expect(ring.textContent).toBe('3')
    expect(ring.querySelector('.usp-ring-progress')).not.toBeNull()

    // Hover pauses countdown after 3s (leave before 300ms hover-open threshold)
    await vi.advanceTimersByTimeAsync(3000)
    fireEvent.mouseEnter(ring)
    await vi.advanceTimersByTimeAsync(200)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    // Leaving resumes countdown with ~2s remaining (does not open at 200ms)
    fireEvent.mouseLeave(ring)
    await vi.advanceTimersByTimeAsync(200)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    // Focus also pauses countdown
    fireEvent.focus(ring)
    await vi.advanceTimersByTimeAsync(5000)
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    fireEvent.blur(ring)
    await vi.advanceTimersByTimeAsync(1700)
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    // Remaining ~100ms expires + 220ms fade+scale(.8) exit animation -> ring disappears completely
    await vi.advanceTimersByTimeAsync(400)
    expect(shadow.querySelector('.usp-ring')).toBeNull()
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
  })

  it('opens panel after 300ms hover, cancels hover-open when leaving at 200ms, and stays open when pointer leaves panel', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0)],
      totalOverride: 1310,
      initialSettings: { notify: { mode: 'toast', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)
    const ring = scope.getByRole('button', { name: '1,310 scripts for github.com' })
    expect(ring.textContent).toBe('1.3K')

    // Leaving at 200ms cancels hover-open
    fireEvent.mouseEnter(ring)
    await vi.advanceTimersByTimeAsync(200)
    fireEvent.mouseLeave(ring)
    await vi.advanceTimersByTimeAsync(200)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    // Resting for 300ms opens the panel
    fireEvent.mouseEnter(ring)
    await vi.advanceTimersByTimeAsync(299)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    await vi.advanceTimersByTimeAsync(1)
    const dialog = shadow.querySelector('[role="dialog"]') as HTMLElement
    expect(dialog).not.toBeNull()
    expect(shadow.querySelector('.usp-ring')).toBeNull()

    // Leaving the panel or clicking outside does NOT close the panel
    fireEvent.mouseLeave(dialog)
    const backdrop = shadow.querySelector('.usp-backdrop') as HTMLElement
    fireEvent.click(backdrop)
    document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    await vi.advanceTimersByTimeAsync(500)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
  })

  it('opens immediately on click, closes via × or Escape dismissing everything, and open() reopens afterwards', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'toast', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)
    const ring = scope.getByRole('button', { name: '1 script for github.com' })

    fireEvent.click(ring)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    expect(shadow.querySelector('.usp-ring')).toBeNull()

    // Close via × button -> nothing remains on the page
    fireEvent.click(scope.getByRole('button', { name: 'Close panel' }))
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      expect(shadow.querySelector('.usp-ring')).toBeNull()
    })

    // Reopen via MountedApp.open() (menu command)
    mounted.open()
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    })

    // Close via Escape -> dismisses again
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      expect(shadow.querySelector('.usp-ring')).toBeNull()
    })
  })

  it('keeps static ring in badge mode, never auto-hides, and brings ring back on close with focus restored', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: Array.from({ length: 12 }, (_, i) => makeFakeScript(i)),
      initialSettings: { notify: { mode: 'badge', toastSeconds: 3 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const scope = getAppScope(shadow)
    const ring = scope.getByRole('button', { name: '12 scripts for github.com' })
    expect(ring.textContent).toBe('12')

    // Never auto-hides even far past toastSeconds
    await vi.advanceTimersByTimeAsync(20_000)
    expect(shadow.querySelector('.usp-ring')).not.toBeNull()

    // Click opens panel
    fireEvent.click(ring)
    expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()

    // Escape closes panel and brings ring back with focus restored
    fireEvent.keyDown(window, { key: 'Escape' })
    await vi.advanceTimersByTimeAsync(300)
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
    const returnedRing = shadow.querySelector('.usp-ring')
    expect(returnedRing).not.toBeNull()
    expect(shadow.activeElement === returnedRing || document.activeElement === returnedRing).toBe(true)
  })

  it('supports vertical dragging on ring without opening panel (and cancels hover timer) and persists offsetY', async () => {
    vi.useFakeTimers()
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: {
        notify: { mode: 'toast', toastSeconds: 6 },
        badge: { corner: 'br', offsetY: 24 },
      },
    })
    const updateSpy = vi.spyOn(services.settings, 'update')
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    const ring = shadow.querySelector('.usp-ring') as HTMLButtonElement

    fireEvent.mouseEnter(ring)
    fireEvent.pointerDown(ring, { clientY: 500, button: 0, pointerType: 'mouse' })
    fireEvent.pointerMove(window, { clientY: 400 })
    await vi.advanceTimersByTimeAsync(350)
    // Hover-open was cancelled when drag started
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    fireEvent.pointerUp(window, { clientY: 400 })
    fireEvent.click(ring)

    expect(shadow.querySelector('[role="dialog"]')).toBeNull()
    expect(updateSpy).toHaveBeenCalledWith({
      badge: { corner: 'br', offsetY: 124 },
    })
  })

  it('supports silent mode: renders nothing initially, open() opens panel, close() dismisses', async () => {
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { notify: { mode: 'silent', toastSeconds: 6 } },
    })
    await services.catalog.init()

    mounted = mountApp(shadow, services, { mode: 'page' })
    expect(shadow.querySelector('.usp-ring')).toBeNull()
    expect(shadow.querySelector('[role="dialog"]')).toBeNull()

    mounted.open()
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
    })

    mounted.close()
    await waitFor(() => {
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
      expect(shadow.querySelector('.usp-ring')).toBeNull()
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
      expect(shadow.querySelector('.usp-ring')).toBeNull()
    })
  })

  it('renders popup mode directly as panel without ring or close button', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const services = createFakeServices({
      domain: 'empty.example',
      scripts: [],
    })
    await services.catalog.init()

    mounted = mountApp(host, services, { mode: 'popup' })
    const scope = getAppScope(host)

    expect(host.querySelector('.usp-ring')).toBeNull()
    expect(scope.getByRole('dialog')).not.toBeNull()
    expect(scope.queryByRole('button', { name: /Close panel/i })).toBeNull()
    expect(scope.getByText(/No userscripts found for empty\.example/i)).not.toBeNull()
  })

  it('animates ring stroke-dashoffset and pauses/resumes WAAPI animation on hover and focus, then fades on expiry', async () => {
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
    const cancelSpy = vi.fn()
    const origSvgAnimate = SVGElement.prototype.animate
    const origHtmlAnimate = HTMLElement.prototype.animate

    const svgAnimateMock = vi.fn(() => ({
      pause: pauseSpy,
      play: playSpy,
      cancel: cancelSpy,
      onfinish: null,
      finished: Promise.resolve(),
    })) as unknown as typeof Element.prototype.animate

    const htmlAnimateMock = vi.fn(() => {
      const anim = {
        pause: vi.fn(),
        play: vi.fn(),
        cancel: vi.fn(),
        onfinish: null as (() => void) | null,
        finished: Promise.resolve(),
      }
      setTimeout(() => anim.onfinish?.(), 220)
      return anim as unknown as Animation
    })

    SVGElement.prototype.animate = svgAnimateMock
    HTMLElement.prototype.animate = htmlAnimateMock

    try {
      mounted = mountApp(shadow, services, { mode: 'page' })
      const ring = shadow.querySelector('.usp-ring') as HTMLElement
      expect(svgAnimateMock).toHaveBeenCalledWith(
        [{ strokeDashoffset: 0 }, { strokeDashoffset: expect.any(Number) }],
        expect.objectContaining({ duration: 5000, easing: 'linear', fill: 'forwards' }),
      )

      fireEvent.mouseEnter(ring)
      expect(pauseSpy).toHaveBeenCalled()

      fireEvent.mouseLeave(ring)
      expect(playSpy).toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(5000)
      expect(htmlAnimateMock).toHaveBeenCalledWith(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.8)' },
        ],
        expect.objectContaining({ duration: 220, fill: 'forwards' }),
      )
      // Still visible mid-fade, removed after 220ms
      expect(shadow.querySelector('.usp-ring')).not.toBeNull()
      await vi.advanceTimersByTimeAsync(220)
      expect(shadow.querySelector('.usp-ring')).toBeNull()
    } finally {
      SVGElement.prototype.animate = origSvgAnimate
      HTMLElement.prototype.animate = origHtmlAnimate
    }
  })

  it('shows ring statically under prefers-reduced-motion: reduce and removes it when time is up', async () => {
    vi.useFakeTimers()
    setMockReducedMotion(true)
    const { shadow } = createShadowHost()
    const services = createFakeServices({
      domain: 'github.com',
      scripts: [makeFakeScript(0), makeFakeScript(1)],
      initialSettings: { notify: { mode: 'toast', toastSeconds: 4 } },
    })
    await services.catalog.init()

    const svgAnimateSpy = vi.fn()
    const origSvgAnimate = SVGElement.prototype.animate
    SVGElement.prototype.animate = svgAnimateSpy

    try {
      mounted = mountApp(shadow, services, { mode: 'page' })
      expect(shadow.querySelector('.usp-ring')).not.toBeNull()
      expect(svgAnimateSpy).not.toHaveBeenCalled()

      await vi.advanceTimersByTimeAsync(3900)
      expect(shadow.querySelector('.usp-ring')).not.toBeNull()

      await vi.advanceTimersByTimeAsync(100)
      expect(shadow.querySelector('.usp-ring')).toBeNull()

      // Open & close panel synchronously under reduced motion
      mounted.open()
      await vi.advanceTimersByTimeAsync(0)
      expect(shadow.querySelector('[role="dialog"]')).not.toBeNull()
      expect(shadow.querySelector('.usp-row--enter')).toBeNull()

      mounted.close()
      await vi.advanceTimersByTimeAsync(0)
      expect(shadow.querySelector('[role="dialog"]')).toBeNull()
    } finally {
      SVGElement.prototype.animate = origSvgAnimate
    }
  })
})
