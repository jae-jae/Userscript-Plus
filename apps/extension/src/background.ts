import { HttpError } from '@usp/core'
import { builtinSources } from '@usp/sources'
import { type Browser, browser } from 'wxt/browser'
import { fetchJson } from './http'
import {
  type ContentMessage,
  type HttpGetJsonRequest,
  type HttpGetJsonResponse,
  isRuntimeRequest,
  type RuntimeRequest,
  type SimpleResponse,
} from './messages'

export const ALLOWED_CONNECT_HOSTS: ReadonlySet<string> = new Set(
  builtinSources.flatMap((source) => source.connectHosts),
)

export const CONTEXT_MENU_ID = 'usp-show-panel'
const BADGE_BG_COLOR = '#2563eb'
const BADGE_TEXT_COLOR = '#ffffff'

export interface BackgroundDeps {
  fetchFn?: typeof fetch
  allowedHosts?: ReadonlySet<string>
  action?: Pick<typeof browser.action, 'setBadgeText' | 'setBadgeBackgroundColor'> & {
    setBadgeTextColor?: typeof browser.action.setBadgeTextColor
  }
  tabs?: Pick<typeof browser.tabs, 'create'>
}

export function formatBadgeText(total: number): string {
  if (!Number.isFinite(total) || total <= 0) return ''
  const count = Math.floor(total)
  if (count <= 0) return ''
  if (count < 100) return String(count)
  if (count < 1000) return '99+'
  if (count < 1_000_000) {
    const tenths = Math.floor(count / 100)
    if (tenths < 100) {
      const value = (tenths / 10).toFixed(1).replace(/\.0$/, '')
      return `${value}K`
    }
    return `${Math.floor(count / 1000)}K`
  }
  const tenthsM = Math.floor(count / 100_000)
  if (tenthsM < 100) {
    const value = (tenthsM / 10).toFixed(1).replace(/\.0$/, '')
    return `${value}M`
  }
  const millions = Math.floor(count / 1_000_000)
  return millions >= 1000 ? '999M+' : `${millions}M`
}

export function isAllowedConnectUrl(
  rawUrl: string,
  allowedHosts: ReadonlySet<string> = ALLOWED_CONNECT_HOSTS,
): URL | null {
  try {
    const parsed = new URL(rawUrl)
    if (parsed.protocol !== 'https:') return null
    if (!allowedHosts.has(parsed.hostname)) return null
    return parsed
  } catch {
    return null
  }
}

export async function handleHttpGetJson(
  request: HttpGetJsonRequest,
  deps: Pick<BackgroundDeps, 'fetchFn' | 'allowedHosts'> = {},
): Promise<HttpGetJsonResponse> {
  const parsed = isAllowedConnectUrl(request.url, deps.allowedHosts ?? ALLOWED_CONNECT_HOSTS)
  if (!parsed) {
    return {
      ok: false,
      status: 403,
      message: `Disallowed host for URL: ${request.url}`,
    }
  }

  try {
    const data = await fetchJson(
      parsed.toString(),
      request.headers ? { headers: request.headers } : undefined,
      deps.fetchFn ?? globalThis.fetch,
    )
    return { ok: true, data }
  } catch (err) {
    if (err instanceof HttpError) {
      return { ok: false, status: err.status, message: err.message }
    }
    return {
      ok: false,
      status: 0,
      message: err instanceof Error ? err.message : String(err),
    }
  }
}

export async function handleRuntimeMessage(
  request: RuntimeRequest,
  sender: Browser.runtime.MessageSender,
  deps: BackgroundDeps = {},
): Promise<HttpGetJsonResponse | SimpleResponse> {
  switch (request.type) {
    case 'http:getJson':
      return handleHttpGetJson(request, deps)

    case 'tabs:open': {
      let parsed: URL
      try {
        parsed = new URL(request.url)
      } catch {
        return { ok: false, message: 'Invalid URL' }
      }
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
        return { ok: false, message: 'Unsupported URL protocol' }
      }
      const tabsApi = deps.tabs ?? browser.tabs
      await tabsApi.create({
        url: parsed.toString(),
        active: request.active ?? true,
        ...(sender.tab?.index !== undefined ? { index: sender.tab.index + 1 } : {}),
        ...(sender.tab?.windowId !== undefined ? { windowId: sender.tab.windowId } : {}),
      })
      return { ok: true }
    }

    case 'badge:set': {
      const tabId = sender.tab?.id
      if (tabId === undefined) {
        return { ok: true }
      }
      const actionApi = deps.action ?? browser.action
      const text = formatBadgeText(request.total)
      await actionApi.setBadgeText({ tabId, text })
      if (text) {
        await actionApi.setBadgeBackgroundColor({ tabId, color: BADGE_BG_COLOR })
        if (typeof actionApi.setBadgeTextColor === 'function') {
          await actionApi.setBadgeTextColor({ tabId, color: BADGE_TEXT_COLOR })
        }
      }
      return { ok: true }
    }
  }
}

function registerContextMenu(): void {
  if (!browser.contextMenus) return
  browser.contextMenus.removeAll(() => {
    void browser.runtime.lastError
    browser.contextMenus?.create(
      {
        id: CONTEXT_MENU_ID,
        title: 'Show Userscript+ panel',
        contexts: ['page'],
      },
      () => {
        void browser.runtime.lastError
      },
    )
  })
}

export function setupBackground(): void {
  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!isRuntimeRequest(message)) {
      return false
    }
    handleRuntimeMessage(message, sender).then(
      (response) => sendResponse(response),
      (err) =>
        sendResponse({
          ok: false,
          status: 0,
          message: err instanceof Error ? err.message : String(err),
        }),
    )
    return true
  })

  browser.tabs.onUpdated.addListener((tabId, changeInfo) => {
    if (changeInfo.status === 'loading') {
      void browser.action.setBadgeText({ tabId, text: '' }).catch(() => {})
    }
  })

  browser.runtime.onInstalled.addListener(() => {
    registerContextMenu()
  })

  browser.contextMenus?.onClicked.addListener((info, tab) => {
    if (info.menuItemId === CONTEXT_MENU_ID && tab?.id !== undefined) {
      const message: ContentMessage = { type: 'panel:open' }
      void browser.tabs.sendMessage(tab.id, message).catch(() => {})
    }
  })
}
