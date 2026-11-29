import { HttpError, type HttpRequestInit } from '@usp/core'

export function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error && reason.name === 'AbortError') return reason
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError')
  }
  const err = new Error('The operation was aborted.')
  err.name = 'AbortError'
  return err
}

export async function fetchJson<T = unknown>(
  url: string,
  init?: HttpRequestInit,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<T> {
  if (init?.signal?.aborted) {
    throw createAbortError(init.signal.reason)
  }

  let response: Response
  try {
    response = await fetchFn(url, {
      signal: init?.signal,
      headers: {
        Accept: 'application/json',
        ...init?.headers,
      },
    })
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      throw err
    }
    throw new HttpError(err instanceof Error ? err.message : String(err), url, 0)
  }

  if (!response.ok) {
    throw new HttpError(response.statusText || `HTTP ${response.status}`, url, response.status)
  }

  try {
    return (await response.json()) as T
  } catch (err) {
    throw new HttpError(err instanceof Error ? err.message : 'Invalid JSON response', url, 0)
  }
}
