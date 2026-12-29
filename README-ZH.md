<p align="center"><img src="assets/logo/icon.svg" width="88" height="88" alt="Userscript+ logo"></p>

<h1 align="center">Userscript+</h1>

<p align="center">看看你正在浏览的网站有哪些用户脚本，一键安装。</p>

<p align="center"><a href="README.md">English</a> · <b>简体中文</b> · <a href="README-RU.md">Русский</a></p>

<p align="center"><img src="docs/media/userscript-plus-zh-CN.gif" width="960" alt="Userscript+ 在 github.com 上：倒计时圆环显示 1,309 个脚本，悬停打开列表，排序、搜索、展开详情并安装脚本"></p>

## 赞助商

<a href="https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships"><img src="docs/media/byteful-banner.png" alt="Byteful — 合规住宅、移动、ISP 与数据中心代理" width="100%"></a>

[Byteful](https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships) 提供合规的住宅、移动、ISP 和数据中心代理，以及网页抓取和 AI 自动化工具。

使用优惠码 `JAEJAE`：住宅代理享 9 折优惠。[立即获取代理 →](https://byteful.com/?utm_source=github&utm_medium=github-sponsor&utm_campaign=jaejae_github_sponsorships)

## 为什么用 Userscript+

很多网站都有能让它更好用的用户脚本，只是你通常不知道它们存在。Userscript+ 会在
[Greasy Fork](https://greasyfork.org) 等脚本来源中查找你正在浏览的网站有哪些脚本，并安静地告诉你数量；
想看的时候，鼠标移过去（手机上点一下）就能打开列表。

- **默认不打扰。** 右下角出现一个小圆环，显示脚本数量并倒计时几秒，然后自动消失。鼠标停在上面就会打开列表；
  关掉列表后，直到刷新网页都不会再出现。
- **方便比较。** 每个脚本一行：名称、作者、一行描述、日安装、总安装、最近更新，横向对齐一目了然。
  点开一行可以看到完整描述、版本、许可证、评分和相关链接。
- **突出关键信号。** 好评率偏低、超过一年没有更新的脚本会被标出来，被冷落或已经没人维护的脚本一眼可见。
- **快速找到合适的。** 点列头即可排序，支持按名称、描述、作者搜索，还可以按脚本语言、最低安装量、
  更新时间筛选。
- **数量准确，列表完整。** 显示的数量和列表一致，并且会翻页加载该网站的全部脚本，而不只是第一页。
- **快。** 网页一开始加载就并行发出请求；第一批结果一到，圆环就会出现（准确总数稍后补上），结果会被缓存。
- **支持手机。** 小屏幕上列表以带拖动条的底部抽屉打开，每行改为紧凑排版（名称、描述，再下一行是安装量和更新时间），
  点一下圆环即可打开。安装方法见 [在手机上使用](#在手机上使用)。
- **多数据源。** 所有已启用来源的结果合并成一个列表并自动去重，详情里会标出脚本来自哪个来源。
  支持的来源见 [数据源](#数据源)。
- **适配任何网页。** 运行在独立的 Shadow DOM 中，在内容安全策略（CSP）严格的网站上也能工作；
  在 Userscript+ 里打字不会触发网站自己的快捷键；跟随浅色 / 深色主题。
- **8 种界面语言。** English、简体中文、繁體中文、日本語、Русский、Français、Türkçe、Italiano。

## 数据源

| 来源                                  | 内容                | 默认 | 说明                                                |
| ------------------------------------- | ------------------- | ---- | --------------------------------------------------- |
| [Greasy Fork](https://greasyfork.org) | 通用用户脚本        | 开启 | 最大的公开用户脚本库，提供各网站的准确脚本总数      |
| [Sleazy Fork](https://sleazyfork.org) | 成人（18+）用户脚本 | 关闭 | 在 **设置 → 脚本源** 中开启，开启时需确认已满 18 岁 |

数据源采用插件结构，新增一个来源（例如提供按网站查询接口的站点）只需写一个小模块，
见 [`packages/sources/README.md`](packages/sources/README.md)。OpenUserJS 没有按网站查询的接口，暂未支持。

## 安装

### 用户脚本

1. 先安装用户脚本管理器：[Tampermonkey](https://www.tampermonkey.net/)、
   [Violentmonkey](https://violentmonkey.github.io/) 或 [ScriptCat（脚本猫）](https://docs.scriptcat.org/)。
2. 从 **[Greasy Fork 安装 Userscript+](https://greasyfork.org/scripts/608380-userscript-show-site-all-userjs)**，之后管理器会自动更新。

也可以直接从 GitHub 最新发布安装
[userscript-plus.user.js](https://github.com/jae-jae/Userscript-Plus/releases/latest/download/userscript-plus.user.js)。

### 浏览器扩展

<p align="center"><img src="docs/media/userscript-plus-extension-zh-CN.png" width="880" alt="Userscript+ 扩展在 github.com 上：工具栏图标显示 1.3K 角标，弹窗列出该网站的脚本"></p>

| 浏览器  | 安装                                                                                                                   |
| ------- | ---------------------------------------------------------------------------------------------------------------------- |
| Chrome  | [Chrome 应用商店](https://chromewebstore.google.com/detail/userscript+/mdoknllmnonnnpkedlmpkhganepijdpm)               |
| Edge    | [Microsoft Edge 加载项](https://microsoftedge.microsoft.com/addons/detail/userscript/aglcjkpdaanhpefahebgfnmlmhfdjkon) |
| Firefox | [Firefox 附加组件](https://addons.mozilla.org/firefox/addon/userscript-plus-jae-jae/)                                  |

扩展版还会在工具栏图标上显示脚本数量，并可以从工具栏打开列表。

也可以手动加载发布包：从 [最新发布](https://github.com/jae-jae/Userscript-Plus/releases/latest) 下载并解压后：

- **Chrome / Edge**：打开 `chrome://extensions`（或 `edge://extensions`），开启**开发者模式**，
  点击**加载已解压的扩展程序**，选择解压后的文件夹。
- **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击**临时载入附加组件…**，
  选择解压文件夹中的 `manifest.json`。

### 在手机上使用

- **在 iPhone / iPad 上运行油猴脚本 → [潮汐浏览器](https://tide.1team.top/zh/)**：面向 iPhone 与 iPad（iOS 26+ / iPadOS 26+）的免费无广告原生浏览器，原生兼容常用 `GM_*` / `GM.*` 油猴接口，并在「更多 → 油猴脚本」中**内置推荐 Userscript+**，一键即可安装启用。
- **Android**：使用能运行脚本管理器的手机浏览器，例如安卓上的 **Firefox**，装上
  [Tampermonkey](https://addons.mozilla.org/firefox/addon/tampermonkey/) 或
  [Violentmonkey](https://addons.mozilla.org/firefox/addon/violentmonkey/) 附加组件，再按上面的方法
  **[从 Greasy Fork 安装 Userscript+](https://greasyfork.org/scripts/608380-userscript-show-site-all-userjs)**；
  也可以直接从 [Firefox 附加组件](https://addons.mozilla.org/firefox/addon/userscript-plus-jae-jae/) 安装扩展版（商店标注兼容 Firefox for Android 142 及以上版本）。

界面已按手机尺寸设计与适配。

## 使用

- **圆环**：当前网站有可用脚本时，会出现在右下角，先显示 logo，再变成脚本数量。鼠标停在上面或点击
  （手机上点一下）即可打开列表。第一页加载好、总数还没算出来时，会先显示 `100+` 这样的估计值。
- **关闭**：点 × 或按 `Esc`，之后直到刷新网页都不会再打扰你。想再次打开，可以用脚本管理器菜单里的
  **「打开 Userscript+」**。
- **安装**：鼠标移到某一行，点击绿色的**「安装」**按钮，剩下的交给脚本管理器。
- **快捷键**：`/` 聚焦搜索框，`Esc` 关闭。
- **在此网站隐藏**（列表底部）：在当前网站关闭 Userscript+；可以通过菜单命令或
  **设置 → 已隐藏的网站** 恢复。
- **设置**（齿轮图标）：主题、语言、打开网页时的行为（圆环倒计时后隐藏 / 圆环常驻 / 不显示，从菜单打开）、
  倒计时长度、圆环位置、脚本源、已隐藏的网站。

## 隐私

Userscript+ 没有任何统计或跟踪。唯一的网络请求发往你启用的脚本来源的公开接口（默认是 Greasy Fork）。
设置和缓存只保存在你的浏览器里。

## 开发

需要 Node.js 22+ 和 pnpm。

```bash
pnpm install
pnpm --filter @usp/ui dev            # 带示例数据的界面调试页
pnpm --filter @usp/userscript build  # → apps/userscript/dist/userscript-plus.user.js
pnpm --filter @usp/extension build   # → apps/extension/.output/{chrome,edge,firefox}-mv3
pnpm --filter @usp/extension zip
pnpm lint && pnpm typecheck && pnpm test && pnpm e2e
```

| 目录               | 内容                                                                             |
| ------------------ | -------------------------------------------------------------------------------- |
| `packages/core`    | 共享类型、设置、按网站加载的脚本目录、搜索 / 筛选 / 排序、多语言                 |
| `packages/sources` | 脚本来源（Greasy Fork、Sleazy Fork）——[如何新增来源](packages/sources/README.md) |
| `packages/ui`      | 界面（Preact + Signals，Shadow DOM）                                             |
| `apps/userscript`  | 用户脚本构建（vite-plugin-monkey）                                               |
| `apps/extension`   | Chrome、Edge、Firefox 浏览器扩展（WXT，Manifest V3）                             |
| `assets/logo`      | Logo——[使用说明](assets/logo/README.md)                                          |

- **翻译** 位于 [`packages/core/src/i18n/locales/`](packages/core/src/i18n/locales/)，以 `en.ts` 为准；
  `pnpm exec vitest run --project core` 会检查是否有遗漏的词条。
- **README 动图**：`pnpm --filter @usp/userscript exec vite build --mode e2e && node apps/userscript/scripts/readme-media.mjs`
  会用固定的录制数据重新生成 `docs/media/`，始终与当前界面一致。

## 许可证

[MIT](LICENSE)
