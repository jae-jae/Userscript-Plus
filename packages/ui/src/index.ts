/**
 * @usp/ui public API (frozen signatures; the `ui` worker implements them).
 *
 * Apps call `await services.catalog.init()` first. In page mode they mount only
 * when the catalog total is > 0; popup mode always mounts and shows its own
 * empty / error states.
 */
import type { AppServices } from '@usp/core'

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

/**
 * Render into `root`. Styles go into root's root node (ShadowRoot or Document)
 * through adoptedStyleSheets, falling back to a <style> element.
 */
export function mountApp(
  root: ShadowRoot | HTMLElement,
  services: AppServices,
  options: MountOptions,
): MountedApp {
  throw new Error(
    `@usp/ui: mountApp(${root.nodeName}, ${services.domain}, ${options.mode}) is not implemented yet`,
  )
}
