import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser } from 'wxt/testing/fake-browser'

vi.mock('wxt/browser', () => ({
  browser: fakeBrowser,
}))

import {
  ALLOWED_CONNECT_HOSTS,
  createRuntimeMessageListener,
  formatBadgeText,
  handleHttpGetJson,
  handleRuntimeMessage,
  isAllowedConnectUrl,
  setupBackground,
} from '../src/background'
import { isRuntimeRequest } from '../src/messages'

describe('formatBadgeText', () => {
  it('formats zero, negative, and non-finite numbers as empty string', () => {
    expect(formatBadgeText(0)).toBe('')
    expect(formatBadgeText(-3)).toBe('')
    expect(formatBadgeText(Number.NaN)).toBe('')
    expect(formatBadgeText(Number.POSITIVE_INFINITY)).toBe('')
  })

  it('formats 1..99 as exact integer text', () => {
    expect(formatBadgeText(1)).toBe('1')
    expect(formatBadgeText(7)).toBe('7')
    expect(formatBadgeText(99)).toBe('99')
  })

  it('formats 100..999 as 99+', () => {
    expect(formatBadgeText(100)).toBe('99+')
    expect(formatBadgeText(450)).toBe('99+')
    expect(formatBadgeText(999)).toBe('99+')
  })

  it('formats thousands and millions compactly', () => {
    expect(formatBadgeText(1000)).toBe('1K')
    expect(formatBadgeText(1300)).toBe('1.3K')
    expect(formatBadgeText(9999)).toBe('9.9K')
    expect(formatBadgeText(10_000)).toBe('10K')
    expect(formatBadgeText(250_000)).toBe('250K')
    expect(formatBadgeText(1_000_000)).toBe('1M')
    expect(formatBadgeText(1_300_000)).toBe('1.3M')
  })

  it('formats estimate counts with + and keeps length <= 4 characters', () => {
    expect(formatBadgeText(0, false)).toBe('')
    expect(formatBadgeText(-5, false)).toBe('')
    expect(formatBadgeText(Number.NaN, false)).toBe('')

    const cases: Array<[number, string]> = [
      [1, '1+'],
      [7, '7+'],
      [99, '99+'],
      [100, '100+'],
      [450, '450+'],
      [999, '999+'],
      [1000, '1K+'],
      [1300, '1K+'],
      [9999, '9K+'],
      [10_000, '10K+'],
      [99_999, '99K+'],
      [100_000, '99K+'],
      [250_000, '99K+'],
      [1_000_000, '1M+'],
      [1_300_000, '1M+'],
      [12_000_000, '12M+'],
      [150_000_000, '99M+'],
    ]

    for (const [value, expected] of cases) {
      const text = formatBadgeText(value, false)
      expect(text).toBe(expected)
      expect(text.length).toBeLessThanOrEqual(4)
    }
  })
})

describe('isAllowedConnectUrl', () => {
  it('allows https URLs for builtin source connectHosts', () => {
    for (const host of ALLOWED_CONNECT_HOSTS) {
      expect(isAllowedConnectUrl(`https://${host}/en/scripts/by-site/github.com.json`)).not.toBeNull()
    }
  })

  it('rejects non-https, unknown hosts, and malformed URLs', () => {
    expect(isAllowedConnectUrl('http://api.greasyfork.org/en/scripts.json')).toBeNull()
    expect(isAllowedConnectUrl('https://evil.example.com/scripts.json')).toBeNull()
    expect(isAllowedConnectUrl('https://sub.api.greasyfork.org/scripts.json')).toBeNull()
    expect(isAllowedConnectUrl('javascript:alert(1)')).toBeNull()
    expect(isAllowedConnectUrl('not a url')).toBeNull()
  })
})

