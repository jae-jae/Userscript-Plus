import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { getCornerPositionStyle } from '../utils/format'
import { LogoIcon } from './Icons'

interface ToastProps {
  services: AppServices
  onView: () => void
  onDismiss: () => void
}

export function Toast({ services, onView, onDismiss }: ToastProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const count = catalogState.total ?? catalogState.items.length
  const formattedCount = i18n.formatNumber(count)
  const durationMs = Math.max(1, settings.notify.toastSeconds) * 1000

  const toastRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const remainingRef = useRef<number>(durationMs)
  const startedAtRef = useRef<number>(0)
  const hoveredRef = useRef(false)
  const focusedRef = useRef(false)
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  const clearTimer = () => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }

  const pauseTimer = () => {
    if (timerRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current
      remainingRef.current = Math.max(0, remainingRef.current - elapsed)
      clearTimer()
    }
  }

  const startTimer = () => {
    if (hoveredRef.current || focusedRef.current) return
    clearTimer()
    if (remainingRef.current <= 0) {
      onDismissRef.current()
      return
    }
    startedAtRef.current = Date.now()
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      onDismissRef.current()
    }, remainingRef.current)
  }

  useLayoutEffect(() => {
    remainingRef.current = durationMs
    startTimer()
    return () => {
      clearTimer()
    }
  }, [durationMs])

  const handleMouseEnter = () => {
    hoveredRef.current = true
    pauseTimer()
  }

  const handleMouseLeave = () => {
    hoveredRef.current = false
    startTimer()
  }

  const handleFocusCapture = () => {
    focusedRef.current = true
    pauseTimer()
  }

  const handleBlurCapture = (event: FocusEvent) => {
    const next = event.relatedTarget as Node | null
    if (next && toastRef.current?.contains(next)) return
    focusedRef.current = false
    startTimer()
  }

  const posStyle = getCornerPositionStyle(settings.badge.corner, settings.badge.offsetY)

  return (
    <div
      ref={toastRef}
      class="usp-toast"
      role="status"
      aria-live="polite"
      style={posStyle}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
    >
      <div class="usp-toast-main">
        <span class="usp-toast-logo">
          <LogoIcon size={16} />
        </span>
        <span class="usp-toast-text">
          {i18n.t('toast.scriptsForSite', {
            count,
            formattedCount,
            domain: services.domain,
          })}
        </span>
      </div>
      <div class="usp-toast-actions">
        <button type="button" class="usp-btn usp-btn--primary usp-btn--sm" onClick={onView}>
          {i18n.t('toast.view')}
        </button>
        <button type="button" class="usp-btn usp-btn--ghost usp-btn--sm" onClick={onDismiss}>
          {i18n.t('toast.dismiss')}
        </button>
      </div>
    </div>
  )
}
