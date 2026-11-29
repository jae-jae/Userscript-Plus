import { signal } from '@preact/signals'
import type { ThemeSetting } from '@usp/core'

export interface SystemThemeTracker {
  readonly isDark: { readonly value: boolean }
  destroy(): void
}

const QUERY = '(prefers-color-scheme: dark)'

/**
 * Observe `(prefers-color-scheme: dark)` with graceful fallback when `matchMedia` is absent.
 */
export function createSystemThemeTracker(): SystemThemeTracker {
  const isDark = signal(false)
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return { isDark, destroy: () => {} }
  }

  let mql: MediaQueryList | null = null
  try {
    mql = window.matchMedia(QUERY)
  } catch {
    return { isDark, destroy: () => {} }
  }

  isDark.value = Boolean(mql.matches)
  const onChange = (event: MediaQueryListEvent) => {
    isDark.value = event.matches
  }

  if (typeof mql.addEventListener === 'function') {
    mql.addEventListener('change', onChange)
  } else if (typeof mql.addListener === 'function') {
    mql.addListener(onChange)
  }

  return {
    isDark,
    destroy: () => {
      if (!mql) return
      if (typeof mql.removeEventListener === 'function') {
        mql.removeEventListener('change', onChange)
      } else if (typeof mql.removeListener === 'function') {
        mql.removeListener(onChange)
      }
    },
  }
}

export function resolveTheme(setting: ThemeSetting, systemDark: boolean): 'light' | 'dark' {
  if (setting === 'dark') return 'dark'
  if (setting === 'light') return 'light'
  return systemDark ? 'dark' : 'light'
}
