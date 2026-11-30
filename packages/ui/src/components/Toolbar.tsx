import type { Signal } from '@preact/signals'
import type { AppServices, SortKey } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { getLanguageLabel, getPrimarySubtag } from '../utils/format'
import { CloseIcon, SearchIcon, SlidersIcon, SortAscIcon, SortDescIcon, SortLinesIcon } from './Icons'

export const SORT_OPTIONS: ReadonlyArray<{ key: SortKey; labelKey: string }> = [
  { key: 'relevance', labelKey: 'panel.sort.relevance' },
  { key: 'daily', labelKey: 'panel.sort.daily' },
  { key: 'total', labelKey: 'panel.sort.total' },
  { key: 'rating', labelKey: 'panel.sort.rating' },
  { key: 'updated', labelKey: 'panel.sort.updated' },
  { key: 'created', labelKey: 'panel.sort.created' },
  { key: 'name', labelKey: 'panel.sort.name' },
]

const MORE_SORT_OPTIONS: ReadonlyArray<{ key: SortKey; labelKey: string }> = [
  { key: 'relevance', labelKey: 'panel.sort.relevance' },
  { key: 'created', labelKey: 'panel.sort.created' },
  { key: 'name', labelKey: 'panel.sort.name' },
]

const COLUMN_SORT_KEYS: ReadonlyArray<{
  key: 'daily' | 'total' | 'rating' | 'updated'
  colKey: string
  titleKey: string
}> = [
  { key: 'daily', colKey: 'panel.col.daily', titleKey: 'panel.sort.daily' },
  { key: 'total', colKey: 'panel.col.total', titleKey: 'panel.sort.total' },
  { key: 'rating', colKey: 'panel.col.rating', titleKey: 'panel.sort.rating' },
  { key: 'updated', colKey: 'panel.col.updated', titleKey: 'panel.sort.updated' },
]

const MIN_INSTALLS_OPTIONS: ReadonlyArray<{ value: number }> = [
  { value: 0 },
  { value: 100 },
  { value: 1000 },
  { value: 10000 },
  { value: 100000 },
]

const UPDATED_WITHIN_OPTIONS: ReadonlyArray<{ days: number | null; labelKey: string }> = [
  { days: null, labelKey: 'panel.filters.updatedWithin.any' },
  { days: 30, labelKey: 'panel.filters.updatedWithin.30d' },
  { days: 180, labelKey: 'panel.filters.updatedWithin.6m' },
  { days: 365, labelKey: 'panel.filters.updatedWithin.1y' },
  { days: 730, labelKey: 'panel.filters.updatedWithin.2y' },
]

interface SearchInputProps {
  services: AppServices
  searchInput: Signal<string>
  debouncedSearch: Signal<string>
  searchInputRef: RefObject<HTMLInputElement | null>
  isNarrow: boolean
}

export function SearchField({
  services,
  searchInput,
  debouncedSearch,
  searchInputRef,
  isNarrow,
}: SearchInputProps): JSX.Element {
  const { i18n } = services
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

  const handleSearchInput = (value: string) => {
    searchInput.value = value
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current)
    }
    debounceTimerRef.current = setTimeout(() => {
      debounceTimerRef.current = null
      debouncedSearch.value = value
    }, 150)
  }

  const handleClearSearch = () => {
    if (debounceTimerRef.current !== null) {
      clearTimeout(debounceTimerRef.current)
      debounceTimerRef.current = null
    }
    searchInput.value = ''
    debouncedSearch.value = ''
    searchInputRef.current?.focus()
  }

  return (
    <label class={isNarrow ? 'usp-search usp-search--narrow' : 'usp-search'}>
      <SearchIcon size={isNarrow ? 15 : 14} />
      <input
        ref={searchInputRef}
        type="search"
        class="usp-search-input"
        value={searchInput.value}
        placeholder={i18n.t('panel.search.placeholder')}
        aria-label={i18n.t('panel.search.label')}
        onInput={(e) => handleSearchInput((e.currentTarget as HTMLInputElement).value)}
      />
      {searchInput.value.length > 0 ? (
        <button
          type="button"
          class="usp-search-clear"
          aria-label={i18n.t('panel.search.clear')}
          onClick={(e) => {
            e.preventDefault()
            handleClearSearch()
          }}
        >
          <CloseIcon size={13} />
        </button>
      ) : (
        !isNarrow && <kbd class="usp-kbd">/</kbd>
      )}
    </label>
  )
}

