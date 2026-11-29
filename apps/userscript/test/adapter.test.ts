import { HttpError } from '@usp/core'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

vi.mock('$', () => ({
  GM_xmlhttpRequest: (...args: unknown[]) =>
    (globalThis as unknown as { GM_xmlhttpRequest: (...a: unknown[]) => unknown }).GM_xmlhttpRequest(...args),
  GM_getValue: (...args: unknown[]) =>
    (globalThis as unknown as { GM_getValue: (...a: unknown[]) => unknown }).GM_getValue(...args),
  GM_setValue: (...args: unknown[]) =>
    (globalThis as unknown as { GM_setValue: (...a: unknown[]) => unknown }).GM_setValue(...args),
  GM_deleteValue: (...args: unknown[]) =>
    (globalThis as unknown as { GM_deleteValue: (...a: unknown[]) => unknown }).GM_deleteValue(...args),
  GM_openInTab: (...args: unknown[]) =>
    (globalThis as unknown as { GM_openInTab: (...a: unknown[]) => unknown }).GM_openInTab(...args),
}))

import { createGmAdapter } from '../src/adapter'

interface MockXhrDetails {
  method?: string
  url: string
  headers?: Record<string, string>
  timeout?: number
  responseType?: string
  onload?: (res: { status: number; statusText: string; responseText: string; response: string }) => void
  onerror?: (err: { error?: string; statusText?: string }) => void
  ontimeout?: () => void
  onabort?: () => void
}

