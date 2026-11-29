import { computed, signal } from '@preact/signals-core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LocaleCode } from '../src/types'

vi.mock('../src/i18n/locales', () => {
  const en = {
    'app.name': 'Userscript+',
    greeting: 'Hello {name}, unknown {missing}',
    'scripts.count_one': '{count} script',
    'scripts.count_other': '{count} scripts',
    'en.only': 'English only {n}',
  }
  const catalogs: Record<LocaleCode, Record<string, string>> = {
    en,
    'zh-CN': {
      'app.name': 'Userscript+ 中文',
      'scripts.count_other': '{count} 个脚本',
    },
    'zh-TW': {},
    ja: {},
    ru: {
      'scripts.count_one': '{count} скрипт',
      'scripts.count_few': '{count} скрипта',
      'scripts.count_other': '{count} скриптов',
    },
    fr: {},
    tr: {},
    it: {},
  }
  return { en, catalogs }
})

const { createTranslator } = await import('../src/i18n/translator')

describe('createTranslator', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-10-01T12:00:00.000Z'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('resolves locale reactively, falls back to en and then key, and formats plurals/placeholders', () => {
    const language = signal<'auto' | LocaleCode>('auto')
    const translator = createTranslator(language, 'zh-CN')

    const appName = computed(() => translator.t('app.name'))
    expect(translator.locale.value).toBe('zh-CN')
    expect(appName.value).toBe('Userscript+ 中文')

    // Fallback to en
    expect(translator.t('en.only', { n: 3 })).toBe('English only 3')
    // Fallback to key itself + unknown placeholder preserved
    expect(translator.t('unknown.key {x} {y}', { x: 7 })).toBe('unknown.key 7 {y}')

    // Unknown placeholder preserved on catalog message
    expect(translator.t('greeting', { name: 'Ada' })).toBe('Hello Ada, unknown {missing}')

    // Plural in zh-CN (always 'other')
    expect(translator.t('scripts.count', { count: 1 })).toBe('1 个脚本')

    // Reactive locale switch to ru -> uses 'one', 'few', 'other'
    language.value = 'ru'
    expect(translator.locale.value).toBe('ru')
    expect(appName.value).toBe('Userscript+') // falls back to en
    expect(translator.t('scripts.count', { count: 1 })).toBe('1 скрипт')
    expect(translator.t('scripts.count', { count: 2 })).toBe('2 скрипта')
    expect(translator.t('scripts.count', { count: 5 })).toBe('5 скриптов')
  })

  it('formats numbers, relative dates across units, and medium dates', () => {
    const language = signal<'auto' | LocaleCode>('en')
    const translator = createTranslator(language, 'en-US')

    expect(translator.formatNumber(1234)).toBe('1,234')
    expect(translator.formatNumber(1500, { compact: true })).toBe('1.5K')

    expect(translator.formatRelative('2026-10-01T11:59:30.000Z')).toBe('30 seconds ago')
    expect(translator.formatRelative('2026-10-01T11:55:00.000Z')).toBe('5 minutes ago')
    expect(translator.formatRelative('2026-10-01T09:00:00.000Z')).toBe('3 hours ago')
    expect(translator.formatRelative('2026-09-28T12:00:00.000Z')).toBe('3 days ago')
    expect(translator.formatRelative('2026-09-17T12:00:00.000Z')).toBe('2 weeks ago')
    expect(translator.formatRelative('2026-07-01T12:00:00.000Z')).toBe('3 months ago')
    expect(translator.formatRelative('2024-10-01T12:00:00.000Z')).toBe('2 years ago')

    expect(translator.formatDate('2026-10-01T12:00:00.000Z')).toBe('Oct 1, 2026')
  })
})
