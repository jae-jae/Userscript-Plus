import { type Signal, useSignal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { canAnimateElement, formatCatalogTotal, isSafeHttpUrl, isSourceEnabled } from '../utils/format'
import { AnimatedCount } from './AnimatedCount'
import { ArrowUpRightIcon, CloseIcon, EyeOffIcon, LogoIcon, RefreshIcon, SettingsIcon } from './Icons'
import { PAGE_SLICE, ScriptList } from './ScriptList'
import { SettingsView } from './SettingsView'
import { FilterButton, SearchField, Toolbar } from './Toolbar'

const GITHUB_URL = 'https://github.com/jae-jae/Userscript-Plus'
const FEEDBACK_URL = 'https://github.com/jae-jae/Userscript-Plus/issues'

interface PanelProps {
  services: AppServices
  mode: 'page' | 'popup'
  view: Signal<'list' | 'settings'>
  closing?: boolean
  onClose: () => void
  onCloseComplete?: () => void
  onHideSite: () => void
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as HTMLElement).tagName !== 'string') return false
  const el = target as HTMLElement
  const tag = el.tagName.toUpperCase()
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true
  return Boolean(el.isContentEditable)
}

function getDeepActiveElement(root: Document | ShadowRoot | null | undefined): Element | null {
  let active = root?.activeElement ?? null
  while (active && 'shadowRoot' in active && active.shadowRoot?.activeElement) {
    active = active.shadowRoot.activeElement
  }
  return active
}

