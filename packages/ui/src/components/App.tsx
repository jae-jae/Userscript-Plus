import { type Signal, signal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { prefersReducedMotion } from '../utils/format'
import { resolveTheme, type SystemThemeTracker } from '../utils/theme'
import { CountdownRing } from './CountdownRing'
import { Panel } from './Panel'

export interface AppController {
  isOpen: Signal<boolean>
  isClosing: Signal<boolean>
  ringVisible: Signal<boolean>
  view: Signal<'list' | 'settings'>
  open(): void
  close(): void
  toggle(): void
}

export function createAppController(
  services: AppServices,
  mode: 'page' | 'popup',
  initiallyOpen: boolean,
): AppController {
  const notifyMode = services.settings.value.value.notify.mode

  const isOpen = signal(mode === 'popup' ? true : initiallyOpen)
  const isClosing = signal(false)
  const ringVisible = signal(mode === 'page' && !initiallyOpen && notifyMode !== 'silent')
  const view = signal<'list' | 'settings'>('list')

  const canAnimate = () =>
    typeof Element !== 'undefined' &&
    typeof Element.prototype.animate === 'function' &&
    !prefersReducedMotion()

  const open = () => {
    if (mode === 'popup') {
      isOpen.value = true
      return
    }
    isClosing.value = false
    ringVisible.value = false
    isOpen.value = true
  }

  const close = () => {
    if (mode === 'popup') return
    if (!isOpen.value) return
    if (canAnimate()) {
      isClosing.value = true
    } else {
      isClosing.value = false
      isOpen.value = false
      ringVisible.value = services.settings.value.value.notify.mode === 'badge'
    }
  }

  const toggle = () => {
    if (mode === 'popup') return
    if (isOpen.value && !isClosing.value) {
      close()
    } else {
      open()
    }
  }

  return {
    isOpen,
    isClosing,
    ringVisible,
    view,
    open,
    close,
    toggle,
  }
}

interface AppProps {
  services: AppServices
  mode: 'page' | 'popup'
  controller: AppController
  themeTracker: SystemThemeTracker
}

export function App({ services, mode, controller, themeTracker }: AppProps): JSX.Element {
  const settings = services.settings.value.value
  const systemDark = themeTracker.isDark.value
  const resolved = resolveTheme(settings.theme, systemDark)

  const ringRef = useRef<HTMLButtonElement>(null)
  const pendingFocusRingRef = useRef(false)

  const isOpen = controller.isOpen.value
  const isClosing = controller.isClosing.value
  const ringVisible = controller.ringVisible.value

  useLayoutEffect(() => {
    if (!isOpen && pendingFocusRingRef.current) {
      pendingFocusRingRef.current = false
      ringRef.current?.focus()
    }
  }, [isOpen])

  const handleClose = (restoreFocus = false) => {
    if (mode === 'popup') return
    if (restoreFocus && settings.notify.mode === 'badge') {
      pendingFocusRingRef.current = true
    }
    controller.close()
  }

  const handleCloseComplete = () => {
    controller.isClosing.value = false
    controller.isOpen.value = false
    controller.ringVisible.value = services.settings.value.value.notify.mode === 'badge'
  }

  const handleHideSite = () => {
    const hosts = settings.disabledHosts
    const nextHosts = hosts.includes(services.domain) ? hosts : [...hosts, services.domain]
    controller.ringVisible.value = false
    controller.isClosing.value = false
    controller.isOpen.value = false
    void services.settings.update({ disabledHosts: nextHosts })
  }

  const hiddenInPageMode = mode === 'page' && settings.disabledHosts.includes(services.domain)

  return (
    <div class="usp-root" data-mode={mode} data-theme={settings.theme} data-resolved-theme={resolved}>
      {mode === 'popup' && (
        <Panel
          services={services}
          mode="popup"
          view={controller.view}
          onClose={() => {}}
          onHideSite={handleHideSite}
        />
      )}

      {mode === 'page' && !hiddenInPageMode && (
        <>
          {isOpen && (
            <Panel
              services={services}
              mode="page"
              view={controller.view}
              closing={isClosing}
              onClose={() => handleClose(true)}
              onCloseComplete={handleCloseComplete}
              onHideSite={handleHideSite}
            />
          )}

          {!isOpen && ringVisible && (
            <CountdownRing
              services={services}
              ringRef={ringRef}
              onOpen={() => controller.open()}
              onDismiss={() => {
                controller.ringVisible.value = false
              }}
            />
          )}
        </>
      )}
    </div>
  )
}
