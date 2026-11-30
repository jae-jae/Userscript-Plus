import type { Catalog, CatalogState } from '@usp/core'

export interface BadgePayload {
  total: number
  totalExact: boolean
}

/**
 * Subscribe to catalog state and invoke `onBadge` immediately for the current state, then only
 * when `total` or `totalExact` changes.
 */
export function subscribeCatalogBadge(
  stateSignal: Pick<Catalog['state'], 'subscribe'>,
  onBadge: (payload: BadgePayload) => Promise<void> | void,
  isInvalid: () => boolean = () => false,
): { initialPromise: Promise<void>; unsubscribe: () => void } {
  let lastTotal: number | undefined
  let lastExact: boolean | undefined
  let initialPromise: Promise<void> | undefined

  const sync = (state: CatalogState): Promise<void> | undefined => {
    const total = state.total ?? 0
    const totalExact = state.totalExact !== false
    if (total === lastTotal && totalExact === lastExact) {
      return undefined
    }
    lastTotal = total
    lastExact = totalExact
    return Promise.resolve(onBadge({ total, totalExact }))
  }

  const unsubscribe = stateSignal.subscribe((state) => {
    if (isInvalid()) return
    const pending = sync(state)
    if (pending) {
      initialPromise ??= pending
    }
  })

  return {
    initialPromise: initialPromise ?? Promise.resolve(),
    unsubscribe,
  }
}
