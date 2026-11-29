import { type Signal, useSignal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { isSafeHttpUrl, isSourceEnabled } from '../utils/format'
import {
  CloseIcon,
  ExternalLinkIcon,
  EyeOffIcon,
  GlobeIcon,
  LogoIcon,
  RefreshIcon,
  SettingsIcon,
} from './Icons'
import { ScriptList } from './ScriptList'
import { SettingsView } from './SettingsView'
import { Toolbar } from './Toolbar'

const GITHUB_URL = 'https://github.com/jae-jae/Userscript-Plus'
const FEEDBACK_URL = 'https://github.com/jae-jae/Userscript-Plus/issues'

interface PanelProps {
  services: AppServices
  mode: 'page' | 'popup'
  view: Signal<'list' | 'settings'>
  onClose: () => void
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

export function Panel({ services, mode, view, onClose, onHideSite }: PanelProps): JSX.Element {
  const catalogState = services.catalog.state.value
  const settings = services.settings.value.value
  const { i18n } = services

  const searchInput = useSignal('')
  const debouncedSearch = useSignal('')
  const filterOpen = useSignal(false)

  const panelRef = useRef<HTMLDivElement>(null)
  const scrollRootRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)

  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose

  useLayoutEffect(() => {
    if (mode === 'page') {
      panelRef.current?.focus({ preventScroll: true })
    }
  }, [mode])

  useLayoutEffect(() => {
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
  }, [mode])

  const handlePanelKeyDown = (event: KeyboardEvent) => {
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

  const enabledSources = services.sources.filter((s) => isSourceEnabled(settings, s))
  const totalCount = catalogState.total
  const isSiteHidden = settings.disabledHosts.includes(services.domain)
  const isLoading = catalogState.status === 'loading' || catalogState.loadingMore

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
      data-corner={mode === 'page' ? settings.badge.corner : undefined}
      tabIndex={-1}
      onKeyDown={handlePanelKeyDown}
    >
      {mode === 'page' && <div class="usp-sheet-handle" aria-hidden="true" />}

      <header class="usp-header">
        <div class="usp-header-brand">
          <span class="usp-header-logo">
            <LogoIcon size={16} />
          </span>
          <span class="usp-header-title">{i18n.t('app.name')}</span>
          <span class="usp-header-domain">{services.domain}</span>
          {totalCount !== null && (
            <span class="usp-header-total">
              {i18n.t('panel.total', {
                count: totalCount,
                formattedCount: i18n.formatNumber(totalCount),
              })}
            </span>
          )}
        </div>

        <div class="usp-header-actions">
          <button
            type="button"
            class="usp-icon-btn"
            aria-label={i18n.t('panel.refresh')}
            title={i18n.t('panel.refresh')}
            disabled={isLoading}
            onClick={() => void services.catalog.reload()}
          >
            <RefreshIcon size={16} class={isLoading ? 'usp-spin' : undefined} />
          </button>

          <button
            type="button"
            class="usp-icon-btn"
            aria-label={i18n.t('panel.settings')}
            title={i18n.t('panel.settings')}
            aria-pressed={view.value === 'settings' ? 'true' : 'false'}
            onClick={() => {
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
          onClearAll={handleClearAll}
        />
      )}

      <div ref={scrollRootRef} class="usp-body">
        {view.value === 'settings' ? (
          <SettingsView
            services={services}
            onBack={() => {
              view.value = 'list'
            }}
          />
        ) : (
          <ScriptList
            services={services}
            debouncedSearch={debouncedSearch}
            scrollRootRef={scrollRootRef}
            onClearAll={handleClearAll}
          />
        )}
      </div>

      <footer class="usp-footer">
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
                <GlobeIcon size={13} />
                <span>{i18n.t('footer.viewAllOn', { source: source.name })}</span>
              </a>
            ) : (
              <span key={source.id} class="usp-footer-link">
                <GlobeIcon size={13} />
                <span>{i18n.t('footer.viewAllOn', { source: source.name })}</span>
              </span>
            )
          })}
        </div>

        <div class="usp-footer-group">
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

          <a href={GITHUB_URL} class="usp-footer-link" onClick={(e) => openExternal(e, GITHUB_URL)}>
            <span>{i18n.t('footer.github')}</span>
            <ExternalLinkIcon size={12} />
          </a>

          <a href={FEEDBACK_URL} class="usp-footer-link" onClick={(e) => openExternal(e, FEEDBACK_URL)}>
            <span>{i18n.t('footer.feedback')}</span>
            <ExternalLinkIcon size={12} />
          </a>
        </div>
      </footer>
    </div>
  )

  if (mode === 'page') {
    return (
      <>
        <div class="usp-backdrop" aria-hidden="true" onClick={onClose} />
        {content}
      </>
    )
  }

  return content
}