interface FilterButtonProps {
  services: AppServices
  filterOpen: Signal<boolean>
  filterBtnRef: RefObject<HTMLButtonElement | null>
  activeFilterCount: number
}

export function FilterButton({
  services,
  filterOpen,
  filterBtnRef,
  activeFilterCount,
}: FilterButtonProps): JSX.Element {
  const { i18n } = services
  return (
    <button
      ref={filterBtnRef}
      type="button"
      class="usp-icon-btn usp-filter-btn"
      aria-label={i18n.t('panel.filters.button')}
      title={i18n.t('panel.filters.button')}
      aria-expanded={filterOpen.value ? 'true' : 'false'}
      data-active={activeFilterCount > 0 ? 'true' : 'false'}
      onClick={() => {
        filterOpen.value = !filterOpen.value
      }}
    >
      <SlidersIcon size={16} />
      {activeFilterCount > 0 && <span class="usp-filter-badge" aria-hidden="true" />}
    </button>
  )
}

interface ToolbarProps {
  services: AppServices
  searchInput: Signal<string>
  debouncedSearch: Signal<string>
  filterOpen: Signal<boolean>
  searchInputRef: RefObject<HTMLInputElement | null>
  filterBtnRef: RefObject<HTMLButtonElement | null>
  isNarrow: boolean
  activeFilterCount: number
  onClearAll: () => void
}

