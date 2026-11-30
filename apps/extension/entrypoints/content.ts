import { createAppServices, isDomainDisabled } from '@usp/core'
import { builtinSources } from '@usp/sources'
import { type MountedApp, mountApp } from '@usp/ui'
import { browser } from 'wxt/browser'
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root'
import { defineContentScript } from 'wxt/utils/define-content-script'
import { createContentAdapter } from '../src/adapter'
import { subscribeCatalogBadge } from '../src/badge'
import { isContentMessage, type RuntimeRequest } from '../src/messages'

const IS_E2E_BUILD = typeof __USP_E2E__ !== 'undefined' && __USP_E2E__

async function sendBadgeTotal(total: number, totalExact?: boolean): Promise<void> {
  const request: RuntimeRequest =
    totalExact === undefined ? { type: 'badge:set', total } : { type: 'badge:set', total, totalExact }
  await browser.runtime.sendMessage(request).catch(() => {})
}

/**
 * Resolves as soon as the page has a <body> (the parser creates it long before DOMContentLoaded on
 * heavy pages), so the UI can mount while the rest of the document is still loading.
 */
function whenDomReady(ctx: { onInvalidated: (cb: () => void) => void }): Promise<void> {
  if (document.body || document.readyState !== 'loading') {
    return Promise.resolve()
  }
  return new Promise((resolve) => {
    const done = () => {
      observer.disconnect()
      document.removeEventListener('DOMContentLoaded', done)
      resolve()
    }
    const observer = new MutationObserver(() => {
      if (document.body) done()
    })
    observer.observe(document, { childList: true, subtree: true })
    document.addEventListener('DOMContentLoaded', done, { once: true })
    ctx.onInvalidated(done)
  })
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_start',
  allFrames: false,

  async main(ctx) {
    if (window.top !== window.self) return

    const domReadyPromise = whenDomReady(ctx)
    let mounted: MountedApp | undefined
    let mountPromise: Promise<MountedApp> | undefined
    let pendingOpen = false
    let services: Awaited<ReturnType<typeof createAppServices>> = null
    let unsubscribeBadge: (() => void) | undefined

    const ensureMounted = (initiallyOpen: boolean): Promise<MountedApp> => {
      if (initiallyOpen) {
        pendingOpen = true
      }
      if (mounted) {
        if (pendingOpen) {
          mounted.open()
          pendingOpen = false
        }
        return Promise.resolve(mounted)
      }
      if (!services) {
        return Promise.reject(new Error('Services are not ready'))
      }
      if (!mountPromise) {
        const activeServices = services
        mountPromise = (async () => {
          await domReadyPromise
          if (ctx.isInvalid) {
            throw new Error('Content script context invalidated')
          }
          let createdApp: MountedApp | undefined
          const ui = await createShadowRootUi(ctx, {
            name: 'userscript-plus-root',
            position: 'inline',
            anchor: () => document.documentElement,
            inheritStyles: true,
            mode: IS_E2E_BUILD ? 'open' : 'closed',
            onMount: (container) => {
              const app = mountApp(container, activeServices, {
                mode: 'page',
                initiallyOpen: initiallyOpen || pendingOpen,
              })
              createdApp = app
              mounted = app
              return app
            },
            onRemove: (app) => {
              app?.destroy()
              if (mounted === app) {
                mounted = undefined
              }
            },
          })
          if (ctx.isInvalid) {
            throw new Error('Content script context invalidated')
          }
          ui.mount()
          if (!createdApp) {
            throw new Error('Failed to mount Userscript+ UI')
          }
          if (pendingOpen) {
            createdApp.open()
            pendingOpen = false
          }
          return createdApp
        })().catch((err) => {
          mountPromise = undefined
          throw err
        })
      }
      return mountPromise
    }

    const onMessage = (message: unknown) => {
      if (!isContentMessage(message)) return
      if (message.type !== 'panel:open') return
      pendingOpen = true
      if (mounted) {
        mounted.open()
        pendingOpen = false
        return
      }
      if (services && !isDomainDisabled(services.settings.value.value, services.domain)) {
        void ensureMounted(true)
          .then((app) => app.open())
          .catch((err) => console.warn('[Userscript+]', err))
      }
    }

    browser.runtime.onMessage.addListener(onMessage)
    ctx.onInvalidated(() => {
      browser.runtime.onMessage.removeListener(onMessage)
      unsubscribeBadge?.()
      unsubscribeBadge = undefined
      mounted?.destroy()
      mounted = undefined
    })

    try {
      const adapter = createContentAdapter()
      services = await createAppServices({
        adapter,
        sources: builtinSources,
        hostname: location.hostname,
      })

      if (ctx.isInvalid) return

      if (!services || isDomainDisabled(services.settings.value.value, services.domain)) {
        await sendBadgeTotal(0, true)
        return
      }

      const initPromise = services.catalog.init()
      if (pendingOpen) {
        void ensureMounted(true)
          .then((app) => app.open())
          .catch((err) => console.warn('[Userscript+]', err))
      }

      await initPromise
      if (ctx.isInvalid) return

      const badgeSub = subscribeCatalogBadge(
        services.catalog.state,
        ({ total, totalExact }) => sendBadgeTotal(total, totalExact),
        () => ctx.isInvalid,
      )
      unsubscribeBadge = badgeSub.unsubscribe
      await badgeSub.initialPromise

      if (ctx.isInvalid) return

      const state = services.catalog.state.value
      if ((state.total ?? state.items.length) > 0 || pendingOpen) {
        await domReadyPromise
        if (ctx.isInvalid) return
        const app = await ensureMounted(pendingOpen)
        if (pendingOpen) {
          app.open()
          pendingOpen = false
        }
      }
    } catch (err) {
      console.warn('[Userscript+]', err)
    }
  },
})
