import type { Signal } from '@preact/signals'
import { useSignal } from '@preact/signals'
import type { AppServices, UserScript } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks'
import { canAnimateElement, isSourceEnabled, prefersReducedMotion } from '../utils/format'
import { AlertIcon, RefreshIcon } from './Icons'
import { ScriptCard } from './ScriptCard'

export const PAGE_SLICE = 40
const MAX_STAGGER_ROWS = 12
const LEAVE_DURATION_MS = 220

function scriptKey(script: UserScript): string {
  return `${script.sourceId}:${script.id}`
}

interface ScriptListProps {
  services: AppServices
  results: UserScript[]
  visibleLimit: Signal<number>
  debouncedSearch: string
  hasActiveQuery: boolean
  isNarrow: boolean
  staggerEpoch: number
  scrollRootRef: RefObject<HTMLDivElement | null>
  onClearAll: () => void
}

export function ScriptList({
  services,
  results,
  visibleLimit,
  debouncedSearch,
  hasActiveQuery,
  isNarrow,
  staggerEpoch,
  scrollRootRef,
  onClearAll,
}: ScriptListProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const openScriptKey = useSignal<string | null>(null)
  const sentinelRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const rowRefs = useRef<Map<string, HTMLLIElement>>(new Map())

  // Stagger only on first non-empty render after opening (or explicit refresh)
  const lastStaggerEpochRef = useRef(staggerEpoch)
  const hasPlayedStaggerRef = useRef(false)
  if (lastStaggerEpochRef.current !== staggerEpoch) {
    lastStaggerEpochRef.current = staggerEpoch
    hasPlayedStaggerRef.current = false
  }
  if (catalogState.status === 'loading' && catalogState.items.length === 0) {
    hasPlayedStaggerRef.current = false
  }

  // Search/filter leave animation state + FLIP position cache
  const committedItemsSig = useSignal<UserScript[] | null>(null)
  const leavingKeysSig = useSignal<Set<string>>(new Set())
  const leaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const queryFilterKey = `${services.domain}|${debouncedSearch}|${settings.filters.locales.join(',')}|${settings.filters.minTotalInstalls}|${settings.filters.updatedWithinDays}`
  const sortOrderKey = `${settings.sort.key}:${settings.sort.dir}`

  const prevQueryFilterKeyRef = useRef(queryFilterKey)
  const prevSortOrderKeyRef = useRef(sortOrderKey)
  const prevVisibleItemsRef = useRef<UserScript[]>([])
  const pendingFlipTopsRef = useRef<Map<string, number> | null>(null)
  const pendingResultsRef = useRef<UserScript[]>(results)
  pendingResultsRef.current = results

  const captureRowTops = () => {
    const tops = new Map<string, number>()
    for (const [key, el] of rowRefs.current) {
      const rect = el.getBoundingClientRect()
      if (rect.width > 0 || rect.height > 0) {
        tops.set(key, rect.top)
      }
    }
    return tops
  }

  // Detect query/filter changes vs sort changes synchronously during render (before DOM diff)
  if (prevQueryFilterKeyRef.current !== queryFilterKey) {
    prevQueryFilterKeyRef.current = queryFilterKey
    prevSortOrderKeyRef.current = sortOrderKey

    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
    }

    const prevShown = prevVisibleItemsRef.current
    const nextKeySet = new Set(results.map(scriptKey))
    const leaving = new Set<string>()
    for (const item of prevShown) {
      const key = scriptKey(item)
      if (!nextKeySet.has(key)) leaving.add(key)
    }

    const listEl = listRef.current
    const canLeaveAnimate =
      leaving.size > 0 && canAnimateElement(listEl) && listEl.getBoundingClientRect().height > 0

    if (canLeaveAnimate) {
      committedItemsSig.value = prevShown
      leavingKeysSig.value = leaving
      leaveTimerRef.current = setTimeout(() => {
        leaveTimerRef.current = null
        pendingFlipTopsRef.current = captureRowTops()
        leavingKeysSig.value = new Set()
        committedItemsSig.value = null
      }, LEAVE_DURATION_MS)
    } else {
      leavingKeysSig.value = new Set()
      committedItemsSig.value = null
      if (prevShown.length > 0 && !prefersReducedMotion()) {
        pendingFlipTopsRef.current = captureRowTops()
      }
    }
  } else if (prevSortOrderKeyRef.current !== sortOrderKey) {
    prevSortOrderKeyRef.current = sortOrderKey
    if (leaveTimerRef.current !== null) {
      clearTimeout(leaveTimerRef.current)
      leaveTimerRef.current = null
      leavingKeysSig.value = new Set()
      committedItemsSig.value = null
    }
    if (!prefersReducedMotion()) {
      pendingFlipTopsRef.current = captureRowTops()
    }
  } else if (committedItemsSig.value !== null && leaveTimerRef.current === null) {
    committedItemsSig.value = null
  }

  useEffect(() => {
    return () => {
      if (leaveTimerRef.current !== null) {
        clearTimeout(leaveTimerRef.current)
        leaveTimerRef.current = null
      }
    }
  }, [])

  const activeItems = committedItemsSig.value ?? results
  const visibleItems = activeItems.slice(0, visibleLimit.value)
  prevVisibleItemsRef.current = visibleItems

  const shouldStaggerNow = !hasPlayedStaggerRef.current && visibleItems.length > 0 && !prefersReducedMotion()

  useLayoutEffect(() => {
    if (visibleItems.length > 0) {
      hasPlayedStaggerRef.current = true
    }
  }, [visibleItems.length, staggerEpoch])

  // Run FLIP animations after DOM reorder
  useLayoutEffect(() => {
    const beforeTops = pendingFlipTopsRef.current
    pendingFlipTopsRef.current = null
    if (!beforeTops || beforeTops.size === 0 || prefersReducedMotion()) return

    for (const [key, el] of rowRefs.current) {
      const oldTop = beforeTops.get(key)
      if (oldTop === undefined) continue
      const rect = el.getBoundingClientRect()
      if (rect.width === 0 && rect.height === 0) continue
      const dy = oldTop - rect.top
      if (Math.abs(dy) < 0.5 || Math.abs(dy) > 1200) continue
      if (typeof el.animate === 'function') {
        const anim = el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], {
          duration: 320,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        })
        anim.finished?.catch(() => {})
      }
    }
  })

  const sourceMap = new Map(services.sources.map((s) => [s.id, s]))
  const enabledCount = services.sources.filter((s) => isSourceEnabled(settings, s)).length
  const showSourceChip = enabledCount > 1

  const partialFailures =
    catalogState.error === null ? catalogState.sources.filter((s) => s.error !== null) : []

  const hasMoreToShowLocally = visibleLimit.value < results.length
  const hasResults = results.length > 0
  const pendingAdvanceAfterLoadRef = useRef(false)

  useLayoutEffect(() => {
    if (!catalogState.loadingMore && pendingAdvanceAfterLoadRef.current) {
      pendingAdvanceAfterLoadRef.current = false
      if (results.length > visibleLimit.value) {
        visibleLimit.value = Math.min(results.length, visibleLimit.value + PAGE_SLICE)
      }
    }
  }, [catalogState.loadingMore, results.length])

  const latestRef = useRef({
    hasActiveQuery,
    hasMoreToShowLocally,
    hasMoreRemote: catalogState.hasMore,
    loadingMore: catalogState.loadingMore,
    resultsLength: results.length,
  })
  latestRef.current = {
    hasActiveQuery,
    hasMoreToShowLocally,
    hasMoreRemote: catalogState.hasMore,
    loadingMore: catalogState.loadingMore,
    resultsLength: results.length,
  }

  useLayoutEffect(() => {
    const sentinel = sentinelRef.current
    if (!hasResults || !sentinel || typeof IntersectionObserver !== 'function') return

    let loadedThisIntersection = false

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries.some((entry) => entry.target === sentinel && entry.isIntersecting)
        if (!isVisible) {
          loadedThisIntersection = false
          return
        }
        if (!sentinel.isConnected) return

        const state = latestRef.current
        if (state.hasMoreToShowLocally) {
          visibleLimit.value = Math.min(state.resultsLength, visibleLimit.value + PAGE_SLICE)
          return
        }
        if (state.hasActiveQuery) {
          return
        }
        if (state.hasMoreRemote && !state.loadingMore && !loadedThisIntersection) {
          loadedThisIntersection = true
          pendingAdvanceAfterLoadRef.current = true
          void services.catalog.loadMore()
        }
      },
      {
        root: scrollRootRef.current ?? null,
        rootMargin: '120px',
      },
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [hasResults])

  const isFirstLoading =
    (catalogState.status === 'idle' || catalogState.status === 'loading') && catalogState.items.length === 0
  const isAllError =
    (catalogState.status === 'error' || catalogState.error !== null) && catalogState.items.length === 0

  return (
    <>
      {partialFailures.map((failed) => {
        const sourceName = sourceMap.get(failed.sourceId)?.name ?? failed.sourceId
        return (
          <div key={failed.sourceId} class="usp-banner usp-banner--warning" role="alert">
            <span class="usp-banner-text">
              <AlertIcon size={15} />
              <span>{i18n.t('panel.sourceError', { source: sourceName })}</span>
            </span>
            <button
              type="button"
              class="usp-btn usp-btn--secondary usp-btn--sm"
              onClick={() => void services.catalog.reload()}
            >
              <RefreshIcon size={13} />
              <span>{i18n.t('panel.retry')}</span>
            </button>
          </div>
        )
      })}

      {isFirstLoading && (
        <section class="usp-list" aria-busy="true" aria-label={i18n.t('panel.loading')}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <div key={idx} class="usp-skeleton">
              <span class="usp-skel-dot" />
              <div class="usp-skel-main">
                <div class="usp-skel-line" style={{ width: `${45 + (idx % 3) * 14}%` }} />
                <div class="usp-skel-line" style={{ width: `${72 + (idx % 2) * 18}%` }} />
              </div>
              {!isNarrow && (
                <>
                  <span class="usp-skel-cell" />
                  <span class="usp-skel-cell" />
                  <span class="usp-skel-cell" />
                  <span class="usp-skel-cell" />
                </>
              )}
              <span class="usp-skel-btn" />
            </div>
          ))}
        </section>
      )}

      {!isFirstLoading && isAllError && (
        <div class="usp-state" role="alert">
          <AlertIcon size={24} />
          <div class="usp-state-title">{i18n.t('panel.error.title')}</div>
          <div class="usp-state-desc">{catalogState.error || i18n.t('panel.error.fallback')}</div>
          <button
            type="button"
            class="usp-btn usp-btn--primary"
            onClick={() => void services.catalog.reload()}
          >
            <RefreshIcon size={14} />
            <span>{i18n.t('panel.retry')}</span>
          </button>
        </div>
      )}

      {!isFirstLoading && !isAllError && catalogState.items.length === 0 && (
        <div class="usp-state">
          <div class="usp-state-title">{i18n.t('panel.empty.noScripts', { domain: services.domain })}</div>
        </div>
      )}

      {!isFirstLoading && !isAllError && catalogState.items.length > 0 && visibleItems.length === 0 && (
        <div class="usp-state">
          <div class="usp-state-title">{i18n.t('panel.empty.noMatches')}</div>
          <button type="button" class="usp-btn usp-btn--secondary" onClick={onClearAll}>
            {i18n.t('panel.filters.clear')}
          </button>
        </div>
      )}

      {visibleItems.length > 0 && (
        <>
          <ul ref={listRef} class="usp-list">
            {visibleItems.map((script, idx) => {
              const key = scriptKey(script)
              return (
                <ScriptCard
                  key={key}
                  script={script}
                  services={services}
                  sourceName={sourceMap.get(script.sourceId)?.name ?? script.sourceId}
                  showSourceChip={showSourceChip}
                  isOpen={openScriptKey.value === key}
                  isNarrow={isNarrow}
                  staggerIndex={shouldStaggerNow && idx < MAX_STAGGER_ROWS ? idx : null}
                  leaving={leavingKeysSig.value.has(key)}
                  onToggle={() => {
                    openScriptKey.value = openScriptKey.value === key ? null : key
                  }}
                  rowRef={(el) => {
                    if (el) {
                      rowRefs.current.set(key, el)
                    } else {
                      rowRefs.current.delete(key)
                    }
                  }}
                />
              )
            })}
          </ul>

          <div ref={sentinelRef} class="usp-sentinel" aria-hidden="true" />
        </>
      )}
    </>
  )
}
