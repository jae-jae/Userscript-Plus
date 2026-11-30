/**
 * Built-in script sources. The exported names and signatures are part of the
 * frozen contract; the `sources` worker implements them.
 */
import type { ScriptSource } from '@usp/core'
import { createGreasyforkFamilySource, type GreasyforkFamilyConfig } from './greasyfork'

export { createGreasyforkFamilySource, type GreasyforkFamilyConfig }

export const greasyfork: ScriptSource = createGreasyforkFamilySource({
  id: 'greasyfork',
  name: 'Greasy Fork',
  siteBase: 'https://greasyfork.org',
  apiBase: 'https://api.greasyfork.org',
  countUrl: 'https://api.greasyfork.org/scripts/by-site.json',
  nsfw: false,
  defaultEnabled: true,
})

const sleazyforkBase = createGreasyforkFamilySource({
  id: 'sleazyfork',
  name: 'Sleazy Fork',
  siteBase: 'https://sleazyfork.org',
  apiBase: 'https://api.sleazyfork.org',
  countUrl: 'https://sleazyfork.org/scripts/by-site.json',
  nsfw: true,
  defaultEnabled: false,
})

export const sleazyfork: ScriptSource = {
  ...sleazyforkBase,
  // Sleazy Fork's by-site.json returns unfiltered global counts (including non-NSFW Greasy Fork scripts),
  // which would inflate and double-count totals, so report unknown (null).
  count: async () => null,
}

/** Every built-in source, in display order. Add new plugins here. */
export const builtinSources: readonly ScriptSource[] = [greasyfork, sleazyfork]
