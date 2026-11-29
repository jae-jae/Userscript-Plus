import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium, expect, test } from '@playwright/test'
import type { browser as wxtBrowser } from 'wxt/browser'

const __dirname = dirname(fileURLToPath(import.meta.url))
const EXTENSION_DIR = resolve(__dirname, '../.output/chrome-mv3')
const FIXTURES_DIR = resolve(__dirname, '../../../packages/sources/test/fixtures')
const SCREENSHOTS_DIR = resolve(__dirname, '../test-results')

const page1Raw = JSON.parse(
  readFileSync(resolve(FIXTURES_DIR, 'greasyfork-github-page1.json'), 'utf8'),
) as Array<Record<string, unknown>>
const bySiteRaw = readFileSync(resolve(FIXTURES_DIR, 'by-site-subset.json'), 'utf8')

function buildPageFixture(pageNumber: number): string {
  if (pageNumber === 1) return JSON.stringify(page1Raw)
  if (pageNumber >= 4) return '[]'
  const offset = (pageNumber - 1) * 1_000_000
  const cloned = page1Raw.map((item, idx) => ({
    ...item,
    id: (typeof item.id === 'number' ? item.id : idx + 1) + offset,
    name: `${String(item.name ?? 'Script')} (p${pageNumber})`,
  }))
  return JSON.stringify(cloned)
}

const GITHUB_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>GitHub Fixture</title>
  </head>
  <body>
    <main>
      <h1>GitHub Strict CSP Test Page</h1>
      <p>Userscript+ extension E2E fixture.</p>
    </main>
  </body>
</html>`

test.describe('Userscript+ MV3 extension E2E', () => {
  test('renders toast & panel on strict-CSP github.com, sets action badge, and renders popup', async () => {
    expect(existsSync(EXTENSION_DIR), `Expected build at ${EXTENSION_DIR}`).toBe(true)
    mkdirSync(SCREENSHOTS_DIR, { recursive: true })

    const userDataDir = mkdtempSync(resolve(tmpdir(), 'usp-ext-e2e-'))
    const isLive = process.env.USP_LIVE === '1'

    const context = await chromium.launchPersistentContext(userDataDir, {
      channel: 'chromium',
      headless: true,
      args: [`--disable-extensions-except=${EXTENSION_DIR}`, `--load-extension=${EXTENSION_DIR}`],
    })

    try {
      let [serviceWorker] = context.serviceWorkers()
      if (!serviceWorker) {
        serviceWorker = await context.waitForEvent('serviceworker')
      }

      const extensionId = new URL(serviceWorker.url()).host
      expect(extensionId).toBeTruthy()

      // Enable test-only open shadow root hook via extension storage (inaccessible to webpages)
      await serviceWorker.evaluate(async () => {
        const swChrome = (globalThis as unknown as { chrome: typeof wxtBrowser }).chrome
        await swChrome.storage.local.set({ __usp_test_open_shadow: true })
      })

      if (!isLive) {
        await context.route('https://github.com/**', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'text/html; charset=utf-8',
            headers: {
              'Content-Security-Policy': "default-src 'none'; style-src 'none'; script-src 'none'",
            },
            body: GITHUB_HTML,
          })
        })

        await context.route('https://greasyfork.org/scripts/by-site.json*', async (route) => {
          await route.fulfill({
            status: 200,
            contentType: 'application/json; charset=utf-8',
            body: bySiteRaw,
          })
        })

        await context.route(
          'https://api.greasyfork.org/*/scripts/by-site/github.com.json*',
          async (route) => {
            const reqUrl = new URL(route.request().url())
            const page = Number(reqUrl.searchParams.get('page') ?? '1')
            await route.fulfill({
              status: 200,
              contentType: 'application/json; charset=utf-8',
              body: buildPageFixture(page),
            })
          },
        )
      }

      const page = await context.newPage()
      await page.goto('https://github.com/', { waitUntil: 'domcontentloaded' })

      const shadowHost = page.locator('userscript-plus-root')
      await expect(shadowHost).toBeAttached({ timeout: 15_000 })

      // Verify closed-shadow-root hook opened shadowRoot in E2E and toast appeared
      const toast = shadowHost.locator('.usp-toast')
      await expect(toast).toBeVisible({ timeout: 15_000 })
      await expect(toast).toContainText('github.com')
      await page.screenshot({ path: resolve(SCREENSHOTS_DIR, 'github-toast.png') })

      // Open panel from toast
      await toast.locator('button.usp-btn--primary').click()
      const panel = shadowHost.locator('.usp-panel--page')
      await expect(panel).toBeVisible()
      await expect(panel.locator('.usp-card').first()).toBeVisible()
      await expect(panel).toContainText('Github Enhancement - High Speed Download')
      await page.screenshot({ path: resolve(SCREENSHOTS_DIR, 'github-panel.png') })

      // Verify action badge text was set via service worker
      const badgeResult = await serviceWorker.evaluate(async () => {
        const swChrome = (globalThis as unknown as { chrome: typeof wxtBrowser }).chrome
        const tabs = await swChrome.tabs.query({})
        const targetTab = tabs.find((t) => t.active) ?? tabs[tabs.length - 1]
        const tabId = targetTab?.id
        if (tabId === undefined) return { tabId: null, text: '' }
        const text = await swChrome.action.getBadgeText({ tabId })
        return { tabId, text }
      })
      expect(badgeResult.tabId).not.toBeNull()
      if (!isLive) {
        expect(badgeResult.text).toBe('1.3K')
      } else {
        expect(badgeResult.text.length).toBeGreaterThan(0)
      }

      // Open popup targeting github.com (test override since activeTab is only granted on toolbar click)
      const popupPage = await context.newPage()
      await popupPage.setViewportSize({ width: 720, height: 580 })
      await popupPage.goto(`chrome-extension://${extensionId}/popup.html?host=github.com`, {
        waitUntil: 'domcontentloaded',
      })

      const popupPanel = popupPage.locator('.usp-panel--popup')
      await expect(popupPanel).toBeVisible({ timeout: 15_000 })
      await expect(popupPanel.locator('.usp-card').first()).toBeVisible()
      await expect(popupPanel).toContainText('Github Enhancement - High Speed Download')
      await popupPage.screenshot({ path: resolve(SCREENSHOTS_DIR, 'popup.png') })

      // Verify unsupported page state in popup
      const unsupportedPage = await context.newPage()
      await unsupportedPage.setViewportSize({ width: 720, height: 580 })
      await unsupportedPage.goto(`chrome-extension://${extensionId}/popup.html?host=localhost`, {
        waitUntil: 'domcontentloaded',
      })
      await expect(unsupportedPage.locator('.usp-popup-message')).toContainText(
        'Userscript+ works on regular web pages',
      )
    } finally {
      await context.close()
      rmSync(userDataDir, { recursive: true, force: true })
    }
  })
})