describe('handleHttpGetJson', () => {
  it('fetches and returns parsed JSON for an allowed host', async () => {
    const fetchFn = vi.fn(async () => new Response(JSON.stringify([{ id: 1 }]), { status: 200 }))
    const res = await handleHttpGetJson(
      { type: 'http:getJson', url: 'https://api.greasyfork.org/en/scripts/by-site/github.com.json' },
      { fetchFn },
    )

    expect(fetchFn).toHaveBeenCalledTimes(1)
    expect(res).toEqual({ ok: true, data: [{ id: 1 }] })
  })

  it('rejects disallowed hosts without calling fetch', async () => {
    const fetchFn = vi.fn()
    const res = await handleHttpGetJson(
      { type: 'http:getJson', url: 'https://untrusted.example.com/data.json' },
      { fetchFn },
    )

    expect(fetchFn).not.toHaveBeenCalled()
    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(403)
    }
  })

  it('maps non-2xx HTTP responses to ok: false with status', async () => {
    const fetchFn = vi.fn(async () => new Response('Not Found', { status: 404, statusText: 'Not Found' }))
    const res = await handleHttpGetJson(
      { type: 'http:getJson', url: 'https://greasyfork.org/scripts/by-site.json' },
      { fetchFn },
    )

    expect(res).toEqual({
      ok: false,
      status: 404,
      message: 'Not Found',
    })
  })

  it('maps network errors to ok: false with status 0', async () => {
    const fetchFn = vi.fn(async () => {
      throw new TypeError('Failed to fetch')
    })
    const res = await handleHttpGetJson(
      { type: 'http:getJson', url: 'https://api.greasyfork.org/en/scripts/by-site/github.com.json' },
      { fetchFn },
    )

    expect(res).toEqual({
      ok: false,
      status: 0,
      message: 'Failed to fetch',
    })
  })

  it('maps invalid JSON responses to ok: false with status 0', async () => {
    const fetchFn = vi.fn(async () => new Response('not-json', { status: 200 }))
    const res = await handleHttpGetJson(
      { type: 'http:getJson', url: 'https://api.greasyfork.org/en/scripts/by-site/github.com.json' },
      { fetchFn },
    )

    expect(res.ok).toBe(false)
    if (!res.ok) {
      expect(res.status).toBe(0)
    }
  })
})

describe('isRuntimeRequest', () => {
  it('accepts valid runtime requests', () => {
    expect(isRuntimeRequest({ type: 'http:getJson', url: 'https://api.greasyfork.org/a.json' })).toBe(true)
    expect(
      isRuntimeRequest({
        type: 'http:getJson',
        url: 'https://api.greasyfork.org/a.json',
        headers: { Accept: 'application/json' },
      }),
    ).toBe(true)
    expect(isRuntimeRequest({ type: 'tabs:open', url: 'https://greasyfork.org' })).toBe(true)
    expect(isRuntimeRequest({ type: 'tabs:open', url: 'https://greasyfork.org', active: false })).toBe(true)
    expect(isRuntimeRequest({ type: 'badge:set', total: 0 })).toBe(true)
    expect(isRuntimeRequest({ type: 'badge:set', total: 42 })).toBe(true)
    expect(isRuntimeRequest({ type: 'badge:set', total: 100, totalExact: false })).toBe(true)
    expect(isRuntimeRequest({ type: 'badge:set', total: 1300, totalExact: true })).toBe(true)
  })

  it('rejects malformed payloads and invalid field types', () => {
    expect(isRuntimeRequest(null)).toBe(false)
    expect(isRuntimeRequest(['http:getJson'])).toBe(false)
    expect(isRuntimeRequest({ type: 'unknown' })).toBe(false)
    expect(isRuntimeRequest({ type: 'http:getJson', url: 123 })).toBe(false)
    expect(isRuntimeRequest({ type: 'http:getJson', url: 'https://a.test', headers: { x: 1 } })).toBe(false)
    expect(isRuntimeRequest({ type: 'http:getJson', url: 'https://a.test', headers: ['x'] })).toBe(false)
    expect(isRuntimeRequest({ type: 'tabs:open', url: null })).toBe(false)
    expect(isRuntimeRequest({ type: 'tabs:open', url: 'https://a.test', active: 'true' })).toBe(false)
    expect(isRuntimeRequest({ type: 'badge:set', total: -1 })).toBe(false)
    expect(isRuntimeRequest({ type: 'badge:set', total: Number.NaN })).toBe(false)
    expect(isRuntimeRequest({ type: 'badge:set', total: Number.POSITIVE_INFINITY })).toBe(false)
    expect(isRuntimeRequest({ type: 'badge:set', total: '10' })).toBe(false)
    expect(isRuntimeRequest({ type: 'badge:set', total: 100, totalExact: 'false' })).toBe(false)
  })
})

