import { afterEach, vi } from 'vitest'

export interface MockObserverRecord {
  callback: IntersectionObserverCallback
  elements: Set<Element>
  trigger(isIntersecting?: boolean): void
}

export const observerRecords: MockObserverRecord[] = []

class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null
  readonly rootMargin: string
  readonly scrollMargin: string
  readonly thresholds: ReadonlyArray<number>
  private readonly record: MockObserverRecord

  constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
    this.root = options.root ?? null
    this.rootMargin = options.rootMargin ?? '0px'
    this.scrollMargin = options.scrollMargin ?? '0px'
    this.thresholds = Array.isArray(options.threshold) ? options.threshold : [options.threshold ?? 0]

    this.record = {
      callback,
      elements: new Set(),
      trigger: (isIntersecting = true) => {
        const entries = Array.from(this.record.elements).map(
          (target) =>
            ({
              target,
              isIntersecting,
              intersectionRatio: isIntersecting ? 1 : 0,
              boundingClientRect: target.getBoundingClientRect(),
              intersectionRect: target.getBoundingClientRect(),
              rootBounds: null,
              time: Date.now(),
            }) as IntersectionObserverEntry,
        )
        if (entries.length > 0) {
          callback(entries, this)
        }
      },
    }
    observerRecords.push(this.record)
  }

  observe(target: Element): void {
    this.record.elements.add(target)
  }

  unobserve(target: Element): void {
    this.record.elements.delete(target)
  }

  disconnect(): void {
    this.record.elements.clear()
  }

  takeRecords(): IntersectionObserverEntry[] {
    return []
  }
}

export function triggerAllIntersectionObservers(isIntersecting = true): void {
  for (const rec of [...observerRecords]) {
    rec.trigger(isIntersecting)
  }
}

let darkModeMatches = false
let reducedMotionMatches = false
const mediaListeners = new Set<(e: MediaQueryListEvent) => void>()

export function setMockSystemDark(dark: boolean): void {
  darkModeMatches = dark
  const event = {
    matches: dark,
    media: '(prefers-color-scheme: dark)',
  } as MediaQueryListEvent
  for (const listener of [...mediaListeners]) {
    listener(event)
  }
}

export function setMockReducedMotion(reduced: boolean): void {
  reducedMotionMatches = reduced
}

function installGlobals() {
  globalThis.IntersectionObserver = MockIntersectionObserver

  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    writable: true,
    value: vi.fn((query: string): MediaQueryList => {
      const isDarkQuery = query.includes('prefers-color-scheme: dark')
      const isReducedQuery = query.includes('prefers-reduced-motion: reduce')
      return {
        get matches() {
          if (isDarkQuery) return darkModeMatches
          if (isReducedQuery) return reducedMotionMatches
          return false
        },
        media: query,
        onchange: null,
        addEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
          if (isDarkQuery && typeof fn === 'function') {
            mediaListeners.add(fn as (e: MediaQueryListEvent) => void)
          }
        },
        removeEventListener: (_type: string, fn: EventListenerOrEventListenerObject) => {
          if (typeof fn === 'function') {
            mediaListeners.delete(fn as (e: MediaQueryListEvent) => void)
          }
        },
        addListener: (fn: (this: MediaQueryList, ev: MediaQueryListEvent) => void) => {
          if (isDarkQuery) mediaListeners.add(fn)
        },
        removeListener: (fn: (this: MediaQueryList, ev: MediaQueryListEvent) => void) => {
          mediaListeners.delete(fn)
        },
        dispatchEvent: () => true,
      } as MediaQueryList
    }),
  })
}

installGlobals()

afterEach(() => {
  observerRecords.length = 0
  mediaListeners.clear()
  darkModeMatches = false
  reducedMotionMatches = false
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  vi.useRealTimers()
})
