import { createAppServices, isDomainDisabled } from '@usp/core'
import { builtinSources } from '@usp/sources'
import { type MountedApp, mountApp } from '@usp/ui'
import { browser } from 'wxt/browser'
import { createShadowRootUi } from 'wxt/utils/content-script-ui/shadow-root'
import { defineContentScript } from 'wxt/utils/define-content-script'
import { createContentAdapter } from '../src/adapter'
import { isContentMessage, type RuntimeRequest } from '../src/messages'

const TEST_OPEN_SHADOW_KEY = '__usp_test_open_shadow'

async function sendBadgeTotal(total: number): Promise<void> {
  const request: RuntimeRequest = { type: 'badge:set', total }
  await browser.runtime.sendMessage(request).catch(() => {})
}

export default defineContentScript({
  matches: ['<all_urls>'],
  runAt: 'document_idle',
  allFrames: false,

  async main(ctx) {
    if (window.top !== window.self) return

    let mounted: MountedApp | undefined
    let mountPromise: Promise<MountedApp> | undefined
    let pendingOpen = false
    let services: Awaited<ReturnType<typeof createAppServices>> = null

    const ensureMounted = (initiallyOpen: boolean): Promise<MountedApp> => {
      if (mounted) return Promise.resolve(mounted)
      if (!services) {
        return Promise.reject(new Error('Services are not ready'))
      }
      if (!mountPromise) {
        const activeServices = services
        mountPromise = (async () => {
          const openShadow = (await activeServices.settings)
            ? (await browser.storage.local.get(TEST_OPEN_SHADOW_KEY))[TEST_OPEN_SHADOW_KEY] === true
            : false
          const ui = await createShadowRootUi(ctx, {
            name: 'userscript-plus-root',
            position: 'inline',
            anchor: () => document.documentElement,
            inheritStyles: true,
            mode: openShadow ? 'open' : 'closed',
            onMount: (container) => {
              const app = mountApp(container, activeServices, {
                mode: 'page',
                initiallyOpen: initiallyOpen || pendingOpen,
              })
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
          if (!mounted) {
            throw new Error('Failed to mount Userscript+ UI')
          }
          return mounted
        })()
      }
      return mountPromise
    }

    const onMessage = (message: unknown) => {
      if (!isContentMessage(message)) return
      if (message.type !== 'panel:open') return
      pendingOpen = true
      if (mounted) {
        mounted.open()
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
        await sendBadgeTotal(0)
        return
      }

      await services.catalog.init()
      if (ctx.isInvalid) return

      const state = services.catalog.state.value
      const total = state.total ?? state.items.length
      await sendBadgeTotal(total)

      if (ctx.isInvalid) return

      if (total > 0 || pendingOpen) {
        const app = await ensureMounted(pendingOpen)
        if (pendingOpen) {
          app.open()
        }
      }
    } catch (err) {
      console.warn('[Userscript+]', err)
    }
  },
})