export function Panel({
  services,
  mode,
  view,
  closing = false,
  onClose,
  onCloseComplete,
  onHideSite,
}: PanelProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const searchInput = useSignal('')
  const debouncedSearch = useSignal('')
  const filterOpen = useSignal(false)
  const visibleLimit = useSignal(PAGE_SLICE)
  const staggerEpoch = useSignal(0)
  const spinOnce = useSignal(false)

  const initialNarrow = typeof window !== 'undefined' && window.innerWidth > 0 && window.innerWidth < 640
  const isNarrow = useSignal(initialNarrow)

  const panelRef = useRef<HTMLDivElement>(null)
  const backdropRef = useRef<HTMLDivElement>(null)
  const scrollRootRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const filterBtnRef = useRef<HTMLButtonElement>(null)

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const onCloseCompleteRef = useRef(onCloseComplete)
  onCloseCompleteRef.current = onCloseComplete

  // Track view transitions for slide animation (only after view switches)
  const prevViewRef = useRef<'list' | 'settings'>(view.value)
  const returningFromSettingsRef = useRef(false)
  if (prevViewRef.current !== view.value) {
    returningFromSettingsRef.current = prevViewRef.current === 'settings' && view.value === 'list'
    prevViewRef.current = view.value
  }

  // Focus panel on open in page mode
  useLayoutEffect(() => {
    if (mode === 'page' && !closing) {
      panelRef.current?.focus({ preventScroll: true })
    }
  }, [mode, closing])

  // Track narrow layout (< 640px) via ResizeObserver (popup/container) + window resize (viewport)
  useLayoutEffect(() => {
    const updateNarrow = () => {
      const panelEl = panelRef.current
      if (panelEl && panelEl.clientWidth > 0) {
        isNarrow.value = panelEl.clientWidth < 640
      } else if (typeof window !== 'undefined' && window.innerWidth > 0) {
        isNarrow.value = window.innerWidth < 640
      }
    }

    updateNarrow()

    let ro: ResizeObserver | null = null
    if (typeof ResizeObserver === 'function' && panelRef.current) {
      ro = new ResizeObserver(updateNarrow)
      ro.observe(panelRef.current)
    }
    window.addEventListener('resize', updateNarrow)

    return () => {
      ro?.disconnect()
      window.removeEventListener('resize', updateNarrow)
    }
  }, [])

  // Play closing animation in real browsers before unmounting
  useLayoutEffect(() => {
    if (!closing || mode !== 'page') return
    const panelEl = panelRef.current
    if (!canAnimateElement(panelEl)) {
      onCloseCompleteRef.current?.()
      return
    }

    const narrow = isNarrow.value
    const panelAnim = panelEl.animate(
      narrow
        ? [{ transform: 'translateY(0)' }, { transform: 'translateY(102%)' }]
        : [
            { opacity: 1, transform: 'scale(1) translateY(0)' },
            { opacity: 0, transform: 'scale(0.92) translateY(8px)' },
          ],
      {
        duration: narrow ? 260 : 220,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      },
    )
    panelAnim.finished?.catch(() => {})

    let backdropAnim: Animation | null = null
    if (narrow && canAnimateElement(backdropRef.current)) {
      backdropAnim = backdropRef.current.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 240,
        easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
        fill: 'forwards',
      })
      backdropAnim.finished?.catch(() => {})
    }

    let finished = false
    const finish = () => {
      if (finished) return
      finished = true
      clearTimeout(fallbackTimer)
      onCloseCompleteRef.current?.()
    }
    const fallbackTimer = setTimeout(finish, narrow ? 280 : 240)
    panelAnim.onfinish = finish

    return () => {
      clearTimeout(fallbackTimer)
      panelAnim.cancel()
      backdropAnim?.cancel()
    }
  }, [closing, mode])

  useLayoutEffect(() => {
    if (closing) return

    const didEventOriginateInUi = (event: Event): boolean => {
      const panel = panelRef.current
      if (!panel) return false
      const rootNode = panel.getRootNode()
      const shadowHost =
        typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot ? rootNode.host : null
      const path = typeof event.composedPath === 'function' ? event.composedPath() : []
      if (shadowHost) {
        return path.includes(shadowHost) || event.target === shadowHost
      }
      const mountRoot = panel.closest('[data-usp-mount]') ?? panel
      return path.includes(mountRoot) || (event.target instanceof Node && mountRoot.contains(event.target))
    }

    const handleWindowKeyDown = (event: KeyboardEvent) => {
      if (didEventOriginateInUi(event)) return

      if (event.key === 'Escape') {
        if (filterOpen.value) {
          event.preventDefault()
          event.stopPropagation()
          filterOpen.value = false
          return
        }
        if (mode === 'page') {
          event.preventDefault()
          event.stopPropagation()
          onCloseRef.current()
        }
        return
      }

      if (event.key === '/' && view.value === 'list' && !event.ctrlKey && !event.metaKey && !event.altKey) {
        const activeTarget = event.composedPath()[0] ?? event.target
        const rootNode = panelRef.current?.getRootNode()
        const appActive =
          rootNode && 'activeElement' in rootNode
            ? getDeepActiveElement(rootNode as Document | ShadowRoot)
            : null
        const docActive = getDeepActiveElement(panelRef.current?.ownerDocument ?? document)
        if (isEditableTarget(activeTarget) || isEditableTarget(appActive) || isEditableTarget(docActive)) {
          return
        }
        event.preventDefault()
        event.stopImmediatePropagation()
        searchInputRef.current?.focus()
      }
    }

    window.addEventListener('keydown', handleWindowKeyDown, true)
    return () => window.removeEventListener('keydown', handleWindowKeyDown, true)
  }, [mode, closing])

  const handlePanelKeyDown = (event: KeyboardEvent) => {
    if (closing) return
    if (event.key === 'Escape') {
      if (filterOpen.value) {
        event.preventDefault()
        event.stopPropagation()
        filterOpen.value = false
        return
      }
      if (mode === 'page') {
        event.preventDefault()
        event.stopPropagation()
        onCloseRef.current()
      }
      return
    }

    if (event.key === '/' && view.value === 'list' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const rootNode = panelRef.current?.getRootNode()
      const appActive =
        rootNode && 'activeElement' in rootNode
          ? getDeepActiveElement(rootNode as Document | ShadowRoot)
          : null
      if (isEditableTarget(event.target) || isEditableTarget(appActive)) {
        return
      }
      event.preventDefault()
      searchInputRef.current?.focus()
    }
  }

  const handleClearAll = () => {
    searchInput.value = ''
    debouncedSearch.value = ''
    void services.settings.update({
      filters: {
        locales: [],
        minTotalInstalls: 0,
        updatedWithinDays: null,
      },
    })
  }

  const queryKey = `${services.domain}|${debouncedSearch.value}|${settings.sort.key}:${settings.sort.dir}|${settings.filters.locales.join(',')}|${settings.filters.minTotalInstalls}|${settings.filters.updatedWithinDays}`
  const prevQueryKeyRef = useRef(queryKey)
  if (prevQueryKeyRef.current !== queryKey) {
    prevQueryKeyRef.current = queryKey
    visibleLimit.value = PAGE_SLICE
  }

  const results =
    view.value === 'list'
      ? services.query(catalogState.items, {
          search: debouncedSearch.value,
          sort: settings.sort,
          filters: settings.filters,
        })
      : []

  const hasActiveQuery =
    debouncedSearch.value.trim().length > 0 ||
    settings.filters.locales.length > 0 ||
    settings.filters.minTotalInstalls > 0 ||
    settings.filters.updatedWithinDays !== null

  const activeFilterCount =
    settings.filters.locales.length +
    (settings.filters.minTotalInstalls > 0 ? 1 : 0) +
    (settings.filters.updatedWithinDays !== null ? 1 : 0)

  const enabledSources = services.sources.filter((s) => isSourceEnabled(settings, s))
  const totalCount = catalogState.total
  const isSiteHidden = settings.disabledHosts.includes(services.domain)
  const isLoading = catalogState.status === 'loading' || catalogState.loadingMore

  const shownCount = Math.min(visibleLimit.value, results.length)
  const hasMoreToShowLocally = visibleLimit.value < results.length
  const canLoadMore = hasMoreToShowLocally || catalogState.hasMore
  const canLoadMoreFromSentinel = hasMoreToShowLocally || (!hasActiveQuery && catalogState.hasMore)
  const hasIntersectionObserver = typeof IntersectionObserver === 'function'

  const handleLoadMoreFallback = () => {
    if (hasMoreToShowLocally) {
      visibleLimit.value = Math.min(results.length, visibleLimit.value + PAGE_SLICE)
    } else if (!hasActiveQuery && catalogState.hasMore && !catalogState.loadingMore) {
      void services.catalog.loadMore()
    }
  }

  const handleRefresh = () => {
    spinOnce.value = true
    staggerEpoch.value += 1
    void services.catalog.reload()
  }

  const panelClass = mode === 'page' ? 'usp-panel usp-panel--page' : 'usp-panel usp-panel--popup'

  const openExternal = (event: Event, url: string) => {
    event.preventDefault()
    if (!isSafeHttpUrl(url)) return
    services.openUrl(url)
  }

  const content = (
    <div
      ref={panelRef}
      class={panelClass}
      role="dialog"
      aria-modal={mode === 'page' ? 'true' : undefined}
      aria-label={i18n.t('panel.ariaLabel', { domain: services.domain })}
      aria-hidden={closing ? 'true' : undefined}
      data-corner={mode === 'page' ? settings.badge.corner : undefined}
      data-narrow={isNarrow.value ? 'true' : 'false'}
      data-view={view.value}
      style={closing ? { pointerEvents: 'none' } : undefined}
      tabIndex={-1}
      onKeyDown={handlePanelKeyDown}
    >
      {mode === 'page' && <div class="usp-sheet-handle" aria-hidden="true" />}

      <header class="usp-header">
        <span class="usp-mark">
          <LogoIcon size={13} />
        </span>
        <span class="usp-header-domain">{services.domain}</span>
        {totalCount !== null && (
          <span
            class="usp-header-total usp-mono"
            title={i18n.t('panel.total', {
              count: totalCount,
              formattedCount: formatCatalogTotal(totalCount, catalogState.totalExact, i18n),
            })}
          >
            <AnimatedCount value={formatCatalogTotal(totalCount, catalogState.totalExact, i18n)} />
          </span>
        )}

        {view.value === 'list' && !isNarrow.value ? (
          <SearchField
            services={services}
            searchInput={searchInput}
            debouncedSearch={debouncedSearch}
            searchInputRef={searchInputRef}
            isNarrow={false}
          />
        ) : (
          <span class="usp-header-spacer" />
        )}

        <div class="usp-header-actions">
          {view.value === 'list' && !isNarrow.value && (
            <FilterButton
              services={services}
              filterOpen={filterOpen}
              filterBtnRef={filterBtnRef}
              activeFilterCount={activeFilterCount}
            />
          )}

          <button
            type="button"
            class="usp-icon-btn"
            aria-label={i18n.t('panel.refresh')}
            title={i18n.t('panel.refresh')}
            disabled={isLoading}
            onClick={handleRefresh}
          >
            <RefreshIcon
              size={15}
              class={isLoading ? 'usp-spin' : spinOnce.value ? 'usp-spin-once' : undefined}
            />
          </button>

          <button
            type="button"
            class="usp-icon-btn"
            aria-label={i18n.t('panel.settings')}
            title={i18n.t('panel.settings')}
            aria-pressed={view.value === 'settings' ? 'true' : 'false'}
            onClick={() => {
              filterOpen.value = false
              view.value = view.value === 'settings' ? 'list' : 'settings'
            }}
          >
            <SettingsIcon size={16} />
          </button>

          {mode === 'page' && (
            <button
              type="button"
              class="usp-icon-btn"
              aria-label={i18n.t('panel.close')}
              title={i18n.t('panel.close')}
              onClick={onClose}
            >
              <CloseIcon size={16} />
            </button>
          )}
        </div>
      </header>

      {view.value === 'list' && (
        <Toolbar
          services={services}
          searchInput={searchInput}
          debouncedSearch={debouncedSearch}
          filterOpen={filterOpen}
          searchInputRef={searchInputRef}
          filterBtnRef={filterBtnRef}
          isNarrow={isNarrow.value}
          activeFilterCount={activeFilterCount}
          onClearAll={handleClearAll}
        />
      )}

      <div ref={scrollRootRef} class="usp-body">
        {view.value === 'settings' ? (
          <SettingsView
            services={services}
            animateClass="usp-view-enter-forward"
            onBack={() => {
              view.value = 'list'
            }}
          />
        ) : (
          <div
            class={returningFromSettingsRef.current ? 'usp-view-list usp-view-enter-back' : 'usp-view-list'}
          >
            <ScriptList
              services={services}
              results={results}
              visibleLimit={visibleLimit}
              debouncedSearch={debouncedSearch.value}
              hasActiveQuery={hasActiveQuery}
              isNarrow={isNarrow.value}
              staggerEpoch={staggerEpoch.value}
              scrollRootRef={scrollRootRef}
              onClearAll={handleClearAll}
            />
          </div>
        )}
      </div>

      <footer class="usp-footer">
        {view.value === 'settings' ? (
          <>
            <span class="usp-muted">{i18n.t('app.name')}</span>
            <div class="usp-footer-group">
              <a href={GITHUB_URL} class="usp-footer-link" onClick={(e) => openExternal(e, GITHUB_URL)}>
                <span>{i18n.t('footer.github')}</span>
                <ArrowUpRightIcon size={12} />
              </a>

              <a href={FEEDBACK_URL} class="usp-footer-link" onClick={(e) => openExternal(e, FEEDBACK_URL)}>
                <span>{i18n.t('footer.feedback')}</span>
                <ArrowUpRightIcon size={12} />
              </a>
            </div>
          </>
        ) : (
          <>
            <div class="usp-footer-group">
              {hasActiveQuery && catalogState.hasMore && catalogState.items.length > 0 ? (
                <div class="usp-footer-status">
                  <span>
                    {i18n.t('panel.partialMatches', {
                      loaded: i18n.formatNumber(catalogState.items.length),
                      total: formatCatalogTotal(
                        catalogState.total ?? catalogState.items.length,
                        catalogState.totalExact,
                        i18n,
                      ),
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
              ) : (
                results.length > 0 && (
                  <div class="usp-footer-status">
                    {catalogState.loadingMore ? (
                      <>
                        <span class="usp-footer-spinner" aria-hidden="true" />
                        <span>{i18n.t('panel.loadingMore')}</span>
                      </>
                    ) : canLoadMore ? (
                      <>
                        <span>
                          {i18n.t('footer.loadedScroll', {
                            loaded: i18n.formatNumber(shownCount),
                            total: formatCatalogTotal(
                              totalCount ?? results.length,
                              catalogState.totalExact,
                              i18n,
                            ),
                          })}
                        </span>
                        {!hasIntersectionObserver && canLoadMoreFromSentinel && (
                          <button
                            type="button"
                            class="usp-btn usp-btn--secondary usp-btn--sm"
                            onClick={handleLoadMoreFallback}
                          >
                            {i18n.t('panel.loadMore')}
                          </button>
                        )}
                      </>
                    ) : (
                      <span>{i18n.t('footer.loadedAll', { count: i18n.formatNumber(results.length) })}</span>
                    )}
                  </div>
                )
              )}
            </div>

            <div class="usp-footer-group">
              {enabledSources.map((source) => {
                const rawUrl = source.browseUrl(services.domain, i18n.locale.value)
                const safeUrl = isSafeHttpUrl(rawUrl) ? rawUrl : undefined
                return safeUrl ? (
                  <a
                    key={source.id}
                    href={safeUrl}
                    class="usp-footer-link"
                    onClick={(e) => openExternal(e, safeUrl)}
                  >
                    <span>{i18n.t('footer.viewAllOn', { source: source.name })}</span>
                    <ArrowUpRightIcon size={13} />
                  </a>
                ) : (
                  <span key={source.id} class="usp-footer-link">
                    <span>{i18n.t('footer.viewAllOn', { source: source.name })}</span>
                  </span>
                )
              })}

              <button
                type="button"
                class="usp-footer-link"
                onClick={() => {
                  if (isSiteHidden) {
                    void services.settings.update({
                      disabledHosts: settings.disabledHosts.filter((h) => h !== services.domain),
                    })
                  } else {
                    onHideSite()
                  }
                }}
              >
                <EyeOffIcon size={13} />
                <span>{isSiteHidden ? i18n.t('footer.unhideOnSite') : i18n.t('footer.hideOnSite')}</span>
              </button>
            </div>
          </>
        )}
      </footer>
    </div>
  )

  if (mode === 'page') {
    return (
      <>
        <div
          ref={backdropRef}
          class="usp-backdrop"
          data-narrow={isNarrow.value ? 'true' : 'false'}
          aria-hidden="true"
        />
        {content}
      </>
    )
  }

  return content
}
