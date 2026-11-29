import type { KeyValueStore } from './types'

/** In-memory KeyValueStore (tests, dev playground). Values are structured-cloned. */
export function memoryStore(initial?: Record<string, unknown>): KeyValueStore {
  const store = new Map<string, unknown>()
  if (initial) {
    for (const [key, value] of Object.entries(initial)) {
      store.set(key, structuredClone(value))
    }
  }

  return {
    async get<T>(key: string): Promise<T | undefined> {
      const value = store.get(key)
      return value === undefined ? undefined : (structuredClone(value) as T)
    },
    async set<T>(key: string, value: T): Promise<void> {
      store.set(key, structuredClone(value))
    },
    async delete(key: string): Promise<void> {
      store.delete(key)
    },
  }
}

/** Prefix every key, so sources and caches never collide. */
export function namespacedStore(store: KeyValueStore, prefix: string): KeyValueStore {
  const qualify = (key: string): string => `${prefix}:${key}`

  return {
    get<T>(key: string): Promise<T | undefined> {
      return store.get<T>(qualify(key))
    },
    set<T>(key: string, value: T): Promise<void> {
      return store.set<T>(qualify(key), value)
    },
    delete(key: string): Promise<void> {
      return store.delete(qualify(key))
    },
  }
}
