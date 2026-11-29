import { describe, expect, it } from 'vitest'
import { resolveDomain, resolveLocale } from '../src/index'

describe('resolveDomain', () => {
  it('extracts registrable domain from subdomains and multi-part TLDs', () => {
    expect(resolveDomain('gist.github.com')).toBe('github.com')
    expect(resolveDomain('a.b.c.example.org')).toBe('example.org')
    expect(resolveDomain('foo.bar.co.uk')).toBe('bar.co.uk')
    expect(resolveDomain('example.com')).toBe('example.com')
  })

  it('lowercases and strips a trailing dot', () => {
    expect(resolveDomain('GIST.GITHUB.COM.')).toBe('github.com')
    expect(resolveDomain('Foo.Bar.Co.Uk.')).toBe('bar.co.uk')
  })

  it('keeps private suffixes disabled', () => {
    expect(resolveDomain('foo.github.io')).toBe('github.io')
    expect(resolveDomain('myblog.blogspot.com')).toBe('blogspot.com')
  })

  it('returns null for IPv4 and IPv6 addresses', () => {
    expect(resolveDomain('127.0.0.1')).toBeNull()
    expect(resolveDomain('192.168.1.10')).toBeNull()
    expect(resolveDomain('[::1]')).toBeNull()
    expect(resolveDomain('::1')).toBeNull()
    expect(resolveDomain('[2001:db8::1]')).toBeNull()
    expect(resolveDomain('2001:db8::1')).toBeNull()
  })

  it('returns null for localhost, suffixless hosts, and empty input', () => {
    expect(resolveDomain('localhost')).toBeNull()
    expect(resolveDomain('LOCALHOST.')).toBeNull()
    expect(resolveDomain('sub.localhost')).toBeNull()
    expect(resolveDomain('intranet')).toBeNull()
    expect(resolveDomain('printer.local')).toBeNull()
    expect(resolveDomain('service.internal')).toBeNull()
    expect(resolveDomain('com')).toBeNull()
    expect(resolveDomain('co.uk')).toBeNull()
    expect(resolveDomain('')).toBeNull()
    expect(resolveDomain('   ')).toBeNull()
  })
})

describe('resolveLocale', () => {
  it('prefers explicit locale preference over uiLanguage', () => {
    expect(resolveLocale('ja', 'en-US')).toBe('ja')
    expect(resolveLocale('zh-TW', 'zh-CN')).toBe('zh-TW')
    expect(resolveLocale('en', 'fr-FR')).toBe('en')
  })

  it('maps Traditional Chinese variants to zh-TW', () => {
    expect(resolveLocale('auto', 'zh-TW')).toBe('zh-TW')
    expect(resolveLocale('auto', 'zh-HK')).toBe('zh-TW')
    expect(resolveLocale('auto', 'zh-MO')).toBe('zh-TW')
    expect(resolveLocale('auto', 'zh-Hant')).toBe('zh-TW')
    expect(resolveLocale('auto', 'zh-Hant-SG')).toBe('zh-TW')
    expect(resolveLocale('auto', 'zh_TW')).toBe('zh-TW')
  })

  it('maps other zh variants to zh-CN', () => {
    expect(resolveLocale('auto', 'zh')).toBe('zh-CN')
    expect(resolveLocale('auto', 'zh-CN')).toBe('zh-CN')
    expect(resolveLocale('auto', 'zh-Hans')).toBe('zh-CN')
    expect(resolveLocale('auto', 'zh-SG')).toBe('zh-CN')
  })

  it('matches primary subtags against supported locales and falls back to en', () => {
    expect(resolveLocale('auto', 'fr-CA')).toBe('fr')
    expect(resolveLocale('auto', 'ja-JP')).toBe('ja')
    expect(resolveLocale('auto', 'ru-RU')).toBe('ru')
    expect(resolveLocale('auto', 'tr-TR')).toBe('tr')
    expect(resolveLocale('auto', 'it-CH')).toBe('it')
    expect(resolveLocale('auto', 'en-GB')).toBe('en')
    expect(resolveLocale('auto', 'de-DE')).toBe('en')
    expect(resolveLocale('auto', '')).toBe('en')
  })
})
