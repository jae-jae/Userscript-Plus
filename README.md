<p align="center"><img src="assets/logo/icon.svg" width="88" height="88" alt="Userscript+ logo"></p>

# Userscript+

Find and install userscripts for the website you are visiting — from Greasy Fork and optional community sources, right inside a lightweight page panel or browser extension popup.

**English** · [简体中文](README-ZH.md) · [Русский](README-RU.md)

Userscript+ Next is a full rewrite of Userscript+ in TypeScript, Preact, and Signals, shipping as both a universal userscript and a Manifest V3 browser extension.

## What It Does

- **Per-site script discovery**: Automatically queries enabled sources for the current domain with accurate total counts and full pagination.
- **Non-intrusive notifications**: Shows a brief toast notification that collapses into a persistent corner badge you can reopen any time (with per-site hide support).
- **Search, sort & filters**: Instant search, 7 sort modes (relevance, daily installs, total installs, rating, recently updated, newest, name), and filters for script language, minimum installs, and update recency.
- **Dark mode**: Supports System, Light, and Dark themes.
- **Mobile-friendly**: Adapts into a responsive bottom sheet on narrow phone screens.
- **Works on strict-CSP sites**: Renders inside an isolated Shadow DOM with no iframes or `eval`.
- **8 UI languages**: English, 简体中文, 繁體中文, 日本語, Русский, Français, Türkçe, and Italiano.
- **Pluggable script sources**: Greasy Fork is enabled by default; Sleazy Fork is available as an opt-in source with an 18+ confirmation prompt.

## Install

### Userscript

1. Install a userscript manager such as [Tampermonkey](https://www.tampermonkey.net/), [Violentmonkey](https://violentmonkey.github.io/), or [ScriptCat](https://docs.scriptcat.org/).
2. Install the latest build directly:
   **[Install userscript-plus.user.js](https://github.com/jae-jae/Userscript-Plus/releases/latest/download/userscript-plus.user.js)**

### Browser Extension

1. Download the archive for **Chrome**, **Edge**, or **Firefox** from the [latest GitHub Release](https://github.com/jae-jae/Userscript-Plus/releases/latest) and extract it.
2. Load it in developer mode:
   - **Chrome / Edge**: Open `chrome://extensions` (or `edge://extensions`), enable **Developer mode**, and click **Load unpacked** on the extracted folder.
   - **Firefox**: Open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…**, and select `manifest.json` inside the extracted folder.
3. Official store listings (Chrome Web Store, Edge Add-ons, Firefox Add-ons) are coming soon.

### Userscript vs. Extension

| Feature                          | Userscript                  | Browser Extension                                |
| -------------------------------- | --------------------------- | ------------------------------------------------ |
| Setup                            | Needs only a script manager | Separate extension package (MV3)                 |
| Toolbar icon count & popup       | —                           | Shows script count on the icon and opens a popup |
| Page toast, corner badge & panel | Yes                         | Yes                                              |
| Strict-CSP bypass                | Via `GM_xmlhttpRequest`     | Via extension service worker                     |

## Usage

- **Corner badge**: Displays the number of available scripts for the current site; click it any time to reopen the panel.
- **Panel & script cards**: Browse scripts, expand descriptions or **Details** (creation date, size, support link, source page), filter by language/installs/recency, and click **Install** to hand off to your userscript manager.
- **Per-site hide**: Use **Hide on this site** in the panel footer to suppress notifications on a specific domain; re-enable it from the footer or **Settings → Hidden sites**.
- **Keyboard shortcuts**:
  - `/` — Focus the script search input
  - `Esc` — Close the open filter popover or dismiss the panel
- **Manager menu command**: Use **Open Userscript+** in your userscript manager's menu to open the panel even on sites where notifications are hidden or set to silent.
- **Settings** (gear icon in the panel header):
  - **Theme**: System, Light, or Dark
  - **Language**: Auto (browser) or any of the 8 built-in locales
  - **Notifications**: Toast, Badge only, or Silent, plus configurable toast duration (3–30 seconds)
  - **Badge corner**: Top left, Top right, Bottom left, or Bottom right
  - **Script sources**: Toggle sources on/off (with an 18+ confirmation dialog for NSFW sources)
  - **Hidden sites**: Manage and restore per-site hidden domains
  - **Reset**: Restore all settings to defaults

## Privacy

- **No tracking or analytics**: Userscript+ collects no telemetry.
- **Direct source requests only**: Network requests are sent exclusively to the public APIs of the script sources you have enabled.
- **Local storage only**: Preferences, hidden sites, and cached script metadata stay in your browser storage.

## Development

Requires **Node.js ≥ 22** and **pnpm**.

```bash
# Install workspace dependencies
pnpm install

# Launch the interactive UI playground with mock data
pnpm --filter @usp/ui dev

# Build the userscript
pnpm --filter @usp/userscript build

# Develop, build, or package the browser extension
pnpm --filter @usp/extension dev
pnpm --filter @usp/extension dev:firefox
pnpm --filter @usp/extension build
pnpm --filter @usp/extension zip

# Quality checks
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
```

### Repository Layout

- `packages/core` — Domain resolution, catalog state, query/filter/sort engine, i18n, settings, and storage contracts.
- `packages/sources` — Built-in script source plugins (`Greasy Fork` and `Sleazy Fork`).
- `packages/ui` — Preact + Signals interface, Shadow DOM stylesheets, and standalone UI playground.
- `apps/userscript` — Userscript entry point and build configuration (`vite-plugin-monkey`).
- `apps/extension` — Manifest V3 browser extension for Chrome, Edge, and Firefox (`wxt`).

## Adding a Script Source

Script sources are compile-time plugins implementing `ScriptSource`. See [`packages/sources/README.md`](packages/sources/README.md) for the full contract and step-by-step instructions.

## Version 2

The previous Vue 2 implementation is preserved on the [`v2`](https://github.com/jae-jae/Userscript-Plus/tree/v2) branch.

## Contributing Translations

Translation catalogs live in [`packages/core/src/i18n/locales/`](packages/core/src/i18n/locales/), with [`en.ts`](packages/core/src/i18n/locales/en.ts) as the source of truth. Run `pnpm exec vitest run --project core` to verify missing keys, plural forms, and placeholders.

## License

[MIT](LICENSE)