describe('handleRuntimeMessage & background listeners', () => {
  beforeEach(() => {
    fakeBrowser.reset()
  })

  it('rejects messages when sender.id does not match browser.runtime.id', async () => {
    const create = vi.fn(async () => ({}) as never)
    const unauthorized = await handleRuntimeMessage(
      { type: 'tabs:open', url: 'https://greasyfork.org/scripts/1.user.js', active: true },
      { id: 'other-extension-id', tab: { id: 10, index: 3, windowId: 1 } as never },
      { tabs: { create } as never },
    )
    expect(unauthorized).toEqual({ ok: false, message: 'Unauthorized sender' })
    expect(create).not.toHaveBeenCalled()

    const listener = createRuntimeMessageListener({ tabs: { create } as never })
    const sendResponse = vi.fn()

    expect(
      listener(
        { type: 'tabs:open', url: 'https://greasyfork.org/' },
        { id: 'other-extension-id' },
        sendResponse,
      ),
    ).toBe(false)
    expect(listener({ type: 'tabs:open', url: 'https://greasyfork.org/' }, {}, sendResponse)).toBe(false)
    expect(sendResponse).not.toHaveBeenCalled()

    expect(
      listener(
        { type: 'tabs:open', url: 'https://greasyfork.org/' },
        { id: fakeBrowser.runtime.id },
        sendResponse,
      ),
    ).toBe(true)
    await vi.waitFor(() => {
      expect(sendResponse).toHaveBeenCalledWith({ ok: true })
    })
  })

  it('opens http(s) tabs next to the sender tab and rejects non-http(s) URLs', async () => {
    const create = vi.fn(async () => ({}) as never)
    const sender = { id: fakeBrowser.runtime.id, tab: { id: 10, index: 3, windowId: 1 } as never }

    for (const badUrl of [
      'javascript:alert(1)',
      'data:text/html,hi',
      'file:///etc/passwd',
      'chrome://settings',
      'not a url',
    ]) {
      const rejected = await handleRuntimeMessage({ type: 'tabs:open', url: badUrl, active: true }, sender, {
        tabs: { create } as never,
      })
      expect(rejected).toEqual({ ok: false, message: 'Disallowed or invalid URL' })
    }
    expect(create).not.toHaveBeenCalled()

    const res = await handleRuntimeMessage(
      { type: 'tabs:open', url: 'https://greasyfork.org/scripts/1.user.js', active: true },
      sender,
      { tabs: { create } as never },
    )

    expect(res).toEqual({ ok: true })
    expect(create).toHaveBeenCalledWith({
      url: 'https://greasyfork.org/scripts/1.user.js',
      active: true,
      index: 4,
      windowId: 1,
    })
  })

  it('sets and clears action badge text and clears on tab navigation', async () => {
    const setBadgeText = vi.fn(async () => {})
    const setBadgeBackgroundColor = vi.fn(async () => {})
    const setBadgeTextColor = vi.fn(async () => {})
    const sender = { id: fakeBrowser.runtime.id, tab: { id: 42 } as never }

    await handleRuntimeMessage({ type: 'badge:set', total: 1300 }, sender, {
      action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor },
    })

    expect(setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '1.3K' })
    expect(setBadgeBackgroundColor).toHaveBeenCalledWith({ tabId: 42, color: '#2563eb' })
    expect(setBadgeTextColor).toHaveBeenCalledWith({ tabId: 42, color: '#ffffff' })

    setBadgeText.mockClear()
    await handleRuntimeMessage({ type: 'badge:set', total: 100, totalExact: false }, sender, {
      action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor },
    })
    expect(setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '100+' })

    setBadgeText.mockClear()
    await handleRuntimeMessage({ type: 'badge:set', total: 1300, totalExact: false }, sender, {
      action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor },
    })
    expect(setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '1K+' })

    setBadgeText.mockClear()
    await handleRuntimeMessage({ type: 'badge:set', total: 0 }, sender, {
      action: { setBadgeText, setBadgeBackgroundColor, setBadgeTextColor },
    })
    expect(setBadgeText).toHaveBeenCalledWith({ tabId: 42, text: '' })
  })

  it('clears badge when fakeBrowser tabs.onUpdated fires loading', async () => {
    const badgeSpy = vi.spyOn(fakeBrowser.action, 'setBadgeText')
    vi.spyOn(fakeBrowser.contextMenus.onClicked, 'addListener').mockImplementation(() => {})
    setupBackground()

    await fakeBrowser.tabs.onUpdated.trigger(7, { status: 'loading' }, { id: 7 } as never)
    expect(badgeSpy).toHaveBeenCalledWith({ tabId: 7, text: '' })
  })
})
