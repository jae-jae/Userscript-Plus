import { useSignal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { clampBadgeOffsetY, getCornerPositionStyle } from '../utils/format'
import { LogoIcon } from './Icons'

interface BadgeProps {
  services: AppServices
  badgeRef: RefObject<HTMLButtonElement | null>
  onOpen: () => void
}

export function Badge({ services, badgeRef, onOpen }: BadgeProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const count = catalogState.total ?? catalogState.items.length
  const compactCount = i18n.formatNumber(count, { compact: true })
  const formattedCount = i18n.formatNumber(count)
  const tooltip = i18n.t('badge.tooltip', {
    count,
    formattedCount,
    domain: services.domain,
  })

  const dragOffsetY = useSignal<number | null>(null)
  const justDraggedRef = useRef(false)
  const cleanupDragRef = useRef<(() => void) | null>(null)

  useEffect(() => {
    return () => {
      cleanupDragRef.current?.()
    }
  }, [])

  const handlePointerDown = (event: PointerEvent) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return
    const startY = event.clientY
    const startOffset = clampBadgeOffsetY(settings.badge.offsetY)
    const isTop = settings.badge.corner === 'tl' || settings.badge.corner === 'tr'
    let moved = false

    const handleMove = (moveEvent: PointerEvent) => {
      const delta = moveEvent.clientY - startY
      if (!moved && Math.abs(delta) > 4) {
        moved = true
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

      if (moved && dragOffsetY.value !== null) {
        justDraggedRef.current = true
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
      return
    }
    onOpen()
  }

  const effectiveOffsetY = dragOffsetY.value ?? settings.badge.offsetY
  const posStyle = getCornerPositionStyle(settings.badge.corner, effectiveOffsetY)

  return (
    <button
      ref={badgeRef}
      type="button"
      class="usp-badge"
      style={posStyle}
      title={tooltip}
      aria-label={tooltip}
      data-dragging={dragOffsetY.value !== null ? 'true' : 'false'}
      onPointerDown={handlePointerDown}
      onClick={handleClick}
    >
      <span class="usp-badge-logo">
        <LogoIcon size={14} />
      </span>
      <span class="usp-badge-count">{compactCount}</span>
    </button>
  )
}
