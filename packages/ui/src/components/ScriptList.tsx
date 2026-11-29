import type { Signal } from '@preact/signals'
import { useSignal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { isSourceEnabled } from '../utils/format'
import { AlertIcon, RefreshIcon } from './Icons'
import { ScriptCard } from './ScriptCard'

const PAGE_SLICE = 40

interface ScriptListProps {
  services: AppServices
  debouncedSearch: Signal<string>
  scrollRootRef: RefObject<HTMLDivElement | null>
  onClearAll: () => void
}

export function ScriptList({
  services,
  debouncedSearch,
  scrollRootRef,
  onClearAll,
}: ScriptListProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const visibleLimit = useSignal(PAGE_SLICE)
  const sentinelRef = useRef<HTMLDivElement>(null)

  // Reset rendered window when query criteria change
  const queryKey = `${services.domain}|${debouncedSearch.value}|${settings.sort.key}:${settings.sort.dir}|${settings.filters.locales.join(',')}|${settings.filters.minTotalInstalls}|${settings.filters.updatedWithinDays}`
  const prevQueryKeyRef = useRef(queryKey)
  if (prevQueryKeyRef.current !== queryKey) {
    prevQueryKeyRef.current = queryKey
    visibleLimit.value = PAGE_SLICE
  }

  const results = services.query(catalogState.items, {
    search: debouncedSearch.value,
    sort: settings.sort,
    filters: settings.filters,
  })

  const hasActiveQuery =
    debouncedSearch.value.trim().length > 0 ||
    settings.filters.locales.length > 0 ||
    settings.filters.minTotalInstalls > 0 ||
    settings.filters.updatedWithinDays !== null

  const sourceMap = new Map(services.sources.map((s) => [s.id, s]))
  const enabledCount = services.sources.filter((s) => isSourceEnabled(settings, s)).length
  const showSourceChip = enabledCount > 1

  const partialFailures =
    catalogState.error === null ? catalogState.sources.filter((s) => s.error !== null) : []

  const visibleItems = results.slice(0, visibleLimit.value)
  const hasMoreToShowLocally = visibleLimit.value < results.length
  const canLoadMore = hasMoreToShowLocally || catalogState.hasMore
  const canLoadMoreFromSentinel = hasMoreToShowLocally || (!hasActiveQuery && catalogState.hasMore)
  const hasIntersectionObserver = typeof IntersectionObserver === 'function'
  const hasResults = results.length > 0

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

  const handleLoadMoreFallback = () => {
    if (hasMoreToShowLocally) {
      visibleLimit.value = Math.min(results.length, visibleLimit.value + PAGE_SLICE)
    } else if (!hasActiveQuery && catalogState.hasMore && !catalogState.loadingMore) {
      void services.catalog.loadMore()
    }
  }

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

      {hasActiveQuery && catalogState.hasMore && catalogState.items.length > 0 && (
        <div class="usp-banner usp-banner--info">
          <span class="usp-banner-text">
            {i18n.t('panel.partialMatches', {
              loaded: i18n.formatNumber(catalogState.items.length),
              total: i18n.formatNumber(catalogState.total ?? catalogState.items.length),
            })}
          </span>
          <button
            type="button"
            class="usp-btn usp-btn--secondary usp-btn--sm"
            disabled={catalogState.loadingMore}
            onClick={() => void services.catalog.loadAll()}
          >
            {catalogState.loadingMore ? i18n.t('panel.loadingAll') : i18n.t('panel.loadAll')}
          </button>
        </div>
      )}

      {isFirstLoading && (
        <section class="usp-list" aria-busy="true" aria-label={i18n.t('panel.loading')}>
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} class="usp-skeleton">
              <div class="usp-skel-line" style={{ width: '55%' }} />
              <div class="usp-skel-line" style={{ width: '90%' }} />
              <div class="usp-skel-line" style={{ width: '40%' }} />
            </div>
          ))}
        </section>
      )}

      {!isFirstLoading && isAllError && (
        <div class="usp-state" role="alert">
          <AlertIcon size={28} />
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

      {!isFirstLoading && !isAllError && catalogState.items.length > 0 && results.length === 0 && (
        <div class="usp-state">
          <div class="usp-state-title">{i18n.t('panel.empty.noMatches')}</div>
          <button type="button" class="usp-btn usp-btn--secondary" onClick={onClearAll}>
            {i18n.t('panel.filters.clear')}
          </button>
        </div>
      )}

      {results.length > 0 && (
        <>
          <ul class="usp-list">
            {visibleItems.map((script) => (
              <ScriptCard
                key={`${script.sourceId}:${script.id}`}
                script={script}
                services={services}
                sourceName={sourceMap.get(script.sourceId)?.name ?? script.sourceId}
                showSourceChip={showSourceChip}
              />
            ))}
          </ul>

          <div ref={sentinelRef} class="usp-sentinel">
            {catalogState.loadingMore && <span>{i18n.t('panel.loadingMore')}</span>}
            {!catalogState.loadingMore && canLoadMoreFromSentinel && !hasIntersectionObserver && (
              <button
                type="button"
                class="usp-btn usp-btn--secondary usp-btn--sm"
                onClick={handleLoadMoreFallback}
              >
                {i18n.t('panel.loadMore')}
              </button>
            )}
            {!catalogState.loadingMore && !canLoadMore && <span>{i18n.t('panel.endOfList')}</span>}
          </div>
        </>
      )}
    </>
  )
}
