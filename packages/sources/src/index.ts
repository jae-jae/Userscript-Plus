/**
 * Built-in script sources. The exported names and signatures are part of the
 * frozen contract; the `sources` worker implements them.
 */
import type { ScriptSource } from '@usp/core'

export interface GreasyforkFamilyConfig {
  id: string
  name: string
  /** Public site, e.g. "https://greasyfork.org" (script pages, browse links). */
  siteBase: string
  /** JSON API, e.g. "https://api.greasyfork.org" (paginated by-site lists). */
  apiBase: string
  /** Domain -> count map, e.g. "https://greasyfork.org/scripts/by-site.json". */
  countUrl: string
  nsfw: boolean
  defaultEnabled: boolean
}

/** Greasy Fork and its sister sites share one API shape. */
export function createGreasyforkFamilySource(config: GreasyforkFamilyConfig): ScriptSource {
  const todo = (): never => {
    throw new Error(`@usp/sources: ${config.id} is not implemented yet`)
  }
  return {
    id: config.id,
    name: config.name,
    homepage: config.siteBase,
    nsfw: config.nsfw,
    defaultEnabled: config.defaultEnabled,
    connectHosts: [],
    list: todo,
    count: todo,
    browseUrl: todo,
  }
}

export const greasyfork: ScriptSource = createGreasyforkFamilySource({
  id: 'greasyfork',
  name: 'Greasy Fork',
  siteBase: 'https://greasyfork.org',
  apiBase: 'https://api.greasyfork.org',
  countUrl: 'https://greasyfork.org/scripts/by-site.json',
  nsfw: false,
  defaultEnabled: true,
})

export const sleazyfork: ScriptSource = createGreasyforkFamilySource({
  id: 'sleazyfork',
  name: 'Sleazy Fork',
  siteBase: 'https://sleazyfork.org',
  apiBase: 'https://api.sleazyfork.org',
  countUrl: 'https://sleazyfork.org/scripts/by-site.json',
  nsfw: true,
  defaultEnabled: false,
})

/** Every built-in source, in display order. Add new plugins here. */
export const builtinSources: readonly ScriptSource[] = [greasyfork, sleazyfork]
