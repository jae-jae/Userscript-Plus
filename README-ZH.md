<p align="center"><img src="assets/logo/icon.svg" width="88" height="88" alt="Userscript+ logo"></p>

# Userscript+

在浏览任意网站时自动发现并安装适用脚本——从 Greasy Fork 及可选脚本源获取当前站点的用户脚本，通过轻量页面面板或浏览器扩展弹窗一键浏览与安装。

[English](README.md) · **简体中文** · [Русский](README-RU.md)

Userscript+ Next 是基于 TypeScript、Preact 和 Signals 对 Userscript+ 的全面重写，同时提供通用用户脚本和 Manifest V3 浏览器扩展两种形态。

## 核心功能

- **按站点发现脚本**：自动查询已启用的脚本源，提供准确的脚本总数与完整分页加载。
- **轻量通知与角标**：弹出简短提示条后自动收起为常驻角标，随时点击重新打开，支持按站点隐藏。
- **搜索、排序与筛选**：支持即时搜索、7 种排序方式（相关度、每日安装、总安装、评分、最近更新、最新发布、名称），以及脚本语言、最低安装量和更新时间筛选。
- **深色模式**：支持跟随系统、浅色和深色三种主题。
- **移动端适配**：在手机等窄屏设备上自动切换为响应式底部抽屉面板。
- **兼容严格 CSP 站点**：界面渲染在独立的 Shadow DOM 中，不使用 iframe 或 `eval`。
- **8 种界面语言**：English、简体中文、繁體中文、日本語、Русский、Français、Türkçe、Italiano。
- **可扩展脚本源**：内置 Greasy Fork，可选启用 Sleazy Fork（含 18+ 确认提示）。

## 安装

### 用户脚本（Userscript）

1. 先安装用户脚本管理器，如 [Tampermonkey](https://www.tampermonkey.net/)、[Violentmonkey](https://violentmonkey.github.io/) 或 [ScriptCat](https://docs.scriptcat.org/)。
2. 点击直接安装最新版：
   **[安装 userscript-plus.user.js](https://github.com/jae-jae/Userscript-Plus/releases/latest/download/userscript-plus.user.js)**

### 浏览器扩展（Extension）

1. 前往 [GitHub Releases 最新版本](https://github.com/jae-jae/Userscript-Plus/releases/latest) 下载对应 **Chrome**、**Edge** 或 **Firefox** 的压缩包并解压。
2. 在开发者模式下加载扩展：
   - **Chrome / Edge**：打开 `chrome://extensions`（或 `edge://extensions`），开启**开发者模式**，点击**加载已解压的扩展程序**并选择解压目录。
   - **Firefox**：打开 `about:debugging#/runtime/this-firefox`，点击**临时载入附加组件…**，选择解压目录中的 `manifest.json`。
3. Chrome Web Store、Edge Add-ons 与 Firefox Add-ons 官方商店上架敬请期待（coming soon）。

### 用户脚本 vs 浏览器扩展

| 特性                   | 用户脚本                       | 浏览器扩展                         |
| ---------------------- | ------------------------------ | ---------------------------------- |
| 安装方式               | 仅需脚本管理器，无需单独装扩展 | 独立扩展包（MV3）                  |
| 工具栏图标计数与弹窗   | —                              | 在工具栏图标显示脚本数量并提供弹窗 |
| 页面提示条、角标与面板 | 支持                           | 支持                               |
| 绕过严格 CSP           | 通过 `GM_xmlhttpRequest`       | 通过扩展 Service Worker            |

## 使用说明

- **角标**：显示当前站点可用脚本数量，随时点击即可重新打开面板。
- **面板与脚本卡片**：浏览脚本列表、展开简介或**详情**（创建时间、代码大小、支持链接与源页面）、按语言/安装量/更新时间筛选，点击**安装**即可交由脚本管理器安装。
- **按站点隐藏**：在面板底部点击**在此网站隐藏**可关闭当前域名的自动提示；需要恢复时可在面板底部或**设置 → 已隐藏的网站**中重新显示。
- **快捷键**：
  - `/` — 聚焦搜索框
  - `Esc` — 关闭筛选浮层或关闭面板
- **管理器菜单命令**：在脚本管理器菜单中点击 **Open Userscript+**，即使在已隐藏或静默模式下也能随时呼出面板。
- **设置**（面板右上角齿轮图标）：
  - **主题**：跟随系统、浅色或深色
  - **语言**：自动（跟随浏览器）或任选 8 种内置语言
  - **通知方式**：提示条、仅角标或静默，并可配置提示条显示时长（3–30 秒）
  - **角标位置**：左上角、右上角、左下角或右下角
  - **脚本源**：开关各脚本源（启用 NSFW 脚本源前需确认 18+ 提示）
  - **已隐藏的网站**：管理并恢复此前隐藏的站点
  - **重置**：将所有设置恢复为默认值

## 隐私说明

- **无追踪、无统计**：不包含任何埋点或遥测代码。
- **仅请求已启用的脚本源**：网络请求仅发送至你所启用脚本源的公开 API。
- **数据仅存本地**：个人设置、隐藏站点与脚本缓存均保存在本地浏览器存储中。

## 本地开发

需要 **Node.js ≥ 22** 与 **pnpm**。

```bash
# 安装工作区依赖
pnpm install

# 启动带模拟数据的 UI 调试页面
pnpm --filter @usp/ui dev

# 构建用户脚本
pnpm --filter @usp/userscript build

# 开发、构建或打包浏览器扩展
pnpm --filter @usp/extension dev
pnpm --filter @usp/extension dev:firefox
pnpm --filter @usp/extension build
pnpm --filter @usp/extension zip

# 代码检查与测试
pnpm lint
pnpm typecheck
pnpm test
pnpm e2e
```

### 仓库结构

- `packages/core` — 域名解析、脚本目录状态、搜索筛选排序、国际化、设置与存储契约。
- `packages/sources` — 内置脚本源插件（`Greasy Fork`、`Sleazy Fork`）。
- `packages/ui` — Preact + Signals 界面组件、Shadow DOM 样式及独立开发预览。
- `apps/userscript` — 用户脚本入口与构建配置（`vite-plugin-monkey`）。
- `apps/extension` — 面向 Chrome、Edge 和 Firefox 的 MV3 浏览器扩展（`wxt`）。

## 添加脚本源

脚本源是实现 `ScriptSource` 接口的编译期插件。完整接口规范与接入步骤请查看 [`packages/sources/README.md`](packages/sources/README.md)。

## Version 2

旧版 Vue 2 实现保留在 [`v2`](https://github.com/jae-jae/Userscript-Plus/tree/v2) 分支。

## 贡献翻译

各语言包位于 [`packages/core/src/i18n/locales/`](packages/core/src/i18n/locales/)，以 [`en.ts`](packages/core/src/i18n/locales/en.ts) 为基准。修改后可运行 `pnpm exec vitest run --project core` 校验缺漏键、复数形式和占位符。

## 开源协议

[MIT](LICENSE)
