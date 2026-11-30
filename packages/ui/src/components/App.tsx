import { type Signal, signal } from '@preact/signals'
import type { AppServices } from '@usp/core'
import type { JSX } from 'preact'
import { useLayoutEffect, useRef } from 'preact/hooks'
import { prefersReducedMotion } from '../utils/format'
import { resolveTheme, type SystemThemeTracker } from '../utils/theme'
import { Badge } from './Badge'
import { Panel } from './Panel'
import { Toast } from './Toast'

export interface AppController {
  isOpen: Signal<boolean>
  isClosing: Signal<boolean>
  toastVisible: Signal<boolean>
  badgeUnlocked: Signal<boolean>
  view: Signal<'list' | 'settings'>
  open(): void
  close(restoreFocus?: boolean): void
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
  const toastVisible = signal(mode === 'page' && !initiallyOpen && notifyMode === 'toast')
  const badgeUnlocked = signal(mode === 'page' && (initiallyOpen || notifyMode !== 'silent'))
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
    toastVisible.value = false
    badgeUnlocked.value = true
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
    toastVisible,
    badgeUnlocked,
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

  const badgeRef = useRef<HTMLButtonElement>(null)
  const pendingFocusBadgeRef = useRef(false)

  const isOpen = controller.isOpen.value
  const isClosing = controller.isClosing.value
  const toastVisible = controller.toastVisible.value
  const badgeUnlocked = controller.badgeUnlocked.value

  useLayoutEffect(() => {
    if (!isOpen && pendingFocusBadgeRef.current) {
      pendingFocusBadgeRef.current = false
      badgeRef.current?.focus()
    }
  }, [isOpen])

  const handleClose = (restoreFocus = false) => {
    if (mode === 'popup') return
    if (restoreFocus) {
      pendingFocusBadgeRef.current = true
    }
    controller.close()
  }

  const handleCloseComplete = () => {
    controller.isClosing.value = false
    controller.isOpen.value = false
  }

  const handleHideSite = () => {
    const hosts = settings.disabledHosts
    const nextHosts = hosts.includes(services.domain) ? hosts : [...hosts, services.domain]
    controller.toastVisible.value = false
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

          {!isOpen && toastVisible && (
            <Toast
              services={services}
              onView={() => controller.open()}
              onDismiss={() => {
                controller.toastVisible.value = false
                controller.badgeUnlocked.value = true
              }}
            />
          )}

          {!isOpen && !toastVisible && badgeUnlocked && (
            <Badge services={services} badgeRef={badgeRef} onOpen={() => controller.open()} />
          )}
        </>
      )}
    </div>
  )
}
