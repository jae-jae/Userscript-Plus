import { type Browser, browser } from 'wxt/browser'
import { ALLOWED_CONNECT_HOSTS } from './connect-hosts'
import { parseHttpUrl, requestJson } from './http'
import {
  type ContentMessage,
  type HttpGetJsonRequest,
  type HttpGetJsonResponse,
  isRuntimeRequest,
  type RuntimeRequest,
  type SimpleResponse,
} from './messages'

export { ALLOWED_CONNECT_HOSTS }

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

export function formatBadgeText(total: number, exact = true): string {
  if (!Number.isFinite(total) || total <= 0) return ''
  const count = Math.floor(total)
  if (count <= 0) return ''

  if (!exact) {
    if (count < 1000) return `${count}+`
    if (count < 1_000_000) {
      const thousands = Math.floor(count / 1000)
      return thousands >= 100 ? '99K+' : `${thousands}K+`
    }
    const millions = Math.floor(count / 1_000_000)
    return millions >= 100 ? '99M+' : `${millions}M+`
  }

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

  return requestJson(
    parsed.toString(),
    request.headers ? { headers: request.headers } : undefined,
    deps.fetchFn ?? globalThis.fetch,
  )
}

export async function handleRuntimeMessage(
  request: RuntimeRequest,
  sender: Browser.runtime.MessageSender,
  deps: BackgroundDeps = {},
): Promise<HttpGetJsonResponse | SimpleResponse> {
  if (sender.id !== browser.runtime.id) {
    return { ok: false, message: 'Unauthorized sender' }
  }

  switch (request.type) {
    case 'http:getJson':
      return handleHttpGetJson(request, deps)

    case 'tabs:open': {
      const parsed = parseHttpUrl(request.url)
      if (!parsed) {
        return { ok: false, message: 'Disallowed or invalid URL' }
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
      const text = formatBadgeText(request.total, request.totalExact !== false)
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
        title: browser.i18n.getMessage('contextMenuShowPanel') || 'Show Userscript+ panel',
        contexts: ['page'],
      },
      () => {
        void browser.runtime.lastError
      },
    )
  })
}

export function createRuntimeMessageListener(
  deps: BackgroundDeps = {},
): (
  message: unknown,
  sender: Browser.runtime.MessageSender,
  sendResponse: (response: unknown) => void,
) => boolean {
  return (message, sender, sendResponse) => {
    if (sender.id !== browser.runtime.id || !isRuntimeRequest(message)) {
      return false
    }
    handleRuntimeMessage(message, sender, deps).then(
      (response) => sendResponse(response),
      (err) =>
        sendResponse({
          ok: false,
          status: 0,
          message: err instanceof Error ? err.message : String(err),
        }),
    )
    return true
  }
}

export function setupBackground(): void {
  browser.runtime.onMessage.addListener(createRuntimeMessageListener())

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
