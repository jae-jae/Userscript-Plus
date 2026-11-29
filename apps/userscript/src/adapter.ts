import type { HttpRequestInit, PlatformAdapter } from '@usp/core'
import { HttpError } from '@usp/core'
import { GM_deleteValue, GM_getValue, GM_openInTab, GM_setValue, GM_xmlhttpRequest } from '$'

const REQUEST_TIMEOUT_MS = 20_000

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:'
  } catch {
    return false
  }
}

function createAbortError(): DOMException {
  return new DOMException('The operation was aborted.', 'AbortError')
}

function getJson<T = unknown>(url: string, init?: HttpRequestInit): Promise<T> {
  const signal = init?.signal
  if (signal?.aborted) {
    return Promise.reject(createAbortError())
  }

  return new Promise<T>((resolve, reject) => {
    let settled = false
    let handle: { abort(): void } | undefined

    const cleanup = () => {
      signal?.removeEventListener('abort', onAbort)
    }

    const onAbort = () => {
      if (settled) return
      settled = true
      cleanup()
      try {
        handle?.abort()
      } catch {
        // Ignore errors thrown while aborting an in-flight GM request.
      }
      reject(createAbortError())
    }

    signal?.addEventListener('abort', onAbort, { once: true })

    try {
      handle = GM_xmlhttpRequest<'text'>({
        method: 'GET',
        url,
        headers: init?.headers,
        timeout: REQUEST_TIMEOUT_MS,
        responseType: 'text',
        onload(res) {
          if (settled) return
          settled = true
          cleanup()

          if (res.status < 200 || res.status >= 300) {
            const statusText = res.statusText ? ` ${res.statusText}` : ''
            reject(new HttpError(`HTTP ${res.status}${statusText}`, url, res.status))
            return
          }

          const rawText =
            typeof res.responseText === 'string' && res.responseText.length > 0
              ? res.responseText
              : typeof res.response === 'string'
                ? res.response
                : ''

          try {
            resolve(JSON.parse(rawText) as T)
          } catch (err) {
            const msg = err instanceof Error ? err.message : 'Invalid JSON'
            reject(new HttpError(`Invalid JSON response: ${msg}`, url, 0))
          }
        },
        onerror(err) {
          if (settled) return
          settled = true
          cleanup()
          const msg = err?.error || err?.statusText || 'Network error'
          reject(new HttpError(msg, url, 0))
        },
        ontimeout() {
          if (settled) return
          settled = true
          cleanup()
          reject(new HttpError('Request timed out', url, 0))
        },
        onabort() {
          if (settled) return
          settled = true
          cleanup()
          reject(createAbortError())
        },
      })
    } catch (err) {
      if (settled) return
      settled = true
      cleanup()
      const msg = err instanceof Error ? err.message : 'Network error'
      reject(new HttpError(msg, url, 0))
    }
  })
}

/** Platform adapter backed by Greasemonkey / Tampermonkey / Violentmonkey APIs. */
export function createGmAdapter(): PlatformAdapter {
  return {
    kind: 'userscript',
    http: {
      getJson,
    },
    storage: {
      async get<T>(key: string): Promise<T | undefined> {
        return await Promise.resolve(GM_getValue<T | undefined>(key, undefined))
      },
      async set<T>(key: string, value: T): Promise<void> {
        await Promise.resolve(GM_setValue(key, value))
      },
      async delete(key: string): Promise<void> {
        await Promise.resolve(GM_deleteValue(key))
      },
    },
    openUrl(url: string, opts?: { active?: boolean }): void {
      if (!isSafeHttpUrl(url)) {
        console.warn('[Userscript+] blocked unsafe URL', url)
        return
      }
      GM_openInTab(url, { active: opts?.active ?? true, insert: true })
    },
    uiLanguage(): string {
      return navigator.language
    },
  }
}