describe('createGmAdapter', () => {
  beforeEach(() => {
    vi.stubGlobal('GM_xmlhttpRequest', vi.fn())
    vi.stubGlobal('GM_getValue', vi.fn())
    vi.stubGlobal('GM_setValue', vi.fn())
    vi.stubGlobal('GM_deleteValue', vi.fn())
    vi.stubGlobal('GM_openInTab', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('sets kind to userscript and reads navigator.language', () => {
    const adapter = createGmAdapter()
    expect(adapter.kind).toBe('userscript')
    expect(adapter.uiLanguage()).toBe(navigator.language)
  })

  describe('http.getJson', () => {
    it('fetches and parses JSON on 2xx response', async () => {
      const captured: MockXhrDetails[] = []
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        captured.push(details)
        queueMicrotask(() => {
          details.onload?.({
            status: 200,
            statusText: 'OK',
            responseText: JSON.stringify({ ok: true, count: 3 }),
            response: '',
          })
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      const result = await adapter.http.getJson<{ ok: boolean; count: number }>(
        'https://api.greasyfork.org/test.json',
        { headers: { Accept: 'application/json' } },
      )

      expect(result).toEqual({ ok: true, count: 3 })
      expect(captured).toHaveLength(1)
      expect(captured[0]).toMatchObject({
        method: 'GET',
        url: 'https://api.greasyfork.org/test.json',
        headers: { Accept: 'application/json' },
        timeout: 20_000,
        responseType: 'text',
      })
    })

    it('rejects with HttpError including status on non-2xx response', async () => {
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        queueMicrotask(() => {
          details.onload?.({
            status: 404,
            statusText: 'Not Found',
            responseText: '{"error":"missing"}',
            response: '',
          })
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      const url = 'https://api.greasyfork.org/missing.json'
      const promise = adapter.http.getJson(url)

      await expect(promise).rejects.toBeInstanceOf(HttpError)
      await expect(promise).rejects.toMatchObject({
        status: 404,
        url,
      })
    })

    it('rejects with HttpError(status 0) on JSON parse failure', async () => {
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        queueMicrotask(() => {
          details.onload?.({
            status: 200,
            statusText: 'OK',
            responseText: '{invalid json',
            response: '',
          })
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      const url = 'https://api.greasyfork.org/bad-json'
      const promise = adapter.http.getJson(url)

      await expect(promise).rejects.toBeInstanceOf(HttpError)
      await expect(promise).rejects.toMatchObject({
        status: 0,
        url,
      })
    })

    it('rejects with HttpError(status 0) on network error', async () => {
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        queueMicrotask(() => {
          details.onerror?.({ error: 'Connection refused', statusText: '' })
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      const url = 'https://api.greasyfork.org/offline'
      const promise = adapter.http.getJson(url)

      await expect(promise).rejects.toBeInstanceOf(HttpError)
      await expect(promise).rejects.toMatchObject({
        status: 0,
        url,
      })
    })

    it('rejects with HttpError(status 0) on timeout', async () => {
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        queueMicrotask(() => {
          details.ontimeout?.()
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      const url = 'https://api.greasyfork.org/slow'
      const promise = adapter.http.getJson(url)

      await expect(promise).rejects.toBeInstanceOf(HttpError)
      await expect(promise).rejects.toMatchObject({
        status: 0,
        url,
      })
    })

    it('calls handle.abort() and rejects with AbortError when signal aborts in-flight', async () => {
      const abortFn = vi.fn()
      vi.stubGlobal('GM_xmlhttpRequest', () => ({ abort: abortFn }))

      const controller = new AbortController()
      const adapter = createGmAdapter()
      const promise = adapter.http.getJson('https://api.greasyfork.org/aborted', {
        signal: controller.signal,
      })

      controller.abort()

      await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
      expect(abortFn).toHaveBeenCalledTimes(1)
    })

    it('rejects immediately with AbortError if signal is already aborted', async () => {
      const xhrSpy = vi.fn()
      vi.stubGlobal('GM_xmlhttpRequest', xhrSpy)

      const controller = new AbortController()
      controller.abort()

      const adapter = createGmAdapter()
      const promise = adapter.http.getJson('https://api.greasyfork.org/pre-aborted', {
        signal: controller.signal,
      })

      await expect(promise).rejects.toMatchObject({ name: 'AbortError' })
      expect(xhrSpy).not.toHaveBeenCalled()
    })

    it('rejects with AbortError when GM invokes onabort', async () => {
      vi.stubGlobal('GM_xmlhttpRequest', (details: MockXhrDetails) => {
        queueMicrotask(() => {
          details.onabort?.()
        })
        return { abort: vi.fn() }
      })

      const adapter = createGmAdapter()
      await expect(adapter.http.getJson('https://api.greasyfork.org/gm-abort')).rejects.toMatchObject({
        name: 'AbortError',
      })
    })
  })

  describe('storage', () => {
    it('supports get, set, and delete round-trip', async () => {
      const store = new Map<string, unknown>()
      vi.stubGlobal('GM_getValue', (key: string, defaultValue?: unknown) =>
        store.has(key) ? store.get(key) : defaultValue,
      )
      vi.stubGlobal('GM_setValue', (key: string, value: unknown) => {
        store.set(key, value)
      })
      vi.stubGlobal('GM_deleteValue', (key: string) => {
        store.delete(key)
      })

      const adapter = createGmAdapter()
      expect(await adapter.storage.get('missing')).toBeUndefined()

      await adapter.storage.set('usp:settings', { theme: 'dark', disabledHosts: ['example.com'] })
      expect(await adapter.storage.get('usp:settings')).toEqual({
        theme: 'dark',
        disabledHosts: ['example.com'],
      })

      await adapter.storage.delete('usp:settings')
      expect(await adapter.storage.get('usp:settings')).toBeUndefined()
    })
  })

  describe('openUrl', () => {
    it('defaults active to true and sets insert to true', () => {
      const openSpy = vi.fn()
      vi.stubGlobal('GM_openInTab', openSpy)

      const adapter = createGmAdapter()
      adapter.openUrl('https://greasyfork.org/scripts/1.user.js')

      expect(openSpy).toHaveBeenCalledWith('https://greasyfork.org/scripts/1.user.js', {
        active: true,
        insert: true,
      })
    })

    it('passes active: false when requested', () => {
      const openSpy = vi.fn()
      vi.stubGlobal('GM_openInTab', openSpy)

      const adapter = createGmAdapter()
      adapter.openUrl('https://greasyfork.org/scripts/1.user.js', { active: false })

      expect(openSpy).toHaveBeenCalledWith('https://greasyfork.org/scripts/1.user.js', {
        active: false,
        insert: true,
      })
    })

    it.each([
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'file:///etc/passwd',
      'not a valid url',
      '',
    ])('blocks unsafe or malformed URL: %s', (unsafeUrl) => {
      const openSpy = vi.fn()
      const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
      vi.stubGlobal('GM_openInTab', openSpy)

      const adapter = createGmAdapter()
      adapter.openUrl(unsafeUrl)

      expect(openSpy).not.toHaveBeenCalled()
      expect(warnSpy).toHaveBeenCalledWith('[Userscript+] blocked unsafe URL', unsafeUrl)
      warnSpy.mockRestore()
    })
  })
})
