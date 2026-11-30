import { useSignal } from '@preact/signals'
import type { JSX } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { prefersReducedMotion } from '../utils/format'

const COUNT_TRANSITION_MS = 220

interface AnimatedCountProps {
  value: string
}

/**
 * Slides and fades between changing count labels over 220 ms (skipped on first render and reduced motion).
 */
export function AnimatedCount({ value }: AnimatedCountProps): JSX.Element {
  const prevRenderedRef = useRef(value)
  const outgoingRef = useRef<string | null>(null)
  const epochRef = useRef(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const settleTick = useSignal(0)
  // Subscribe so the 220 ms cleanup timer triggers a re-render without mutating signals during render.
  void settleTick.value

  if (prevRenderedRef.current !== value) {
    const oldValue = prevRenderedRef.current
    prevRenderedRef.current = value

    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }

    if (prefersReducedMotion()) {
      outgoingRef.current = null
    } else {
      epochRef.current += 1
      outgoingRef.current = oldValue
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        outgoingRef.current = null
        settleTick.value += 1
      }, COUNT_TRANSITION_MS)
    }
  }

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        clearTimeout(timerRef.current)
        timerRef.current = null
      }
    }
  }, [])

  const outgoing = outgoingRef.current
  const epoch = epochRef.current
  const animating = outgoing !== null

  return (
    <span class="usp-count-swap">
      {outgoing !== null && (
        <span key={`out-${epoch}`} class="usp-count-item usp-count-out" aria-hidden="true">
          {outgoing}
        </span>
      )}
      <span key={`cur-${epoch}`} class={animating ? 'usp-count-item usp-count-in' : 'usp-count-item'}>
        {value}
      </span>
    </span>
  )
}
