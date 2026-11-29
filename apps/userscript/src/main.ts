import { type AppServices, createAppServices, isDomainDisabled } from '@usp/core'
import { builtinSources } from '@usp/sources'
import { type MountedApp, mountApp } from '@usp/ui'
import { GM_registerMenuCommand, GM_unregisterMenuCommand } from '$'
import { createGmAdapter } from './adapter'

const LOCAL_MESSAGES = {
  en: {
    'menu.open': 'Open Userscript+',
    'menu.showOnSite': 'Show Userscript+ on this site again',
  },
  'zh-CN': {
    'menu.open': '打开 Userscript+',
    'menu.showOnSite': '在此网站重新显示 Userscript+',
  },
} as const

type LocalMessageKey = keyof (typeof LOCAL_MESSAGES)['en']

function tMenu(services: AppServices, key: LocalMessageKey): string {
  const fromCore = services.i18n.t(key)
  if (fromCore !== key) return fromCore
  const locale = services.i18n.locale.value
  const catalog = locale === 'zh-CN' ? LOCAL_MESSAGES['zh-CN'] : LOCAL_MESSAGES.en
  return catalog[key] ?? LOCAL_MESSAGES.en[key]
}

function whenDomReady(): Promise<void> {
  if (document.readyState !== 'loading' && document.documentElement) {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    document.addEventListener('DOMContentLoaded', () => resolve(), { once: true })
  })
}

async function run(): Promise<void> {
  if (window.top !== window.self) return
  await whenDomReady()

  const services = await createAppServices({
    adapter: createGmAdapter(),
    sources: builtinSources,
    hostname: location.hostname,
  })
  if (!services) return

  let mounted: MountedApp | null = null
  let initPromise: Promise<void> | null = null

  const ensureCatalogInit = (): Promise<void> => {
    initPromise ??= services.catalog.init()
    return initPromise
  }

  const mountUi = (initiallyOpen: boolean): MountedApp => {
    if (mounted) {
      if (initiallyOpen) {
        mounted.open()
      }
      return mounted
    }

    const host = document.createElement('userscript-plus-root')
    // Use CSSOM rather than setAttribute('style', ...) so strict style-src CSP does not trigger a violation.
    host.style.all = 'initial'
    const shadowRoot = host.attachShadow({ mode: __USP_E2E__ ? 'open' : 'closed' })
    ;(document.documentElement ?? document.body).appendChild(host)

    mounted = mountApp(shadowRoot, services, { mode: 'page', initiallyOpen })
    return mounted
  }

  const registerOpenCommand = () => {
    GM_registerMenuCommand(tMenu(services, 'menu.open'), () => {
      void (async () => {
        try {
          if (mounted) {
            mounted.open()
            return
          }
          void ensureCatalogInit()
          mountUi(true)
        } catch (err) {
          console.warn('[Userscript+]', err)
        }
      })()
    })
  }

  if (isDomainDisabled(services.settings.value.value, services.domain)) {
    let showCommandId: string | number | undefined
    let restored = false
    showCommandId = GM_registerMenuCommand(tMenu(services, 'menu.showOnSite'), () => {
      void (async () => {
        try {
          if (restored) {
            mounted?.open()
            return
          }
          restored = true
          const current = services.settings.value.value.disabledHosts
          await services.settings.update({
            disabledHosts: current.filter((host) => host !== services.domain),
          })
          if (showCommandId !== undefined && typeof GM_unregisterMenuCommand === 'function') {
            GM_unregisterMenuCommand(showCommandId)
          }
          await ensureCatalogInit()
          mountUi(true)
          registerOpenCommand()
        } catch (err) {
          restored = false
          console.warn('[Userscript+]', err)
        }
      })()
    })
    return
  }

  registerOpenCommand()

  await ensureCatalogInit()
  const catalogState = services.catalog.state.value
  if ((catalogState.total ?? catalogState.items.length) > 0 && !mounted) {
    mountUi(false)
  }
}

run().catch((err) => {
  console.warn('[Userscript+]', err)
})
