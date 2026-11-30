# Userscript+ logo

Four rounded tiles; the gaps between them form a "+", and one tile is green — the script you add for the
site you are on.

- `mark.svg` — the mark alone (graphite `#16181d`, green `#15803d`), 24-unit grid.
- `icon.svg` — the app icon: the mark at 66 % on a graphite tile (`rx` 22.5 %), green `#2fbf62`.

`apps/userscript/vite.config.ts` embeds `icon.svg` as the userscript `@icon`, and
`apps/extension/scripts/render-icons.mjs` renders it to `apps/extension/public/icon/{16,32,48,96,128}.png`.
The panel header draws the same geometry inline (`packages/ui/src/components/Icons.tsx`, `LogoIcon`).
