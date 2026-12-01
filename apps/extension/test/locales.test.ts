import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const here = path.dirname(fileURLToPath(import.meta.url))
const localesDir = path.resolve(here, '../public/_locales')
const wxtConfig = fs.readFileSync(path.resolve(here, '../wxt.config.ts'), 'utf8')

type Messages = Record<string, { message: string; description?: string }>
const read = (locale: string): Messages =>
  JSON.parse(fs.readFileSync(path.join(localesDir, locale, 'messages.json'), 'utf8')) as Messages

const EXPECTED_LOCALES = ['en', 'fr', 'it', 'ja', 'ru', 'tr', 'zh_CN', 'zh_TW']

describe('extension _locales', () => {
  const locales = fs.readdirSync(localesDir).sort()
  const en = read('en')

  it('ships the 8 UI languages with English as the default locale', () => {
    expect(locales).toEqual(EXPECTED_LOCALES)
    expect(wxtConfig).toMatch(/default_locale:\s*'en'/)
  })

  it('defines every message the manifest and background reference, in every locale', () => {
    const referenced = new Set([...wxtConfig.matchAll(/__MSG_(\w+)__/g)].map((m) => m[1] as string))
    referenced.add('contextMenuShowPanel')
    for (const key of referenced) expect(en[key], `en is missing ${key}`).toBeDefined()
    for (const locale of locales) {
      const messages = read(locale)
      expect(Object.keys(messages).sort(), locale).toEqual(Object.keys(en).sort())
      for (const [key, value] of Object.entries(messages)) {
        expect(value.message.trim().length, `${locale}.${key} is empty`).toBeGreaterThan(0)
      }
    }
  })

  it('keeps store limits: name unchanged and description at most 132 characters', () => {
    for (const locale of locales) {
      const messages = read(locale)
      expect(messages.extName?.message, locale).toBe('Userscript+')
      expect([...(messages.extDescription?.message ?? '')].length, locale).toBeLessThanOrEqual(132)
    }
  })
})
