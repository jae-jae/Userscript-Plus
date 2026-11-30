import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { expect, type Page, test } from '@playwright/test'

interface FixtureScript {
  id: number
  code_url: string
  [key: string]: unknown
}

const APP_DIR = path.resolve(import.meta.dirname, '..')
const REPO_ROOT = path.resolve(APP_DIR, '../..')
const BUNDLE_PATH = path.join(APP_DIR, 'dist/e2e/userscript-plus.e2e.user.js')
const FIXTURES_DIR = path.join(REPO_ROOT, 'packages/sources/test/fixtures')
const RESULTS_DIR = path.join(APP_DIR, 'test-results')

const requireFromCore = createRequire(path.join(REPO_ROOT, 'packages/core/package.json'))
const tldtsUmdCode = fs.readFileSync(requireFromCore.resolve('tldts/dist/index.umd.min.js'), 'utf8')

const page1Fixture = JSON.parse(
  fs.readFileSync(path.join(FIXTURES_DIR, 'greasyfork-github-page1.json'), 'utf8'),
) as FixtureScript[]
const bySiteFixture = fs.readFileSync(path.join(FIXTURES_DIR, 'by-site-subset.json'), 'utf8')
const userScriptCode = fs.readFileSync(BUNDLE_PATH, 'utf8')

function buildPageFixture(pageNumber: number): string {
  if (pageNumber >= 4) {
    return '[]'
  }
  if (pageNumber <= 1) {
    return JSON.stringify(page1Fixture)
  }
  const offset = pageNumber * 1_000_000
  const rewritten = page1Fixture.map((item, idx) => ({
    ...item,
    id: item.id + offset + idx,
  }))
  return JSON.stringify(rewritten)
}

interface SetupOptions {
  initialStorage?: Record<string, unknown>
  /** Delay before the site-count map responds, to observe the estimate shown before it. */
  countDelayMs?: number
}

async function setupPageHarness(page: Page, options: SetupOptions = {}) {
  const requestedUrls: string[] = []
  const pageErrors: string[] = []

  page.on('pageerror', (err) => {
    pageErrors.push(err.message)
  })

  await page.route('**/*', async (route) => {
    const url = route.request().url()
    if (url.startsWith('https://github.com/')) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        headers: {
          'Content-Security-Policy':
            "default-src 'none'; img-src 'none'; style-src 'none'; script-src 'none'",
        },
        body: '<!doctype html><html><head><title>GitHub Fake</title></head><body><main><h1>GitHub</h1><p>Strict CSP page</p></main></body></html>',
      })
      return
    }

    if (url.startsWith('https://192.168.1.1/')) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><head><title>Router</title></head><body><h1>192.168.1.1</h1></body></html>',
      })
      return
    }

    if (url.startsWith('https://npmjs.com/')) {
      await route.fulfill({
        status: 200,
        contentType: 'text/html; charset=utf-8',
        body: '<!doctype html><html><head><title>npm Fake</title></head><body><h1>npm</h1></body></html>',
      })
      return
    }

    await route.abort()
  })

  await page.exposeBinding('__uspGmXhr', async (_source, url: string) => {
    requestedUrls.push(url)
    const parsed = new URL(url)

    if (parsed.hostname === 'api.greasyfork.org' && parsed.pathname === '/scripts/by-site.json') {
      if (options.countDelayMs) await new Promise((resolve) => setTimeout(resolve, options.countDelayMs))
      return {
        status: 200,
        statusText: 'OK',
        responseText: bySiteFixture,
      }
    }

    if (parsed.hostname === 'api.greasyfork.org' && parsed.pathname.includes('/scripts/by-site/')) {
      const pageNum = Number(parsed.searchParams.get('page') ?? '1')
      return {
        status: 200,
        statusText: 'OK',
        responseText: buildPageFixture(pageNum),
      }
    }

    return {
      status: 404,
      statusText: 'Not Found',
      responseText: '[]',
    }
  })

  await page.addInitScript(
    ({ initialStorage }) => {
      const cspViolations: Array<{
        violatedDirective: string
        effectiveDirective: string
        blockedURI: string
      }> = []

      window.addEventListener('securitypolicyviolation', (event) => {
        cspViolations.push({
          violatedDirective: event.violatedDirective,
          effectiveDirective: event.effectiveDirective,
          blockedURI: event.blockedURI,
        })
      })

      const store: Record<string, unknown> = structuredClone(initialStorage)
      const openedTabs: Array<{ url: string; options: unknown }> = []
      const menuCommands: Array<{ id: number; caption: string; onClick: (event?: unknown) => void }> = []
      let nextMenuId = 1

      Object.assign(window, {
        __uspCspViolations: cspViolations,
        __uspOpenedTabs: openedTabs,
        __uspMenuCommands: menuCommands,
        __uspInvokeMenu(caption: string) {
          const entry = menuCommands.find((cmd) => cmd.caption === caption)
          if (!entry) {
            throw new Error(`Menu command not found: ${caption}`)
          }
          entry.onClick()
        },
        GM_getValue(key: string, defaultValue?: unknown) {
          return Object.hasOwn(store, key) ? structuredClone(store[key]) : defaultValue
        },
        GM_setValue(key: string, value: unknown) {
          store[key] = structuredClone(value)
        },
        GM_deleteValue(key: string) {
          delete store[key]
        },
        GM_openInTab(url: string, options?: unknown) {
          openedTabs.push({ url, options })
          return { closed: false, close() {} }
        },
        GM_registerMenuCommand(caption: string, onClick: (event?: unknown) => void) {
          const id = nextMenuId++
          menuCommands.push({ id, caption, onClick })
          return id
        },
        GM_unregisterMenuCommand(captionOrId: string | number) {
          const idx = menuCommands.findIndex((cmd) =>
            typeof captionOrId === 'number' ? cmd.id === captionOrId : cmd.caption === captionOrId,
          )
          if (idx !== -1) {
            menuCommands.splice(idx, 1)
          }
        },
        GM_xmlhttpRequest(details: {
          url: string
          onload?: (res: {
            status: number
            statusText: string
            responseText: string
            response: string
          }) => void
          onerror?: (err: { error: string; statusText: string }) => void
        }) {
          let aborted = false
          const xhrBridge = (
            window as unknown as {
              __uspGmXhr: (
                url: string,
              ) => Promise<{ status: number; statusText: string; responseText: string }>
            }
          ).__uspGmXhr

          xhrBridge(details.url)
            .then((res) => {
              if (aborted) return
              details.onload?.({
                status: res.status,
                statusText: res.statusText,
                responseText: res.responseText,
                response: res.responseText,
              })
            })
            .catch((err) => {
              if (aborted) return
              details.onerror?.({ error: String(err), statusText: '' })
            })

          return {
            abort() {
              aborted = true
            },
          }
        },
      })
    },
    {
      initialStorage: options.initialStorage ?? {},
    },
  )

  await page.addInitScript({ content: tldtsUmdCode })
  await page.addInitScript({ content: userScriptCode })

  return {
    requestedUrls,
    pageErrors,
  }
}

