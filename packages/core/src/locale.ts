import { type LocaleCode, SUPPORTED_LOCALES } from './types'

const TRADITIONAL_CHINESE_SUBTAGS = new Set(['hant', 'tw', 'hk', 'mo'])

/** Pick the UI locale from the user's preference and the browser language. */
export function resolveLocale(preference: 'auto' | LocaleCode, uiLanguage: string): LocaleCode {
  if (preference !== 'auto') return preference

  const parts = uiLanguage.trim().replace(/_/g, '-').toLowerCase().split('-').filter(Boolean)
  const primary = parts[0]
  if (!primary) return 'en'

  if (primary === 'zh') {
    const isTraditional = parts.slice(1).some((part) => TRADITIONAL_CHINESE_SUBTAGS.has(part))
    return isTraditional ? 'zh-TW' : 'zh-CN'
  }

  const matched = SUPPORTED_LOCALES.find((locale) => locale === primary)
  return matched ?? 'en'
}
