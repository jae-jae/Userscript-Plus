/**
 * @usp/ui public API (frozen signatures; the `ui` worker implements them).
 *
 * Apps call `await services.catalog.init()` first. In page mode they mount only
 * when the catalog total is > 0; popup mode always mounts and shows its own
 * empty / error states.
 */
import type { AppServices } from '@usp/core'
import { h, render } from 'preact'
import { App, createAppController } from './components/App'
import resetCss from './styles/reset.css?inline'
import tokensCss from './styles/tokens.css?inline'
import uiCss from './styles/ui.css?inline'
import { createSystemThemeTracker } from './utils/theme'

export interface MountOptions {
  /**
   * page: floating UI inside a web page (toast -> corner badge -> panel), honoring settings.notify.
   * popup: the panel fills the container (extension toolbar popup); no toast or badge.
   */
  mode: 'page' | 'popup'
  /** Page mode: open the panel right away (e.g. from a menu command). */
  initiallyOpen?: boolean
}

export interface MountedApp {
  open(): void
  close(): void
  toggle(): void
  destroy(): void
}

const COMBINED_CSS = `${resetCss}\n${tokensCss}\n${uiCss}`

function injectStyles(root: ShadowRoot | HTMLElement, css: string): () => void {
  const rootNode = root.getRootNode() as ShadowRoot | Document | Node

  if (
    rootNode &&
    'adoptedStyleSheets' in rootNode &&
    Array.isArray((rootNode as ShadowRoot | Document).adoptedStyleSheets) &&
    typeof CSSStyleSheet === 'function'
  ) {
    try {
      const target = rootNode as ShadowRoot | Document
      const sheet = new CSSStyleSheet()
      if (typeof sheet.replaceSync === 'function') {
        sheet.replaceSync(css)
        target.adoptedStyleSheets = [...target.adoptedStyleSheets, sheet]
        return () => {
          target.adoptedStyleSheets = target.adoptedStyleSheets.filter((s) => s !== sheet)
        }
      }
    } catch {
      // Fall back to <style> element when constructable stylesheets are unsupported
    }
  }

  const doc = root.ownerDocument ?? document
  const styleEl = doc.createElement('style')
  styleEl.setAttribute('data-usp-styles', '')
  styleEl.textContent = css

  if (rootNode === root || (typeof ShadowRoot !== 'undefined' && rootNode instanceof ShadowRoot)) {
    root.appendChild(styleEl)
  } else if ('head' in rootNode && rootNode.head) {
    rootNode.head.appendChild(styleEl)
  } else if ('documentElement' in rootNode && rootNode.documentElement) {
    rootNode.documentElement.appendChild(styleEl)
  } else {
    root.appendChild(styleEl)
  }

  return () => {
    styleEl.remove()
  }
}

/**
 * Render into `root`. Styles go into root's root node (ShadowRoot or Document)
 * through adoptedStyleSheets, falling back to a <style> element.
 */
export function mountApp(
  root: ShadowRoot | HTMLElement,
  services: AppServices,
  options: MountOptions,
): MountedApp {
  const removeStyles = injectStyles(root, COMBINED_CSS)
  const themeTracker = createSystemThemeTracker()
  const controller = createAppController(services, options.mode, Boolean(options.initiallyOpen))

  const doc = root.ownerDocument ?? document
  const container = doc.createElement('div')
  container.setAttribute('data-usp-mount', '')
  if (options.mode === 'popup') {
    container.style.width = '100%'
    container.style.height = '100%'
  }
  root.appendChild(container)

  const stopKeyPropagation = (event: KeyboardEvent) => {
    event.stopPropagation()
  }
  container.addEventListener('keydown', stopKeyPropagation)
  container.addEventListener('keypress', stopKeyPropagation)
  container.addEventListener('keyup', stopKeyPropagation)

  render(
    h(App, {
      services,
      mode: options.mode,
      controller,
      themeTracker,
    }),
    container,
  )

  let destroyed = false

  return {
    open() {
      if (destroyed) return
      controller.open()
    },
    close() {
      if (destroyed) return
      controller.close()
    },
    toggle() {
      if (destroyed) return
      controller.toggle()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      container.removeEventListener('keydown', stopKeyPropagation)
      container.removeEventListener('keypress', stopKeyPropagation)
      container.removeEventListener('keyup', stopKeyPropagation)
      render(null, container)
      container.remove()
      removeStyles()
      themeTracker.destroy()
    },
  }
}
