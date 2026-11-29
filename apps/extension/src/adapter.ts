import {
  type HttpClient,
  HttpError,
  type HttpRequestInit,
  type KeyValueStore,
  type PlatformAdapter,
} from '@usp/core'
import { browser } from 'wxt/browser'
import { createAbortError, parseHttpUrl, requestJson } from './http'
import type { HttpGetJsonResponse, RuntimeRequest } from './messages'

export function createBrowserStorage(area = browser.storage.local): KeyValueStore {
  return {
    async get<T>(key: string): Promise<T | undefined> {
      const result = await area.get(key)
      return result[key] as T | undefined
    },
    async set<T>(key: string, value: T): Promise<void> {
      await area.set({ [key]: value })
    },
    async delete(key: string): Promise<void> {
      await area.remove(key)
    },
  }
}

function createSharedFields(
  storage: KeyValueStore,
): Pick<PlatformAdapter, 'kind' | 'storage' | 'uiLanguage'> {
  return {
    kind: 'extension',
    storage,
    uiLanguage(): string {
      return browser.i18n.getUILanguage() || 'en'
    },
  }
}

function unwrapJsonResponse<T>(url: string, response: HttpGetJsonResponse | undefined): T {
  if (!response) {
    throw new HttpError('No response from background script', url, 0)
  }
  if (!response.ok) {
    throw new HttpError(response.message, url, response.status)
  }
  return response.data as T
}

export function createContentAdapter(storage: KeyValueStore = createBrowserStorage()): PlatformAdapter {
  const http: HttpClient = {
    async getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T> {
      const signal = init?.signal
      if (signal?.aborted) {
        throw createAbortError(signal.reason)
      }

      const request: RuntimeRequest = {
        type: 'http:getJson',
        url,
        ...(init?.headers ? { headers: init.headers } : {}),
      }
      const requestPromise = browser.runtime.sendMessage(request) as Promise<HttpGetJsonResponse | undefined>

      const response = await new Promise<HttpGetJsonResponse | undefined>((resolve, reject) => {
        let settled = false
        const onAbort = () => {
          if (settled) return
          settled = true
          reject(createAbortError(signal?.reason))
        }

        signal?.addEventListener('abort', onAbort, { once: true })

        requestPromise.then(
          (res) => {
            if (settled) return
            settled = true
            signal?.removeEventListener('abort', onAbort)
            resolve(res)
          },
          (err) => {
            if (settled) return
            settled = true
            signal?.removeEventListener('abort', onAbort)
            reject(new HttpError(err instanceof Error ? err.message : String(err), url, 0))
          },
        )
      })

      return unwrapJsonResponse<T>(url, response)
    },
  }

  return {
    ...createSharedFields(storage),
    http,
    openUrl(url: string, opts?: { active?: boolean }): void {
      const request: RuntimeRequest = {
        type: 'tabs:open',
        url,
        active: opts?.active ?? true,
      }
      void browser.runtime.sendMessage(request).catch(() => {})
    },
  }
}

export function createPopupAdapter(
  storage: KeyValueStore = createBrowserStorage(),
  fetchFn: typeof fetch = globalThis.fetch,
): PlatformAdapter {
  return {
    ...createSharedFields(storage),
    http: {
      async getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T> {
        const response = await requestJson(url, init, fetchFn)
        return unwrapJsonResponse<T>(url, response)
      },
    },
    openUrl(url: string, opts?: { active?: boolean }): void {
      const parsed = parseHttpUrl(url)
      if (!parsed) return
      void browser.tabs
        .create({
          url: parsed.toString(),
          active: opts?.active ?? true,
        })
        .catch(() => {})
    },
  }
}
