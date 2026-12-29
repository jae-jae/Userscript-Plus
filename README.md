<p align="center"><img src="assets/logo/icon.svg" width="88" height="88" alt="Userscript+ logo"></p>

<h1 align="center">Userscript+</h1>

<p align="center">See every userscript available for the site you are on — and install one in a click.</p>

<p align="center"><b>English</b> · <a href="README-ZH.md">简体中文</a> · <a href="README-RU.md">Русский</a></p>

<p align="center"><img src="docs/media/userscript-plus-en.gif" width="960" alt="Userscript+ on github.com: a countdown ring shows 1,309 scripts, hovering opens the list, sorting, searching, opening details and installing a script"></p>

## Sponsors

<a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships"><img src="docs/media/byteful-banner.png" alt="Byteful — Ethical Residential, Mobile, ISP & Datacenter Proxies" width="100%"></a>

[Byteful](https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships) supplies ethical residential, mobile, ISP, and datacenter proxies, plus scraping and AI automation tools.

Use code `JAEJAE`: 10% off residential proxies. [Get your proxies now →](https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships)

## Why Userscript+

Most sites have userscripts that make them better, but you rarely know they exist. Userscript+ checks
script sources such as [Greasy Fork](https://greasyfork.org) for the site you are visiting and quietly
tells you how many scripts it found. When you are curious, the list is one hover — or one tap — away.

- **Quiet by default.** A small ring in the corner shows the number of scripts and counts down for a
  few seconds, then disappears. Rest the pointer on it to open the list; close the list and it stays
  gone until you reload.
- **Built for comparing.** One compact row per script: name, author, a one-line description, daily
  installs, total installs and last update, side by side. Click a row for the full description,
  version, license, ratings and links.
- **Signals that matter.** Mostly negative ratings and scripts that have not been updated for over a
  year are highlighted, so abandoned or disliked scripts stand out.
- **Find the right one fast.** Sort by clicking a column, search name, description and author, and
  filter by script language, minimum installs or how recently it was updated.
- **Accurate and complete.** The count matches the list, and the list pages through every script for
  the site, not only the first page.
- **Fast.** Requests start as the page starts loading, in parallel; the ring appears as soon as the
  first results arrive (the exact total fills in a moment later), and results are cached.
- **Works on phones.** On small screens the list opens as a bottom sheet with a grab handle, rows switch
  to a compact layout (name, description, then installs and last update), and tapping the ring opens it. See
  [On a phone](#on-a-phone) for setup.
- **Multiple script sources.** Results from every enabled source are merged and de-duplicated into
  one list, and each script's details show where it comes from. See [Script sources](#script-sources).
- **Fits any page.** Runs in an isolated Shadow DOM, works on sites with strict Content Security
  Policies, never lets your typing trigger the site's own shortcuts, and follows your light or dark
  theme.
- **8 languages.** English, 简体中文, 繁體中文, 日本語, Русский, Français, Türkçe and Italiano.

## Script sources

| Source                                | Content                 | Default | Notes                                                                     |
| ------------------------------------- | ----------------------- | ------- | ------------------------------------------------------------------------- |
| [Greasy Fork](https://greasyfork.org) | General userscripts     | On      | The largest public userscript library; exact per-site totals              |
| [Sleazy Fork](https://sleazyfork.org) | Adult (18+) userscripts | Off     | Turn it on in **Settings → Script sources**; asks for an 18+ confirmation |

Sources are plugins. Adding one (for example a site with a per-site JSON API) takes a small module —
see [`packages/sources/README.md`](packages/sources/README.md). OpenUserJS is not included because it
has no per-site API.

## Install

### Userscript

1. Install a userscript manager: [Tampermonkey](https://www.tampermonkey.net/),
   [Violentmonkey](https://violentmonkey.github.io/) or [ScriptCat](https://docs.scriptcat.org/).
2. Install **[Userscript+ from Greasy Fork](https://greasyfork.org/scripts/608380-userscript-show-site-all-userjs)**. Your manager will keep it up to date.

You can also install
[userscript-plus.user.js](https://github.com/jae-jae/Userscript-Plus/releases/latest/download/userscript-plus.user.js)
straight from the latest GitHub release.

### Browser extension

<p align="center"><img src="docs/media/userscript-plus-extension-en.png" width="880" alt="Userscript+ extension on github.com: the toolbar icon shows a 1.3K badge and the popup lists the scripts for the site"></p>

| Browser | Install                                                                                                                 |
| ------- | ----------------------------------------------------------------------------------------------------------------------- |
| Chrome  | [Chrome Web Store](https://chromewebstore.google.com/detail/userscript+/mdoknllmnonnnpkedlmpkhganepijdpm)               |
| Edge    | [Microsoft Edge Add-ons](https://microsoftedge.microsoft.com/addons/detail/userscript/aglcjkpdaanhpefahebgfnmlmhfdjkon) |
| Firefox | [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/userscript-plus-jae-jae/)                                    |

The extension also shows the count on its toolbar icon and opens the list from the toolbar.

You can also load a release package by hand: download it from the [latest release](https://github.com/jae-jae/Userscript-Plus/releases/latest), unzip it, and:

- **Chrome / Edge**: open `chrome://extensions` (or `edge://extensions`), turn on **Developer mode**,
  click **Load unpacked** and pick the unzipped folder.
- **Firefox**: open `about:debugging#/runtime/this-firefox`, click **Load Temporary Add-on…** and pick
  `manifest.json` in the unzipped folder.

### On a phone

- **Run userscripts on iPhone & iPad → [Tide Browser](https://tide.1team.top/)**: a free, ad-free
  native browser for iPhone and iPad (iOS 26+ / iPadOS 26+) with native userscript support
  (compatible with common `GM_*` / `GM.*` APIs) and **built-in Userscript+** ready to install and
  enable in one tap.
- **Android**: use a mobile browser that can run a userscript manager — for example **Firefox for
  Android** with the [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) or
  [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/) add-on — then install
  **[Userscript+ from Greasy Fork](https://greasyfork.org/scripts/608380-userscript-show-site-all-userjs)**
  as above. On Firefox for Android you can also install the extension directly from
  [Firefox Add-ons](https://addons.mozilla.org/firefox/addon/userscript-plus-jae-jae/), which lists
  it as compatible with Firefox for Android 142 or newer.

The interface is designed and tested at phone sizes.

## Using it

- **The ring**: appears in the bottom-right corner when scripts exist for the site, showing the logo
  and then the number of scripts. Rest the pointer on it or click it — on a phone, tap it — to open the
  list. While the first page is in, it may show an estimate such as `100+`.
- **Close** with × or `Esc` — Userscript+ stays out of the way until you reload the page. To open it
  again, use **Open Userscript+** in your userscript manager's menu.
- **Install**: hover a row and click the green **Install** button; your userscript manager takes over.
- **Keyboard**: `/` focuses the search box, `Esc` closes.
- **Hide on this site** (footer) turns Userscript+ off for the current domain; undo it from the menu
  command or **Settings → Hidden sites**.
- **Settings** (gear icon): theme, language, what happens on page load (countdown ring then hide, keep
  the ring visible, or show nothing and open from the menu), countdown length, ring corner, script
  sources, and hidden sites.

## Privacy

Userscript+ has no analytics and no tracking. The only network requests go to the public APIs of the
script sources you have enabled (Greasy Fork by default). Settings and caches stay in your browser.

## Development

Requires Node.js 22+ and pnpm.

```bash
pnpm install
pnpm --filter @usp/ui dev            # UI playground with sample data
pnpm --filter @usp/userscript build  # → apps/userscript/dist/userscript-plus.user.js
pnpm --filter @usp/extension build   # → apps/extension/.output/{chrome,edge,firefox}-mv3
pnpm --filter @usp/extension zip
pnpm lint && pnpm typecheck && pnpm test && pnpm e2e
```

| Path               | What it is                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------- |
| `packages/core`    | Shared types, settings, the per-site catalog, search / filter / sort, i18n               |
| `packages/sources` | Script sources (Greasy Fork, Sleazy Fork) — [how to add one](packages/sources/README.md) |
| `packages/ui`      | The interface (Preact + Signals, Shadow DOM)                                             |
| `apps/userscript`  | The userscript build (vite-plugin-monkey)                                                |
| `apps/extension`   | The browser extension for Chrome, Edge and Firefox (WXT, Manifest V3)                    |
| `assets/logo`      | The logo — [usage notes](assets/logo/README.md)                                          |

- **Translations** live in [`packages/core/src/i18n/locales/`](packages/core/src/i18n/locales/), with
  `en.ts` as the reference. `pnpm exec vitest run --project core` checks that every key is translated.
- **README animation**: `pnpm --filter @usp/userscript exec vite build --mode e2e && node apps/userscript/scripts/readme-media.mjs`
  re-records `docs/media/` from recorded data, so it always matches the current interface.

## License

[MIT](LICENSE)
