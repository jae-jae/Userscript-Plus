import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { canAnimateElement, getCornerPositionStyle } from '../utils/format'
import { CloseIcon } from './Icons'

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
  const timerBarRef = useRef<HTMLSpanElement>(null)
  const barAnimRef = useRef<Animation | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const collapsingRef = useRef(false)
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

  const triggerCollapse = () => {
    if (collapsingRef.current) return
    collapsingRef.current = true
    clearTimer()

    const el = toastRef.current
    if (canAnimateElement(el)) {
      const anim = el.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.3)' },
        ],
        {
          duration: 220,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          fill: 'forwards',
        },
      )
      anim.finished?.catch(() => {})
      let done = false
      const finish = () => {
        if (done) return
        done = true
        if (collapseTimerRef.current !== null) {
          clearTimeout(collapseTimerRef.current)
          collapseTimerRef.current = null
        }
        onDismissRef.current()
      }
      anim.onfinish = finish
      collapseTimerRef.current = setTimeout(finish, 260)
    } else {
      onDismissRef.current()
    }
  }

  const pauseTimer = () => {
    if (timerRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current
      remainingRef.current = Math.max(0, remainingRef.current - elapsed)
      clearTimer()
    }
    barAnimRef.current?.pause()
  }

  const startTimer = () => {
    if (collapsingRef.current || hoveredRef.current || focusedRef.current) return
    clearTimer()
    if (remainingRef.current <= 0) {
      triggerCollapse()
      return
    }
    startedAtRef.current = Date.now()
    timerRef.current = setTimeout(() => {
      timerRef.current = null
      triggerCollapse()
    }, remainingRef.current)
    barAnimRef.current?.play()
  }

  useLayoutEffect(() => {
    collapsingRef.current = false
    remainingRef.current = durationMs

    const barEl = timerBarRef.current
    barAnimRef.current?.cancel()
    barAnimRef.current = null
    if (canAnimateElement(barEl)) {
      barAnimRef.current = barEl.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], {
        duration: durationMs,
        fill: 'forwards',
      })
      barAnimRef.current.finished?.catch(() => {})
      if (hoveredRef.current || focusedRef.current) {
        barAnimRef.current.pause()
      }
    }

    startTimer()
    return () => {
      clearTimer()
      if (collapseTimerRef.current !== null) {
        clearTimeout(collapseTimerRef.current)
        collapseTimerRef.current = null
      }
      barAnimRef.current?.cancel()
      barAnimRef.current = null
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
      data-corner={settings.badge.corner}
      style={posStyle}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocusCapture={handleFocusCapture}
      onBlurCapture={handleBlurCapture}
    >
      <span class="usp-dot usp-dot--new usp-toast-dot" aria-hidden="true" />
      <span class="usp-toast-text">
        {i18n.t('toast.scriptsForSite', {
          count,
          formattedCount,
          domain: services.domain,
        })}
      </span>
      <button type="button" class="usp-toast-open usp-btn--primary" onClick={onView}>
        {i18n.t('toast.view')}
      </button>
      <button
        type="button"
        class="usp-toast-close"
        aria-label={i18n.t('toast.dismiss')}
        title={i18n.t('toast.dismiss')}
        onClick={triggerCollapse}
      >
        <CloseIcon size={14} />
      </button>
      <span class="usp-toast-timer" aria-hidden="true">
        <span ref={timerBarRef} class="usp-toast-timer-bar" />
      </span>
    </div>
  )
}