export function Toolbar({
  services,
  searchInput,
  debouncedSearch,
  filterOpen,
  searchInputRef,
  filterBtnRef,
  isNarrow,
  activeFilterCount,
  onClearAll,
}: ToolbarProps): JSX.Element {
  const settings = services.settings.value.value
  const catalogState = services.catalog.state.value
  const { i18n } = services

  const popoverRef = useRef<HTMLElement>(null)

  // Close popover when clicking outside or pressing Escape
  useEffect(() => {
    if (!filterOpen.value) return
    const popover = popoverRef.current
    const rootNode = (popover?.getRootNode() ?? document) as ShadowRoot | Document
    const doc = popover?.ownerDocument ?? document
    const shadowHost =
      typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot ? rootNode.host : null

    const isInsideControls = (path: EventTarget[], target: EventTarget | null) => {
      const btn = filterBtnRef.current
      if (popover && (path.includes(popover) || (target instanceof Node && popover.contains(target)))) {
        return true
      }
      if (btn && (path.includes(btn) || (target instanceof Node && btn.contains(target)))) {
        return true
      }
      return false
    }

    const handleRootPointerDown = (event: Event) => {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : []
      if (isInsideControls(path, event.target)) return
      filterOpen.value = false
    }

    const handleDocumentPointerDown = (event: Event) => {
      const path = typeof event.composedPath === 'function' ? event.composedPath() : []
      if (shadowHost && (path.includes(shadowHost) || event.target === shadowHost)) {
        return
      }
      filterOpen.value = false
    }

    const handleRootKeyDown = (event: Event) => {
      if ((event as KeyboardEvent).key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        filterOpen.value = false
      }
    }

    rootNode.addEventListener('pointerdown', handleRootPointerDown)
    rootNode.addEventListener('keydown', handleRootKeyDown, true)
    if (shadowHost) {
      doc.addEventListener('pointerdown', handleDocumentPointerDown)
    }

    return () => {
      rootNode.removeEventListener('pointerdown', handleRootPointerDown)
      rootNode.removeEventListener('keydown', handleRootKeyDown, true)
      if (shadowHost) {
        doc.removeEventListener('pointerdown', handleDocumentPointerDown)
      }
    }
  }, [filterOpen.value])

  const handleSortKeySelect = (key: SortKey) => {
    const dir = settings.sort.key === key ? (settings.sort.dir === 'desc' ? 'asc' : 'desc') : 'desc'
    void services.settings.update({
      sort: { key, dir },
    })
  }

  const handleSortDirToggle = () => {
    const nextDir = settings.sort.dir === 'desc' ? 'asc' : 'desc'
    void services.settings.update({
      sort: {
        ...settings.sort,
        dir: nextDir,
      },
    })
  }

  const localeCounts = new Map<string, number>()
  for (const item of catalogState.items) {
    if (!item.locale) continue
    const primary = getPrimarySubtag(item.locale)
    if (!primary) continue
    localeCounts.set(primary, (localeCounts.get(primary) ?? 0) + 1)
  }
  const availableLocales = Array.from(localeCounts.entries()).sort(
    (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
  )

  const toggleLocaleFilter = (code: string) => {
    const exists = settings.filters.locales.includes(code)
    const nextLocales = exists
      ? settings.filters.locales.filter((c) => c !== code)
      : [...settings.filters.locales, code]
    void services.settings.update({
      filters: {
        ...settings.filters,
        locales: nextLocales,
      },
    })
  }

  const setMinInstalls = (minTotalInstalls: number) => {
    void services.settings.update({
      filters: {
        ...settings.filters,
        minTotalInstalls,
      },
    })
  }

  const setUpdatedWithin = (updatedWithinDays: number | null) => {
    void services.settings.update({
      filters: {
        ...settings.filters,
        updatedWithinDays,
      },
    })
  }

  const updatedLabelForDays = (days: number | null): string => {
    const match = UPDATED_WITHIN_OPTIONS.find((opt) => opt.days === days)
    return match ? i18n.t(match.labelKey) : `${days}d`
  }

  return (
    <>
      {isNarrow && (
        <div class="usp-subbar">
          <SearchField
            services={services}
            searchInput={searchInput}
            debouncedSearch={debouncedSearch}
            searchInputRef={searchInputRef}
            isNarrow={true}
          />

          <div class="usp-narrow-sort-wrap" title={i18n.t('panel.sort.label')}>
            <span class="usp-icon-btn usp-narrow-sort-btn" aria-hidden="true">
              <SortLinesIcon size={16} />
            </span>
            <select
              class="usp-narrow-sort-select"
              aria-label={i18n.t('panel.sort.label')}
              value={settings.sort.key}
              onChange={(e) =>
                void services.settings.update({
                  sort: {
                    ...settings.sort,
                    key: (e.currentTarget as HTMLSelectElement).value as SortKey,
                  },
                })
              }
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {i18n.t(opt.labelKey)}
                </option>
              ))}
            </select>
          </div>

          <FilterButton
            services={services}
            filterOpen={filterOpen}
            filterBtnRef={filterBtnRef}
            activeFilterCount={activeFilterCount}
          />
        </div>
      )}

      {filterOpen.value && (
        <section ref={popoverRef} class="usp-filter-popover" aria-label={i18n.t('panel.filters.title')}>
          <div class="usp-filter-popover-header">
            <span class="usp-filter-popover-title">{i18n.t('panel.filters.title')}</span>
            <button
              type="button"
              class="usp-icon-btn"
              aria-label={i18n.t('panel.close')}
              onClick={() => {
                filterOpen.value = false
              }}
            >
              <CloseIcon size={14} />
            </button>
          </div>

          <div class="usp-filter-section">
            <span class="usp-filter-label">{i18n.t('panel.filters.language')}</span>
            {availableLocales.length === 0 ? (
              <span class="usp-muted">{i18n.t('panel.filters.languageEmpty')}</span>
            ) : (
              <div class="usp-locale-list">
                {availableLocales.map(([code, count]) => {
                  const checked = settings.filters.locales.includes(code)
                  const label = getLanguageLabel(code, i18n.locale.value)
                  return (
                    <label key={code} class="usp-locale-option">
                      <input type="checkbox" checked={checked} onChange={() => toggleLocaleFilter(code)} />
                      <span>
                        {label} ({i18n.formatNumber(count)})
                      </span>
                    </label>
                  )
                })}
              </div>
            )}
          </div>

          <div class="usp-filter-section">
            <span class="usp-filter-label">{i18n.t('panel.filters.minInstalls')}</span>
            <div class="usp-pill-group">
              {MIN_INSTALLS_OPTIONS.map((opt) => {
                const pressed = settings.filters.minTotalInstalls === opt.value
                const label =
                  opt.value === 0
                    ? i18n.t('panel.filters.minInstalls.any')
                    : i18n.formatNumber(opt.value, { compact: true })
                return (
                  <button
                    key={opt.value}
                    type="button"
                    class="usp-choice-pill"
                    aria-pressed={pressed ? 'true' : 'false'}
                    onClick={() => setMinInstalls(opt.value)}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div class="usp-filter-section">
            <span class="usp-filter-label">{i18n.t('panel.filters.updatedWithin')}</span>
            <div class="usp-pill-group">
              {UPDATED_WITHIN_OPTIONS.map((opt) => {
                const pressed = settings.filters.updatedWithinDays === opt.days
                return (
                  <button
                    key={String(opt.days)}
                    type="button"
                    class="usp-choice-pill"
                    aria-pressed={pressed ? 'true' : 'false'}
                    onClick={() => setUpdatedWithin(opt.days)}
                  >
                    {i18n.t(opt.labelKey)}
                  </button>
                )
              })}
            </div>
          </div>

          <div class="usp-filter-section">
            <div class="usp-filter-label-row">
              <span class="usp-filter-label">{i18n.t('panel.filters.moreSorting')}</span>
              <button
                type="button"
                class="usp-icon-btn"
                aria-label={
                  settings.sort.dir === 'asc' ? i18n.t('panel.sort.dirAsc') : i18n.t('panel.sort.dirDesc')
                }
                title={
                  settings.sort.dir === 'asc' ? i18n.t('panel.sort.dirAsc') : i18n.t('panel.sort.dirDesc')
                }
                onClick={handleSortDirToggle}
              >
                {settings.sort.dir === 'asc' ? <SortAscIcon size={14} /> : <SortDescIcon size={14} />}
              </button>
            </div>
            <div class="usp-pill-group">
              {MORE_SORT_OPTIONS.map((opt) => {
                const pressed = settings.sort.key === opt.key
                return (
                  <button
                    key={opt.key}
                    type="button"
                    class="usp-choice-pill"
                    aria-pressed={pressed ? 'true' : 'false'}
                    onClick={() => handleSortKeySelect(opt.key)}
                  >
                    {i18n.t(opt.labelKey)}
                  </button>
                )
              })}
            </div>
          </div>
        </section>
      )}

      {activeFilterCount > 0 && (
        <div class="usp-chips">
          {settings.filters.locales.map((code) => {
            const label = i18n.t('panel.filters.chipLanguage', {
              language: getLanguageLabel(code, i18n.locale.value),
            })
            return (
              <span key={code} class="usp-chip">
                <span>{label}</span>
                <button
                  type="button"
                  class="usp-chip-remove"
                  aria-label={i18n.t('panel.filters.removeChip', { label })}
                  onClick={() => toggleLocaleFilter(code)}
                >
                  <CloseIcon size={12} />
                </button>
              </span>
            )
          })}

          {settings.filters.minTotalInstalls > 0 && (
            <span class="usp-chip">
              <span>
                {i18n.t('panel.filters.chipMinInstalls', {
                  count: i18n.formatNumber(settings.filters.minTotalInstalls, { compact: true }),
                })}
              </span>
              <button
                type="button"
                class="usp-chip-remove"
                aria-label={i18n.t('panel.filters.removeChip', {
                  label: i18n.t('panel.filters.minInstalls'),
                })}
                onClick={() => setMinInstalls(0)}
              >
                <CloseIcon size={12} />
              </button>
            </span>
          )}

          {settings.filters.updatedWithinDays !== null && (
            <span class="usp-chip">
              <span>
                {i18n.t('panel.filters.chipUpdatedWithin', {
                  period: updatedLabelForDays(settings.filters.updatedWithinDays),
                })}
              </span>
              <button
                type="button"
                class="usp-chip-remove"
                aria-label={i18n.t('panel.filters.removeChip', {
                  label: i18n.t('panel.filters.updatedWithin'),
                })}
                onClick={() => setUpdatedWithin(null)}
              >
                <CloseIcon size={12} />
              </button>
            </span>
          )}

          <button type="button" class="usp-text-link" onClick={onClearAll}>
            {i18n.t('panel.filters.clear')}
          </button>
        </div>
      )}

      {!isNarrow && (
        <div class="usp-cols">
          <span />
          <span>{i18n.t('panel.col.script')}</span>
          {COLUMN_SORT_KEYS.map((col) => {
            const isSorted = settings.sort.key === col.key
            const isAsc = isSorted && settings.sort.dir === 'asc'
            return (
              <button
                key={col.key}
                type="button"
                class={[isSorted ? 'usp-col-sorted' : '', isAsc ? 'usp-col-asc' : '']
                  .filter(Boolean)
                  .join(' ')}
                title={i18n.t(col.titleKey)}
                aria-pressed={isSorted ? 'true' : 'false'}
                onClick={() => handleSortKeySelect(col.key)}
              >
                <span>{i18n.t(col.colKey)}</span>
                <span class="usp-col-arrow" aria-hidden="true">
                  ↓
                </span>
              </button>
            )
          })}
          <span />
        </div>
      )}
    </>
  )
}
