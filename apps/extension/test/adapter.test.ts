import { HttpError } from '@usp/core'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fakeBrowser } from 'wxt/testing/fake-browser'

vi.mock('wxt/browser', () => ({
  browser: fakeBrowser,
}))

import { createContentAdapter, createPopupAdapter } from '../src/adapter'

describe('createContentAdapter', () => {
  beforeEach(() => {
    fakeBrowser.reset()
  })

  it('reports kind extension and delegates storage + uiLanguage', async () => {
    vi.spyOn(fakeBrowser.i18n, 'getUILanguage').mockReturnValue('zh-CN')
    const adapter = createContentAdapter()

    expect(adapter.kind).toBe('extension')
    expect(adapter.uiLanguage()).toBe('zh-CN')

    await adapter.storage.set('k1', { a: 1 })
    expect(await adapter.storage.get<{ a: number }>('k1')).toEqual({ a: 1 })
    await adapter.storage.delete('k1')
    expect(await adapter.storage.get('k1')).toBeUndefined()
  })

  it('resolves JSON when background returns ok: true', async () => {
    fakeBrowser.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
      if ((msg as { type?: string }).type === 'http:getJson') {
        sendResponse({ ok: true, data: { okPayload: 42 } })
        return true
      }
      return false
    })

    const adapter = createContentAdapter()
    const data = await adapter.http.getJson<{ okPayload: number }>(
      'https://api.greasyfork.org/en/scripts/by-site/github.com.json',
    )
    expect(data).toEqual({ okPayload: 42 })
  })

  it('maps background failure responses to HttpError with status and url', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/github.com.json'
    fakeBrowser.runtime.onMessage.addListener((_msg, _sender, sendResponse) => {
      sendResponse({ ok: false, status: 503, message: 'Service Unavailable' })
      return true
    })

    const adapter = createContentAdapter()
    await expect(adapter.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      message: 'Service Unavailable',
      url,
      status: 503,
    })
    await expect(adapter.http.getJson(url)).rejects.toBeInstanceOf(HttpError)
  })

  it('maps runtime.sendMessage errors or empty responses to HttpError with status 0', async () => {
    const url = 'https://greasyfork.org/scripts/by-site.json'
    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockRejectedValueOnce(new Error('Channel closed'))

    const adapter = createContentAdapter()
    await expect(adapter.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      message: 'Channel closed',
      url,
      status: 0,
    })

    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValueOnce(undefined)
    await expect(adapter.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      url,
      status: 0,
    })
  })

  it('rejects with AbortError when signal is already aborted or aborts in flight', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/github.com.json'
    const adapter = createContentAdapter()

    const preAborted = new AbortController()
    preAborted.abort()
    await expect(adapter.http.getJson(url, { signal: preAborted.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })

    let settle!: (value: unknown) => void
    vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          settle = resolve
        }),
    )

    const controller = new AbortController()
    const pending = adapter.http.getJson(url, { signal: controller.signal })
    controller.abort()

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    settle({ ok: true, data: [] })
  })

  it('sends tabs:open message from openUrl', () => {
    const spy = vi.spyOn(fakeBrowser.runtime, 'sendMessage').mockResolvedValue(undefined)
    const adapter = createContentAdapter()

    adapter.openUrl('https://greasyfork.org/scripts/1.user.js', { active: false })
    expect(spy).toHaveBeenCalledWith({
      type: 'tabs:open',
      url: 'https://greasyfork.org/scripts/1.user.js',
      active: false,
    })
  })
})

describe('createPopupAdapter', () => {
  beforeEach(() => {
    fakeBrowser.reset()
  })

  it('fetches JSON directly and maps HTTP / network / parse errors to HttpError', async () => {
    const url = 'https://api.greasyfork.org/en/scripts/by-site/github.com.json'

    const okFetch = vi.fn(async () => new Response(JSON.stringify([1, 2, 3]), { status: 200 }))
    const adapterOk = createPopupAdapter(undefined, okFetch as unknown as typeof fetch)
    expect(await adapterOk.http.getJson(url)).toEqual([1, 2, 3])

    const httpErrFetch = vi.fn(
      async () => new Response('Server Error', { status: 500, statusText: 'Server Error' }),
    )
    const adapter500 = createPopupAdapter(undefined, httpErrFetch as unknown as typeof fetch)
    await expect(adapter500.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      status: 500,
      url,
    })

    const netErrFetch = vi.fn(async () => {
      throw new Error('Offline')
    })
    const adapterNet = createPopupAdapter(undefined, netErrFetch as unknown as typeof fetch)
    await expect(adapterNet.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      status: 0,
      message: 'Offline',
      url,
    })

    const badJsonFetch = vi.fn(async () => new Response('<<<', { status: 200 }))
    const adapterBadJson = createPopupAdapter(undefined, badJsonFetch as unknown as typeof fetch)
    await expect(adapterBadJson.http.getJson(url)).rejects.toMatchObject({
      name: 'HttpError',
      status: 0,
      url,
    })
  })

  it('opens http(s) tabs directly via browser.tabs.create and ignores disallowed or malformed URLs', () => {
    const spy = vi.spyOn(fakeBrowser.tabs, 'create').mockResolvedValue({} as never)
    const adapter = createPopupAdapter()

    for (const disallowed of [
      'javascript:alert(1)',
      'data:text/html,<h1>hi</h1>',
      'file:///etc/passwd',
      'chrome://settings',
      'not a valid url',
    ]) {
      adapter.openUrl(disallowed)
    }
    expect(spy).not.toHaveBeenCalled()

    adapter.openUrl('https://github.com/jae-jae/Userscript-Plus')
    expect(spy).toHaveBeenCalledTimes(1)
    expect(spy).toHaveBeenCalledWith({
      url: 'https://github.com/jae-jae/Userscript-Plus',
      active: true,
    })
  })
})
