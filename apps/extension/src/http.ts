import type { HttpRequestInit } from '@usp/core'
import type { HttpGetJsonResponse } from './messages'

export function parseHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export function createAbortError(reason?: unknown): Error {
  if (reason instanceof Error && reason.name === 'AbortError') return reason
  if (typeof DOMException !== 'undefined') {
    return new DOMException('The operation was aborted.', 'AbortError')
  }
  const err = new Error('The operation was aborted.')
  err.name = 'AbortError'
  return err
}

export async function requestJson(
  url: string,
  init?: HttpRequestInit,
  fetchFn: typeof fetch = globalThis.fetch,
): Promise<HttpGetJsonResponse> {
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
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : String(err),
    }
  }

  if (!response.ok) {
    return {
      ok: false,
      status: response.status,
      message: response.statusText || `HTTP ${response.status}`,
    }
  }

  try {
    return { ok: true, data: await response.json() }
  } catch (err) {
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : 'Invalid JSON response',
    }
  }
}
