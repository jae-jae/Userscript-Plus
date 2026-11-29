# `@usp/sources` — Writing a Script Source Plugin

`@usp/sources` provides the built-in script source plugins for Userscript+ Next. Each source implements the `ScriptSource` contract from `@usp/core`.

## Why plugins are compile-time modules

Source plugins are bundled at build time rather than loaded dynamically from remote URLs:

1. **Manifest V3 & CSP compliance**: MV3 extensions forbid evaluating remotely hosted code (`eval`, `new Function`, remote `<script>`), and extension store policies require all executable logic to be auditable in the package.
2. **Static permission declarations**: Both the userscript (`@connect`) and the MV3 extension (`host_permissions`) derive allowed network hosts from each registered source's `connectHosts` at build time.
3. **Cross-runtime safety & bundle size**: Every plugin runs in browser pages, extension service workers, and Node tests with zero DOM dependencies and full TypeScript checking.

## The `ScriptSource` interface

Defined in `packages/core/src/types.ts`:

```ts
export interface ScriptSource {
  id: string
  name: string
  homepage: string
  nsfw: boolean
  defaultEnabled: boolean
  connectHosts: string[]
  list(domain: string, page: number, ctx: SourceContext): Promise<SourcePage>
  count?(domain: string, ctx: SourceContext): Promise<number | null>
  browseUrl(domain: string, locale: LocaleCode): string
}
```

- `id`: Stable lowercase identifier (e.g. `'greasyfork'`). Used to form global script keys (`${sourceId}:${id}`).
- `name` / `homepage`: Display name and public site URL.
- `nsfw` / `defaultEnabled`: Adult sources set `nsfw: true` and `defaultEnabled: false` so they stay hidden until enabled by the user.
- `connectHosts`: Deduplicated list of hostnames the source contacts (including API subdomains, site hosts, and count endpoints). Apps use this to generate userscript `@connect` headers and MV3 `host_permissions`.

## Implementing `list` and `count`

### `list(domain, page, ctx)`

- `page` is **1-based**; reject with an error if `!Number.isInteger(page) || page < 1`.
- For Greasy Fork family sources, keep the locale path segment (`/{locale}/scripts/by-site/...`) so script names/descriptions stay localized, and pass `filter_locale=0` so the API returns all scripts instead of filtering by the path locale (our UI performs script-locale filtering itself).
- Return `{ items, page, hasMore }`:
  - `items`: Normalized `UserScript[]` objects (`sourceId`, `id` as string, `installUrl`, `authors`, `ratings`, `createdAt`, `updatedAt`, etc.). Skip deleted or malformed entries rather than crashing.
  - `page`: The requested 1-based page number.
  - `hasMore`: `true` when another page may exist (for Greasy Fork's 100-item pages, `raw.length >= 100`), `false` otherwise.
- If the API returns an unexpected JSON shape (e.g. an object instead of an array), throw `new HttpError(message, url, 0)` from `@usp/core`.

### `count(domain, ctx)` (optional)

- Return the total number of scripts for `domain`, or `null` when unknown or unsupported.
- Cache expensive aggregate endpoints (such as `by-site.json`) in `ctx.cache` with a timestamp (`{ at, data }`), and fall back to stale cached data if a refresh fails on the network.

## Using `ctx` (`http`, `cache`, `signal`, `locale`)

`SourceContext` supplies everything a plugin needs without platform-specific globals:

- **`ctx.http.getJson(url, { signal: ctx.signal })`**: Always use `ctx.http` instead of global `fetch`. In the userscript build, `ctx.http` routes through `GM_xmlhttpRequest` to bypass page CORS and CSP restrictions.
- **`ctx.cache`**: A namespaced `KeyValueStore` (`get`, `set`, `delete`) scoped to your source so caches never collide with other sources or settings.
- **`ctx.signal`**: Pass to `ctx.http.getJson` so the catalog can abort stale requests when the user navigates or cancels.
- **`ctx.locale`**: Active `LocaleCode` (`'en'`, `'zh-CN'`, `'zh-TW'`, `'ja'`, `'ru'`, `'fr'`, `'tr'`, `'it'`).

Do **not** reference DOM APIs (`window`, `document`, `localStorage`), because plugins run inside extension service workers and Node test environments.

## Registering a new source

1. If the site uses the Greasy Fork API shape, call `createGreasyforkFamilySource(config)`; otherwise implement `ScriptSource` in a new file under `packages/sources/src/`.
2. Export the source instance and append it to `builtinSources` in `packages/sources/src/index.ts` in display order.
3. Add unit tests with recorded JSON fixtures in `packages/sources/test/`.