test.describe('@usp/userscript e2e', () => {
  test.beforeAll(() => {
    fs.mkdirSync(RESULTS_DIR, { recursive: true })
  })

  test('shows the ring with an estimate before the exact total arrives', async ({ page }) => {
    const { pageErrors, requestedUrls } = await setupPageHarness(page, { countDelayMs: 2_500 })
    await page.goto('https://github.com/', { waitUntil: 'domcontentloaded' })
    const ring = page.locator('.usp-ring')
    // Page 1 (100 scripts) is enough to show the ring; the count request runs in parallel.
    await expect(ring).toBeVisible({ timeout: 2_000 })
    await expect(ring).toContainText('100+')
    await expect(ring).toHaveAttribute('aria-label', /100\+/)
    expect(requestedUrls.some((u) => u.endsWith('/scripts/by-site.json'))).toBe(true)
    // When the site-count map arrives, the ring shows the exact total.
    await expect(ring).toContainText('1.3K', { timeout: 5_000 })
    await expect(ring).not.toContainText('+')
    expect(pageErrors).toEqual([])
  })

  test('removes the countdown ring when the countdown ends', async ({ page }) => {
    const { pageErrors } = await setupPageHarness(page)
    await page.goto('https://github.com/', { waitUntil: 'domcontentloaded' })
    const ring = page.locator('.usp-ring')
    await expect(ring).toBeVisible()
    // Default countdown is 6 s; afterwards nothing remains on the page.
    await expect(ring).toHaveCount(0, { timeout: 10_000 })
    await expect(page.locator('.usp-panel')).toBeHidden()
    expect(pageErrors).toEqual([])
  })

  test('shows the countdown ring, opens the panel on hover, paginates, installs, dismisses on close, obeys strict CSP, and supports Open menu', async ({
    page,
  }) => {
    const { requestedUrls, pageErrors } = await setupPageHarness(page)
    await page.goto('https://github.com/', { waitUntil: 'domcontentloaded' })

    const host = page.locator('userscript-plus-root')
    await expect(host).toBeAttached()

    const ring = page.locator('.usp-ring')
    await expect(ring).toBeVisible()
    await expect(ring).toHaveAttribute('aria-label', /1,309/)
    await expect(ring).toContainText('1.3K')
    await page.screenshot({ path: path.join(RESULTS_DIR, 'ring.png') })

    // Resting the pointer on the ring for ~300 ms opens the panel.
    await ring.hover()
    const panel = page.locator('.usp-panel')
    await expect(panel).toBeVisible({ timeout: 2_000 })
    // The panel stays open after the pointer leaves.
    await page.mouse.move(10, 10)
    await page.waitForTimeout(500)
    await expect(panel).toBeVisible()

    const cards = page.locator('.usp-card')
    await expect(cards).toHaveCount(40)
    await page.screenshot({ path: path.join(RESULTS_DIR, 'panel.png') })

    // Scroll through local slices (40 -> 80 -> 100) to trigger page 2 fetch and render > 100 cards.
    const scrollBody = page.locator('.usp-body')
    for (let step = 0; step < 5; step += 1) {
      const countNow = await cards.count()
      if (countNow > 100) break
      await scrollBody.evaluate((el) => {
        el.scrollTop = el.scrollHeight
      })
      await page.waitForTimeout(150)
    }

    await expect.poll(() => requestedUrls.some((u) => u.includes('page=2'))).toBe(true)
    await expect.poll(async () => await cards.count()).toBeGreaterThan(100)

    // Clicking Install calls GM_openInTab with the script's code_url.
    const firstInstallBtn = cards.first().getByRole('button', { name: 'Install' })
    await firstInstallBtn.click()

    const openedTabs = await page.evaluate(
      () =>
        (window as unknown as { __uspOpenedTabs: Array<{ url: string; options: unknown }> }).__uspOpenedTabs,
    )
    expect(openedTabs).toHaveLength(1)
    expect(openedTabs[0]?.url).toBe(page1Fixture[0]?.code_url)

    // Closing the panel dismisses everything for this page load; the menu command reopens it.
    await page.getByRole('button', { name: 'Close panel' }).click()
    await expect(panel).toBeHidden()
    await expect(ring).toHaveCount(0)

    await page.evaluate(() => {
      ;(window as unknown as { __uspInvokeMenu: (caption: string) => void }).__uspInvokeMenu(
        'Open Userscript+',
      )
    })
    await expect(panel).toBeVisible()

    // Strict CSP and page error checks.
    const cspViolations = await page.evaluate(
      () => (window as unknown as { __uspCspViolations: unknown[] }).__uspCspViolations,
    )
    expect(cspViolations).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('does not mount UI on IP address pages', async ({ page }) => {
    const { requestedUrls, pageErrors } = await setupPageHarness(page)
    await page.goto('https://192.168.1.1/', { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(300)

    await expect(page.locator('userscript-plus-root')).toHaveCount(0)
    const menuCaptions = await page.evaluate(() =>
      (window as unknown as { __uspMenuCommands: Array<{ caption: string }> }).__uspMenuCommands.map(
        (cmd) => cmd.caption,
      ),
    )
    expect(menuCaptions).toEqual([])
    expect(requestedUrls).toEqual([])
    expect(pageErrors).toEqual([])
  })

  test('hides UI on disabled domain and unhides via menu command', async ({ page }) => {
    const { pageErrors } = await setupPageHarness(page, {
      initialStorage: {
        'usp:settings': {
          disabledHosts: ['npmjs.com'],
        },
      },
    })

    await page.goto('https://npmjs.com/', { waitUntil: 'domcontentloaded' })
    await page.waitForTimeout(300)

    await expect(page.locator('userscript-plus-root')).toHaveCount(0)

    const menuCaptions = await page.evaluate(() =>
      (window as unknown as { __uspMenuCommands: Array<{ caption: string }> }).__uspMenuCommands.map(
        (cmd) => cmd.caption,
      ),
    )
    expect(menuCaptions).toEqual(['Show Userscript+ on this site again'])

    await page.evaluate(() => {
      ;(window as unknown as { __uspInvokeMenu: (caption: string) => void }).__uspInvokeMenu(
        'Show Userscript+ on this site again',
      )
    })

    await expect(page.locator('userscript-plus-root')).toBeAttached()
    await expect(page.locator('.usp-panel')).toBeVisible()
    await expect(page.locator('.usp-card').first()).toBeVisible()

    const menuCaptionsAfter = await page.evaluate(() =>
      (window as unknown as { __uspMenuCommands: Array<{ caption: string }> }).__uspMenuCommands.map(
        (cmd) => cmd.caption,
      ),
    )
    expect(menuCaptionsAfter).toEqual(['Open Userscript+'])
    expect(pageErrors).toEqual([])
  })
})
