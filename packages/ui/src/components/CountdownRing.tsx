import { useSignal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import {
  canAnimateElement,
  clampBadgeOffsetY,
  formatCatalogTotal,
  getCornerPositionStyle,
  prefersReducedMotion,
} from '../utils/format'
import { AnimatedCount } from './AnimatedCount'
import { LogoIcon } from './Icons'

interface CountdownRingProps {
  services: AppServices
  ringRef: RefObject<HTMLButtonElement | null>
  onOpen: () => void
  onDismiss: () => void
}

const HOVER_OPEN_DELAY_MS = 300
/** The ring first shows the logo, then morphs into the script count. */
const LOGO_DWELL_MS = 700
const RING_SIZE = 40
const RING_STROKE = 2.5
const RING_RADIUS = (RING_SIZE - RING_STROKE * 2) / 2 // 17.5px
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS
const WIDE_CHAR_RE = /[^\u0020-\u007e]/

function getPillLayout(text: string): { isPill: boolean; sizeAttr: 'sm' | 'xs' | undefined } {
  const len = text.length
  if (len > 5 || (len === 5 && WIDE_CHAR_RE.test(text))) {
    return { isPill: true, sizeAttr: 'sm' }
  }
  if (len === 5) {
    return { isPill: false, sizeAttr: 'xs' }
  }
  if (len === 4) {
    return { isPill: false, sizeAttr: 'sm' }
  }
  return { isPill: false, sizeAttr: undefined }
}

export function CountdownRing({ services, ringRef, onOpen, onDismiss }: CountdownRingProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const count = catalogState.total ?? catalogState.items.length
  const compactCount = formatCatalogTotal(count, catalogState.totalExact, i18n, { compact: true })
  const formattedCount = formatCatalogTotal(count, catalogState.totalExact, i18n)
  const tooltip = i18n.t('toast.scriptsForSite', {
    count,
    formattedCount,
    domain: services.domain,
  })

  const isPersistent = settings.notify.mode === 'badge'
  const durationMs = Math.max(1, settings.notify.toastSeconds) * 1000
  const { isPill, sizeAttr } = getPillLayout(compactCount)

  const dragOffsetY = useSignal<number | null>(null)
  const phase = useSignal<'logo' | 'count'>(prefersReducedMotion() ? 'count' : 'logo')

  useEffect(() => {
    if (phase.peek() === 'count') return
    const timer = setTimeout(() => {
      phase.value = 'count'
    }, LOGO_DWELL_MS)
    return () => clearTimeout(timer)
  }, [])
  const pillWidthSig = useSignal<number>(Math.max(RING_SIZE, compactCount.length * 8 + 20))

  const progressRef = useRef<SVGGeometryElement | null>(null)
  const ringAnimRef = useRef<Animation | null>(null)
  const countdownTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const exitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const hoverOpenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const justDraggedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const cleanupDragRef = useRef<(() => void) | null>(null)

  const remainingRef = useRef(durationMs)
  const startedAtRef = useRef(0)
  const hoveredRef = useRef(false)
  const focusedRef = useRef(false)
  const draggingRef = useRef(false)
  const exitingRef = useRef(false)
  const justDraggedRef = useRef(false)

  const onOpenRef = useRef(onOpen)
  onOpenRef.current = onOpen
  const onDismissRef = useRef(onDismiss)
  onDismissRef.current = onDismiss

  const pillWidth = isPill ? Math.max(RING_SIZE, pillWidthSig.value) : RING_SIZE
  const rectWidth = Math.max(1, pillWidth - RING_STROKE * 2)
  const rectHeight = RING_SIZE - RING_STROKE * 2
  const rectRx = rectHeight / 2
  const rectPerimeter = 2 * (rectWidth - rectHeight) + Math.PI * rectHeight
  const strokeTotal = isPill ? rectPerimeter : RING_CIRCUMFERENCE

  const clearCountdownTimer = () => {
    if (countdownTimerRef.current !== null) {
      clearTimeout(countdownTimerRef.current)
      countdownTimerRef.current = null
    }
  }

  const clearHoverOpenTimer = () => {
    if (hoverOpenTimerRef.current !== null) {
      clearTimeout(hoverOpenTimerRef.current)
      hoverOpenTimerRef.current = null
    }
  }

  const triggerDismiss = () => {
    if (exitingRef.current || isPersistent) return
    exitingRef.current = true
    clearCountdownTimer()
    clearHoverOpenTimer()

    const el = ringRef.current
    if (canAnimateElement(el)) {
      const anim = el.animate(
        [
          { opacity: 1, transform: 'scale(1)' },
          { opacity: 0, transform: 'scale(0.8)' },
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
        if (exitTimerRef.current !== null) {
          clearTimeout(exitTimerRef.current)
          exitTimerRef.current = null
        }
        onDismissRef.current()
      }
      anim.onfinish = finish
      exitTimerRef.current = setTimeout(finish, 260)
    } else {
      onDismissRef.current()
    }
  }

  const pauseCountdown = () => {
    if (isPersistent) return
    if (countdownTimerRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current
      remainingRef.current = Math.max(0, remainingRef.current - elapsed)
      clearCountdownTimer()
    }
    ringAnimRef.current?.pause()
  }

  const startCountdown = () => {
    if (
      isPersistent ||
      exitingRef.current ||
      hoveredRef.current ||
      focusedRef.current ||
      draggingRef.current
    ) {
      return
    }
    clearCountdownTimer()
    if (remainingRef.current <= 0) {
      triggerDismiss()
      return
    }
    startedAtRef.current = Date.now()
    countdownTimerRef.current = setTimeout(() => {
      countdownTimerRef.current = null
      triggerDismiss()
    }, remainingRef.current)
    ringAnimRef.current?.play()
  }

  // Measure pill width if compact text exceeds circular chip bounds
  useLayoutEffect(() => {
    if (!isPill) return
    const el = ringRef.current
    if (!el) return
    const syncWidth = () => {
      if (el.clientWidth > 0 && el.clientWidth !== pillWidthSig.value) {
        pillWidthSig.value = el.clientWidth
      }
    }
    syncWidth()
    if (typeof ResizeObserver !== 'function') return
    const ro = new ResizeObserver(syncWidth)
    ro.observe(el)
    return () => ro.disconnect()
  }, [isPill, compactCount])

  const strokeTotalRef = useRef(strokeTotal)
  strokeTotalRef.current = strokeTotal
  const animStrokeTotalRef = useRef<number | null>(null)

  useLayoutEffect(() => {
    exitingRef.current = false
    remainingRef.current = durationMs
    clearCountdownTimer()
    if (exitTimerRef.current !== null) {
      clearTimeout(exitTimerRef.current)
      exitTimerRef.current = null
    }

    ringAnimRef.current?.cancel()
    ringAnimRef.current = null
    animStrokeTotalRef.current = null

    if (isPersistent) {
      return
    }

    const progressEl = progressRef.current
    const initialStrokeTotal = strokeTotalRef.current
    if (canAnimateElement(progressEl)) {
      ringAnimRef.current = progressEl.animate(
        [{ strokeDashoffset: 0 }, { strokeDashoffset: initialStrokeTotal }],
        {
          duration: durationMs,
          easing: 'linear',
          fill: 'forwards',
        },
      )
      ringAnimRef.current.finished?.catch(() => {})
      animStrokeTotalRef.current = initialStrokeTotal
      if (hoveredRef.current || focusedRef.current || draggingRef.current) {
        ringAnimRef.current.pause()
      }
    }

    startCountdown()

    return () => {
      clearCountdownTimer()
      if (exitTimerRef.current !== null) {
        clearTimeout(exitTimerRef.current)
        exitTimerRef.current = null
      }
      ringAnimRef.current?.cancel()
      ringAnimRef.current = null
      animStrokeTotalRef.current = null
    }
  }, [durationMs, isPersistent])

  // Re-bind SVG progress keyframes if pill geometry changes without restarting or pausing the countdown.
  useLayoutEffect(() => {
    if (isPersistent || exitingRef.current) return
    if (animStrokeTotalRef.current === strokeTotal) return
    const progressEl = progressRef.current
    if (!canAnimateElement(progressEl)) return

    const prevAnim = ringAnimRef.current
    let elapsedMs: number
    if (prevAnim && typeof prevAnim.currentTime === 'number') {
      elapsedMs = prevAnim.currentTime
    } else if (countdownTimerRef.current !== null) {
      elapsedMs = durationMs - Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current))
    } else {
      elapsedMs = durationMs - remainingRef.current
    }
    elapsedMs = Math.max(0, Math.min(durationMs, elapsedMs))

    prevAnim?.cancel()
    const nextAnim = progressEl.animate([{ strokeDashoffset: 0 }, { strokeDashoffset: strokeTotal }], {
      duration: durationMs,
      easing: 'linear',
      fill: 'forwards',
    })
    nextAnim.finished?.catch(() => {})
    if ('currentTime' in nextAnim) {
      try {
        nextAnim.currentTime = elapsedMs
      } catch {
        // Ignore readonly currentTime in limited environments
      }
    }
    if (hoveredRef.current || focusedRef.current || draggingRef.current) {
      nextAnim.pause()
    }
    ringAnimRef.current = nextAnim
    animStrokeTotalRef.current = strokeTotal
  }, [strokeTotal, isPersistent, durationMs])

  useEffect(() => {
    return () => {
      clearHoverOpenTimer()
      cleanupDragRef.current?.()
      if (justDraggedTimerRef.current !== null) {
        clearTimeout(justDraggedTimerRef.current)
        justDraggedTimerRef.current = null
      }
    }
  }, [])

  const handleMouseEnter = () => {
    hoveredRef.current = true
    pauseCountdown()
    clearHoverOpenTimer()
    if (exitingRef.current || draggingRef.current) return
    hoverOpenTimerRef.current = setTimeout(() => {
      hoverOpenTimerRef.current = null
      if (!exitingRef.current && !draggingRef.current && hoveredRef.current) {
        onOpenRef.current()
      }
    }, HOVER_OPEN_DELAY_MS)
  }

  const handleMouseLeave = () => {
    hoveredRef.current = false
    clearHoverOpenTimer()
    startCountdown()
  }

  const handleFocus = () => {
    focusedRef.current = true
    pauseCountdown()
  }

  const handleBlur = () => {
    focusedRef.current = false
    startCountdown()
  }

  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    if (exitingRef.current) return
    const target = event.currentTarget as HTMLButtonElement | null
    const pointerId = event.pointerId
    const startY = event.clientY
    const startOffset = clampBadgeOffsetY(settings.badge.offsetY)
    const isTop = settings.badge.corner === 'tl' || settings.badge.corner === 'tr'
    let moved = false
    let captured = false

    const handleMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientY - startY
      if (!moved && Math.abs(delta) > 4) {
        moved = true
        draggingRef.current = true
        clearHoverOpenTimer()
        pauseCountdown()
        if (target && typeof target.setPointerCapture === 'function') {
          try {
            target.setPointerCapture(pointerId)
            captured = true
          } catch {
            // Synthetic or inactive pointer IDs may not support capture
          }
        }
      }
      if (!moved) return
      const next = isTop ? startOffset + delta : startOffset - delta
      dragOffsetY.value = clampBadgeOffsetY(next)
    }

    const finishDrag = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
      cleanupDragRef.current = null
      draggingRef.current = false

      if (captured && target && typeof target.releasePointerCapture === 'function') {
        try {
          target.releasePointerCapture(pointerId)
        } catch {
          // Ignore if capture was already released
        }
      }

      if (moved && dragOffsetY.value !== null) {
        justDraggedRef.current = true
        if (justDraggedTimerRef.current !== null) {
          clearTimeout(justDraggedTimerRef.current)
        }
        justDraggedTimerRef.current = setTimeout(() => {
          justDraggedTimerRef.current = null
          justDraggedRef.current = false
        }, 0)

        const nextOffsetY = dragOffsetY.value
        dragOffsetY.value = null
        void services.settings.update({
          badge: {
            ...settings.badge,
            offsetY: nextOffsetY,
          },
        })
      } else {
        dragOffsetY.value = null
      }

      startCountdown()
    }

    cleanupDragRef.current?.()
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', finishDrag)
    window.addEventListener('pointercancel', finishDrag)
    cleanupDragRef.current = () => {
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', finishDrag)
      window.removeEventListener('pointercancel', finishDrag)
    }
  }

  const handleClick = () => {
    if (justDraggedRef.current) {
      justDraggedRef.current = false
      if (justDraggedTimerRef.current !== null) {
        clearTimeout(justDraggedTimerRef.current)
        justDraggedTimerRef.current = null
      }
      return
    }
    clearHoverOpenTimer()
    clearCountdownTimer()
    onOpenRef.current()
  }

  const effectiveOffsetY = dragOffsetY.value ?? settings.badge.offsetY
  const posStyle = getCornerPositionStyle(settings.badge.corner, effectiveOffsetY)

  return (
    <button
      ref={ringRef}
      type="button"
      class="usp-ring"
      style={posStyle}
      title={tooltip}
      aria-label={tooltip}
      data-corner={settings.badge.corner}
      data-mode={settings.notify.mode}
      data-pill={isPill ? 'true' : 'false'}
      data-phase={phase.value}
      data-dragging={dragOffsetY.value !== null ? 'true' : 'false'}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
      onFocus={handleFocus}
      onBlur={handleBlur}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <svg
        class="usp-ring-svg"
        viewBox={`0 0 ${pillWidth} ${RING_SIZE}`}
        width={pillWidth}
        height={RING_SIZE}
        aria-hidden="true"
        focusable="false"
      >
        {isPill ? (
          <>
            <rect
              class="usp-ring-track"
              x={RING_STROKE}
              y={RING_STROKE}
              width={rectWidth}
              height={rectHeight}
              rx={rectRx}
              ry={rectRx}
              fill="none"
              stroke-width={RING_STROKE}
            />
            <rect
              ref={(el) => {
                progressRef.current = el
              }}
              class="usp-ring-progress"
              x={RING_STROKE}
              y={RING_STROKE}
              width={rectWidth}
              height={rectHeight}
              rx={rectRx}
              ry={rectRx}
              fill="none"
              stroke-width={RING_STROKE}
              stroke-linecap="round"
              stroke-dasharray={`${rectPerimeter} ${rectPerimeter + 4}`}
              stroke-dashoffset={0}
            />
          </>
        ) : (
          <>
            <circle
              class="usp-ring-track"
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke-width={RING_STROKE}
            />
            <circle
              ref={(el) => {
                progressRef.current = el
              }}
              class="usp-ring-progress"
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              fill="none"
              stroke-width={RING_STROKE}
              stroke-linecap="round"
              stroke-dasharray={`${RING_CIRCUMFERENCE} ${RING_CIRCUMFERENCE + 4}`}
              stroke-dashoffset={0}
            />
          </>
        )}
      </svg>
      <span class="usp-ring-center" data-phase={phase.value}>
        <span class="usp-ring-logo" aria-hidden="true">
          <LogoIcon size={18} />
        </span>
        <span class="usp-ring-count usp-mono" data-size={sizeAttr}>
          <AnimatedCount value={compactCount} />
        </span>
      </span>
    </button>
  )
}
