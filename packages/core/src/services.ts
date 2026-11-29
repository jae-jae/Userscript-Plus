import { computed } from '@preact/signals-core'
import { createCatalog } from './catalog'
import { resolveDomain } from './domain'
import { createTranslator } from './i18n/translator'
import { queryScripts } from './query'
import { createSettingsStore } from './settings'
import { namespacedStore } from './storage'
import type { AppServices, CreateAppServicesOptions, UserScript } from './types'

/** Wire everything for one page/tab. Resolves to null when the hostname has no registrable domain. */
export async function createAppServices(options: CreateAppServicesOptions): Promise<AppServices | null> {
  const { adapter, sources, hostname } = options
  const domain = resolveDomain(hostname)
  if (!domain) return null

  const settings = createSettingsStore(namespacedStore(adapter.storage, 'usp'))
  await settings.ready

  const i18n = createTranslator(
    computed(() => settings.value.value.language),
    adapter.uiLanguage(),
  )

  const catalog = createCatalog({
    domain,
    sources,
    settings,
    adapter,
    locale: i18n.locale,
  })

  return {
    host: hostname,
    domain,
    platform: adapter.kind,
    settings,
    catalog,
    query: queryScripts,
    i18n,
    sources,
    install(script: UserScript): void {
      adapter.openUrl(script.installUrl, { active: true })
    },
    openUrl(url: string): void {
      adapter.openUrl(url, { active: true })
    },
  }
}
