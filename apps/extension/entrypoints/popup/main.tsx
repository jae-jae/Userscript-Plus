import {
  createAppServices,
  createSettingsStore,
  createTranslator,
  type LocaleCode,
  namespacedStore,
  type ThemeSetting,
} from '@usp/core'
import { builtinSources } from '@usp/sources'
import { mountApp } from '@usp/ui'
import { type JSX, render } from 'preact'
import { browser } from 'wxt/browser'
import { createPopupAdapter } from '../../src/adapter'
import './popup.css'

const UNSUPPORTED_MESSAGES: Record<LocaleCode, string> = {
  en: 'Userscript+ works on regular web pages',
  'zh-CN': 'Userscript+ 仅适用于普通网页',
  'zh-TW': 'Userscript+ 僅適用於一般網頁',
  ja: 'Userscript+ は通常のウェブページで動作します',
  ru: 'Userscript+ работает на обычных веб-страницах',
  fr: 'Userscript+ fonctionne sur les pages web classiques',
  tr: 'Userscript+ yalnızca normal web sayfalarında çalışır',
  it: 'Userscript+ funziona sulle normali pagine web',
}

function applyThemeAttribute(theme: ThemeSetting): void {
  if (theme === 'light' || theme === 'dark') {
    document.documentElement.dataset.theme = theme
  } else {
    delete document.documentElement.dataset.theme
  }
}

function extractHttpHostname(rawUrl?: string): string | null {
  if (!rawUrl) return null
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    return parsed.hostname || null
  } catch {
    return null
  }
}

async function resolveTargetHostname(): Promise<string | null> {
  const params = new URLSearchParams(window.location.search)

  const hostOverride = params.get('host')?.trim()
  if (hostOverride) {
    return extractHttpHostname(hostOverride.includes('://') ? hostOverride : `https://${hostOverride}`)
  }

  const tabParam = params.get('tab')
  if (tabParam !== null) {
    const tabId = Number(tabParam)
    if (Number.isInteger(tabId) && tabId >= 0) {
      const tab = await browser.tabs.get(tabId).catch(() => undefined)
      return extractHttpHostname(tab?.url)
    }
  }

  const [activeTab] = await browser.tabs.query({ active: true, currentWindow: true })
  return extractHttpHostname(activeTab?.url)
}

function PopupLogo(): JSX.Element {
  return (
    <span class="usp-popup-logo" aria-hidden="true">
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
          d="M5 4.5C5 3.67 5.67 3 6.5 3H14l5 5v11.5c0 .83-.67 1.5-1.5 1.5h-11C5.67 21 5 20.33 5 19.5v-15Z"
          stroke="currentColor"
          stroke-width="2"
          stroke-linejoin="round"
        />
        <path d="M14 3v5h5" stroke="currentColor" stroke-width="2" stroke-linejoin="round" />
        <path d="M12 10.5v6M9 13.5h6" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" />
      </svg>
    </span>
  )
}

function renderStatus(root: HTMLElement, title: string, message: string, loading = false): void {
  render(
    <div class="usp-popup-state">
      <PopupLogo />
      <h1 class="usp-popup-title">{title}</h1>
      {loading && <div class="usp-popup-spinner" role="status" aria-label={message} />}
      <p class="usp-popup-message">{message}</p>
    </div>,
    root,
  )
}

async function main(): Promise<void> {
  const root = document.getElementById('app')
  if (!root) return

  const adapter = createPopupAdapter()
  const uiLanguage = browser.i18n.getUILanguage() || 'en'
  const autoLanguage = { value: 'auto' } as unknown as Parameters<typeof createTranslator>[0]
  const fallbackTranslator = createTranslator(autoLanguage, uiLanguage)

  try {
    const settingsStore = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
    await settingsStore.ready
    applyThemeAttribute(settingsStore.value.value.theme)

    const hostname = await resolveTargetHostname()
    if (!hostname) {
      const msg = UNSUPPORTED_MESSAGES[fallbackTranslator.locale.value] ?? UNSUPPORTED_MESSAGES.en
      renderStatus(root, fallbackTranslator.t('app.name'), msg)
      return
    }

    renderStatus(root, fallbackTranslator.t('app.name'), fallbackTranslator.t('panel.loading'), true)

    const services = await createAppServices({
      adapter,
      sources: builtinSources,
      hostname,
    })

    if (!services) {
      const msg = UNSUPPORTED_MESSAGES[fallbackTranslator.locale.value] ?? UNSUPPORTED_MESSAGES.en
      renderStatus(root, fallbackTranslator.t('app.name'), msg)
      return
    }

    services.settings.value.subscribe((settings) => {
      applyThemeAttribute(settings.theme)
    })

    await services.catalog.init()
    render(null, root)
    root.textContent = ''
    mountApp(root, services, { mode: 'popup' })
  } catch (err) {
    console.warn('[Userscript+] popup error', err)
    renderStatus(
      root,
      fallbackTranslator.t('app.name'),
      err instanceof Error ? err.message : fallbackTranslator.t('panel.error.fallback'),
    )
  }
}

void main()
