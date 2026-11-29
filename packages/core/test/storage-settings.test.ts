import { describe, expect, it } from 'vitest'
import {
  createSettingsStore,
  DEFAULT_SETTINGS,
  isDomainDisabled,
  isSourceEnabled,
  type KeyValueStore,
  memoryStore,
  namespacedStore,
  type ScriptSource,
} from '../src/index'

const makeSource = (id: string, defaultEnabled: boolean): ScriptSource => ({
  id,
  name: id,
  homepage: 'https://example.com',
  nsfw: false,
  defaultEnabled,
  connectHosts: [],
  list: async () => ({ items: [], page: 1, hasMore: false }),
  browseUrl: () => 'https://example.com',
})

describe('memoryStore and namespacedStore', () => {
  it('clones initial, stored, and retrieved values', async () => {
    const original = { nested: { count: 1 } }
    const store = memoryStore({ item: original })
    original.nested.count = 99

    const loaded = await store.get<{ nested: { count: number } }>('item')
    expect(loaded).toEqual({ nested: { count: 1 } })
    if (loaded) loaded.nested.count = 42

    const loadedAgain = await store.get<{ nested: { count: number } }>('item')
    expect(loadedAgain).toEqual({ nested: { count: 1 } })

    const toSet = { arr: [1, 2] }
    await store.set('arrKey', toSet)
    toSet.arr.push(3)
    expect(await store.get('arrKey')).toEqual({ arr: [1, 2] })

    await store.delete('arrKey')
    expect(await store.get('arrKey')).toBeUndefined()
  })

  it('namespaces keys with prefix:', async () => {
    const backing = memoryStore()
    const ns = namespacedStore(backing, 'usp:source:gf')
    await ns.set('count', 12)
    expect(await backing.get('usp:source:gf:count')).toBe(12)
    expect(await ns.get('count')).toBe(12)
    await ns.delete('count')
    expect(await backing.get('usp:source:gf:count')).toBeUndefined()
  })
})

describe('createSettingsStore', () => {
  it('loads defaults when storage is empty or throws', async () => {
    const emptyStore = createSettingsStore(memoryStore())
    await emptyStore.ready
    expect(emptyStore.value.value).toEqual(DEFAULT_SETTINGS)

    const throwingStorage: KeyValueStore = {
      get: async () => {
        throw new Error('storage read failed')
      },
      set: async () => {},
      delete: async () => {},
    }
    const errStore = createSettingsStore(throwingStorage)
    await expect(errStore.ready).resolves.toBeUndefined()
    expect(errStore.value.value).toEqual(DEFAULT_SETTINGS)
  })

  it('merges persisted settings, validates fields, and drops unknown keys', async () => {
    const backing = memoryStore({
      'usp:settings': {
        unknownTop: 'ignore-me',
        enabledSources: { greasyfork: false, sleazyfork: 'not-a-bool' },
        sort: { key: 'invalid-key', dir: 'asc', extra: 1 },
        filters: { locales: ['ja', 'en'], minTotalInstalls: -5, updatedWithinDays: 30 },
        theme: 'dark',
        language: 'xx-INVALID',
        notify: { mode: 'badge', toastSeconds: Number.NaN },
        badge: { corner: 'tl', offsetY: 'bad' },
        disabledHosts: ['example.com', 123],
      },
    })

    const settings = createSettingsStore(namespacedStore(backing, 'usp'))
    await settings.ready

    expect(settings.value.value).toEqual({
      enabledSources: { greasyfork: false },
      sort: { key: 'daily', dir: 'asc' },
      filters: { locales: ['ja', 'en'], minTotalInstalls: 0, updatedWithinDays: 30 },
      theme: 'dark',
      language: 'auto',
      notify: { mode: 'badge', toastSeconds: 6 },
      badge: { corner: 'tl', offsetY: 24 },
      disabledHosts: [],
    })
  })

  it('updates signal synchronously, persists, and resets', async () => {
    const backing = memoryStore()
    const store = createSettingsStore(namespacedStore(backing, 'usp'))
    await store.ready

    const updatePromise = store.update({
      theme: 'light',
      sort: { key: 'rating', dir: 'asc' },
      disabledHosts: ['github.com'],
    })

    // Signal updates synchronously before await resolves
    expect(store.value.value.theme).toBe('light')
    expect(store.value.value.sort).toEqual({ key: 'rating', dir: 'asc' })
    await updatePromise

    const persisted = await backing.get('usp:settings')
    expect(persisted).toMatchObject({
      theme: 'light',
      sort: { key: 'rating', dir: 'asc' },
      disabledHosts: ['github.com'],
    })

    await store.reset()
    expect(store.value.value).toEqual(DEFAULT_SETTINGS)
    expect(await backing.get('usp:settings')).toEqual(DEFAULT_SETTINGS)
  })
})

describe('isSourceEnabled and isDomainDisabled', () => {
  it('checks enabledSources with source.defaultEnabled fallback and disabledHosts', () => {
    const gf = makeSource('greasyfork', true)
    const sf = makeSource('sleazyfork', false)

    const settings = {
      ...DEFAULT_SETTINGS,
      enabledSources: { greasyfork: false },
      disabledHosts: ['github.com'],
    }

    expect(isSourceEnabled(settings, gf)).toBe(false)
    expect(isSourceEnabled(settings, sf)).toBe(false)
    expect(isSourceEnabled(DEFAULT_SETTINGS, gf)).toBe(true)
    expect(isSourceEnabled(DEFAULT_SETTINGS, sf)).toBe(false)

    expect(isDomainDisabled(settings, 'github.com')).toBe(true)
    expect(isDomainDisabled(settings, 'example.com')).toBe(false)
  })
})
