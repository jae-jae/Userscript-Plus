import type { CatalogState } from '@usp/core'
import { describe, expect, it, vi } from 'vitest'
import { subscribeCatalogBadge } from '../src/badge'

function createFakeCatalogState(initial: CatalogState) {
  let current = initial
  const listeners = new Set<(value: CatalogState) => void>()
  return {
    subscribe(listener: (value: CatalogState) => void) {
      listeners.add(listener)
      listener(current)
      return () => {
        listeners.delete(listener)
      }
    },
    set(next: CatalogState) {
      current = next
      for (const listener of listeners) {
        listener(current)
      }
    },
  }
}

const baseState: CatalogState = {
  status: 'ready',
  items: [],
  total: 100,
  totalExact: false,
  hasMore: true,
  loadingMore: false,
  error: null,
  sources: [],
}

describe('subscribeCatalogBadge', () => {
  it('sends initial badge and updates only when total or totalExact changes', async () => {
    const state = createFakeCatalogState(baseState)
    const sent: Array<{ total: number; totalExact: boolean }> = []

    const sub = subscribeCatalogBadge(state, async (payload) => {
      sent.push(payload)
    })

    await sub.initialPromise
    expect(sent).toEqual([{ total: 100, totalExact: false }])

    // Unrelated updates (loadingMore / hasMore / items) should not re-send badge.
    state.set({ ...baseState, loadingMore: true })
    state.set({ ...baseState, loadingMore: false, hasMore: false })
    expect(sent).toHaveLength(1)

    // Changing totalExact with same total should send.
    state.set({ ...baseState, totalExact: true })
    expect(sent).toEqual([
      { total: 100, totalExact: false },
      { total: 100, totalExact: true },
    ])

    // Changing total should send.
    state.set({ ...baseState, total: 1309, totalExact: true })
    expect(sent).toEqual([
      { total: 100, totalExact: false },
      { total: 100, totalExact: true },
      { total: 1309, totalExact: true },
    ])

    // Unsubscribing stops updates.
    sub.unsubscribe()
    state.set({ ...baseState, total: 0, totalExact: true })
    expect(sent).toHaveLength(3)
  })

  it('skips sending when invalidated', () => {
    const state = createFakeCatalogState(baseState)
    let invalid = false
    const onBadge = vi.fn()

    const sub = subscribeCatalogBadge(state, onBadge, () => invalid)
    expect(onBadge).toHaveBeenCalledTimes(1)

    invalid = true
    state.set({ ...baseState, total: 250, totalExact: true })
    expect(onBadge).toHaveBeenCalledTimes(1)
    sub.unsubscribe()
  })
})
