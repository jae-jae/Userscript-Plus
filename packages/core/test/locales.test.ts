import { describe, expect, it } from 'vitest'
import { catalogs, en } from '../src/i18n/locales'
import { type LocaleCode, SUPPORTED_LOCALES } from '../src/types'

const PLURAL_SUFFIX_RE = /^(.+)_(zero|one|two|few|many|other)$/
const PLACEHOLDER_RE = /\{([^{}]+)\}/g

function extractPlaceholders(text: string): string[] {
  const matches = new Set<string>()
  for (const match of text.matchAll(PLACEHOLDER_RE)) {
    if (match[1] !== undefined) {
      matches.add(match[1])
    }
  }
  return [...matches].sort()
}

const enKeys = Object.keys(en) as Array<keyof typeof en>

const pluralFamilies = new Set<string>()
const nonPluralKeys: Array<keyof typeof en> = []

for (const key of enKeys) {
  const match = PLURAL_SUFFIX_RE.exec(key)
  if (match?.[1]) {
    pluralFamilies.add(match[1])
  } else {
    nonPluralKeys.push(key)
  }
}

const targetLocales = SUPPORTED_LOCALES.filter(
  (locale): locale is Exclude<LocaleCode, 'en'> => locale !== 'en',
)

describe('locale catalogs', () => {
  it('provides a catalog for every supported locale', () => {
    for (const locale of SUPPORTED_LOCALES) {
      expect(catalogs[locale]).toBeDefined()
    }
  })

  for (const locale of targetLocales) {
    const catalog = catalogs[locale] as Record<string, string | undefined>
    const requiredPluralCategories = new Intl.PluralRules(locale).resolvedOptions().pluralCategories

    describe(locale, () => {
      it('translates every non-plural key from English', () => {
        const missing = nonPluralKeys.filter((key) => catalog[key] === undefined)
        expect(missing).toEqual([])
      })

      it('provides all required plural categories for every plural family', () => {
        const missingPlurals: string[] = []
        for (const base of pluralFamilies) {
          for (const category of requiredPluralCategories) {
            const key = `${base}_${category}`
            if (catalog[key] === undefined) {
              missingPlurals.push(key)
            }
          }
        }
        expect(missingPlurals).toEqual([])
      })

      it('contains no unknown keys', () => {
        const validCategories = new Set<string>(requiredPluralCategories)
        const unknownKeys = Object.keys(catalog).filter((key) => {
          if (key in en) return false
          const match = PLURAL_SUFFIX_RE.exec(key)
          if (!match) return true
          const [, base, category] = match
          if (!base || !category) return true
          return !pluralFamilies.has(base) || !validCategories.has(category)
        })
        expect(unknownKeys).toEqual([])
      })

      it('has no empty strings', () => {
        const emptyKeys = Object.entries(catalog)
          .filter(([, value]) => typeof value !== 'string' || value.trim().length === 0)
          .map(([key]) => key)
        expect(emptyKeys).toEqual([])
      })

      it('preserves placeholders from English for every key', () => {
        for (const [key, value] of Object.entries(catalog)) {
          if (value === undefined) continue
          const enKey =
            key in en
              ? (key as keyof typeof en)
              : (`${PLURAL_SUFFIX_RE.exec(key)?.[1]}_other` as keyof typeof en)
          expect(extractPlaceholders(value), `placeholder mismatch on ${locale}:${key}`).toEqual(
            extractPlaceholders(en[enKey]),
          )
        }
      })

      it('keeps product and brand names untranslated', () => {
        expect(catalog['app.name']).toBe('Userscript+')
        expect(catalog['footer.github']).toBe('GitHub')
      })
    })
  }
})
