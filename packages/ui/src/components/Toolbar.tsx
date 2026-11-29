import type { Signal } from '@preact/signals'
import type { AppServices, SortKey } from '@usp/core'
import type { JSX, RefObject } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { getLanguageLabel, getPrimarySubtag } from '../utils/format'
import { CloseIcon, FilterIcon, SearchIcon, SortAscIcon, SortDescIcon } from './Icons'

interface ToolbarProps {
  services: AppServices
  searchInput: Signal<string>
  debouncedSearch: Signal<string>
  filterOpen: Signal<boolean>
  searchInputRef: RefObject<HTMLInputElement | null>
  onClearAll: () => void
}

const SORT_OPTIONS: ReadonlyArray<{ key: SortKey; labelKey: string }> = [
  { key: 'relevance', labelKey: 'panel.sort.relevance' },
  { key: 'daily', labelKey: 'panel.sort.daily' },
  { key: 'total', labelKey: 'panel.sort.total' },
  { key: 'rating', labelKey: 'panel.sort.rating' },
  { key: 'updated', labelKey: 'panel.sort.updated' },
  { key: 'created', labelKey: 'panel.sort.created' },
  { key: 'name', labelKey: 'panel.sort.name' },
]

const MIN_INSTALLS_OPTIONS: ReadonlyArray<{ value: number; label?: string }> = [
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

export function Toolbar({
  services,
  searchInput,
  debouncedSearch,
  filterOpen,
  searchInputRef,
  onClearAll,
}: ToolbarProps): JSX.Element {
  const settings = services.settings.value.value
  const catalogState = services.catalog.state.value
  const { i18n } = services

  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const filterBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current !== null) {
        clearTimeout(debounceTimerRef.current)
      }
    }
  }, [])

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

  const handleSortKeyChange = (key: SortKey) => {
    void services.settings.update({
      sort: {
        ...settings.sort,
        key,
      },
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

  // Build available script languages from loaded items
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

  const activeFilterCount =
    settings.filters.locales.length +
    (settings.filters.minTotalInstalls > 0 ? 1 : 0) +
    (settings.filters.updatedWithinDays !== null ? 1 : 0)

  const updatedLabelForDays = (days: number | null): string => {
    const match = UPDATED_WITHIN_OPTIONS.find((opt) => opt.days === days)
    return match ? i18n.t(match.labelKey) : `${days}d`
  }

  return (
    <div class="usp-toolbar-wrap">
      <div class="usp-toolbar">
        <div class="usp-search-box">
          <span class="usp-search-icon">
            <SearchIcon size={15} />
          </span>
          <input
            ref={searchInputRef}
            type="search"
            class="usp-search-input"
            value={searchInput.value}
            placeholder={i18n.t('panel.search.placeholder')}
            aria-label={i18n.t('panel.search.label')}
            onInput={(e) => handleSearchInput((e.currentTarget as HTMLInputElement).value)}
          />
          {searchInput.value.length > 0 && (
            <button
              type="button"
              class="usp-search-clear"
              aria-label={i18n.t('panel.search.clear')}
              onClick={handleClearSearch}
            >
              <CloseIcon size={14} />
            </button>
          )}
        </div>

        <div class="usp-toolbar-controls">
          <div class="usp-sort-group">
            <select
              class="usp-select"
              aria-label={i18n.t('panel.sort.label')}
              value={settings.sort.key}
              onChange={(e) => handleSortKeyChange((e.currentTarget as HTMLSelectElement).value as SortKey)}
            >
              {SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {i18n.t(opt.labelKey)}
                </option>
              ))}
            </select>

            <button
              type="button"
              class="usp-icon-btn"
              aria-label={
                settings.sort.dir === 'asc' ? i18n.t('panel.sort.dirAsc') : i18n.t('panel.sort.dirDesc')
              }
              title={settings.sort.dir === 'asc' ? i18n.t('panel.sort.dirAsc') : i18n.t('panel.sort.dirDesc')}
              onClick={handleSortDirToggle}
            >
              {settings.sort.dir === 'asc' ? <SortAscIcon size={16} /> : <SortDescIcon size={16} />}
            </button>
          </div>

          <button
            ref={filterBtnRef}
            type="button"
            class="usp-filter-btn"
            aria-expanded={filterOpen.value ? 'true' : 'false'}
            data-active={activeFilterCount > 0 ? 'true' : 'false'}
            onClick={() => {
              filterOpen.value = !filterOpen.value
            }}
          >
            <FilterIcon size={14} />
            <span>{i18n.t('panel.filters.button')}</span>
            {activeFilterCount > 0 && <span class="usp-filter-count">{activeFilterCount}</span>}
          </button>
        </div>
      </div>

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
    </div>
  )
}
