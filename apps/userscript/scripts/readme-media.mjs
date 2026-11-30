/**
 * Records the README hero animation of Userscript+ and encodes it to GIF.
 *
 *   pnpm --filter @usp/userscript exec vite build --mode e2e
 *   node apps/userscript/scripts/readme-media.mjs [en|zh-CN ...]
 *
 * The real userscript (e2e build, open shadow root so the script can locate elements) runs on a calm
 * stand-in page at https://github.com/ with recorded Greasy Fork data from packages/sources/test/fixtures,
 * so every recording is identical. Frames come from the Chrome DevTools screencast (lossless PNG with
 * timestamps) and are encoded with ffmpeg (palette per GIF, 15 fps, 960 px wide).
 * Output: docs/media/userscript-plus-<locale>.gif and .mp4
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../../..')
const outDir = path.join(root, 'docs/media')
const userscript = fs.readFileSync(path.resolve(here, '../dist/e2e/userscript-plus.e2e.user.js'), 'utf8')
const require = createRequire(path.join(root, 'packages/core/package.json'))
const tldts = fs.readFileSync(require.resolve('tldts').replace(/dist\/.*$/, 'dist/index.umd.min.js'), 'utf8')
const fixtures = path.join(root, 'packages/sources/test/fixtures')
const readPage1 = (file) => fs.readFileSync(file, 'utf8')
const bySite = fs.readFileSync(path.join(fixtures, 'by-site-subset.json'), 'utf8')

const W = 1280
const H = 800

const SCENES = {
  // Recorded Greasy Fork responses for github.com (the zh-CN list localizes script names).
  en: { locale: 'en-US', search: 'download', page1: path.join(fixtures, 'greasyfork-github-page1.json') },
  'zh-CN': {
    locale: 'zh-CN',
    search: '下载',
    page1: path.join(here, 'readme-media-data/github-page1.zh-CN.json'),
  },
}

/** A quiet stand-in website: browser chrome with the address, and a neutral page skeleton. */
const hostHtml = `<!doctype html><html><head><meta charset="utf-8"><title>github.com</title><style>
  *{box-sizing:border-box} html,body{margin:0;height:100%}
  body{font:14px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#eef0f3;color:#1f2328;overflow:hidden}
  .chrome{height:52px;background:#e3e6ea;border-bottom:1px solid #d0d5db;display:flex;align-items:center;gap:14px;padding:0 18px}
  .dots{display:flex;gap:7px}.dots i{width:12px;height:12px;border-radius:50%;background:#ff5f57}.dots i:nth-child(2){background:#febc2e}.dots i:nth-child(3){background:#28c840}
  .omni{flex:1;max-width:720px;margin:0 auto;height:32px;border-radius:16px;background:#fff;display:flex;align-items:center;gap:8px;padding:0 14px;color:#3c4043}
  .omni svg{width:14px;height:14px;color:#7a828c}
  .page{height:calc(100% - 52px);background:#fff;padding:36px 56px;display:grid;grid-template-columns:1fr 300px;gap:44px}
  .b{border-radius:6px;background:#e6e9ee}
  .t{height:26px;width:320px;margin-bottom:12px;background:#d5dae1}.s{height:12px;width:460px;margin-bottom:28px}
  .files{border:1px solid #e1e5ea;border-radius:10px;overflow:hidden}
  .row{height:44px;border-top:1px solid #eef0f3;display:flex;align-items:center;gap:14px;padding:0 18px}.row:first-child{border-top:0;background:#f6f8fa}
  .side .b{height:12px;margin-bottom:14px}
  #cursor{position:fixed;left:0;top:0;width:22px;height:22px;z-index:2147483647;pointer-events:none;transform:translate(640px,420px);transition:transform 0s;filter:drop-shadow(0 1px 1.5px rgba(0,0,0,.35))}
  #cursor.down::after{content:"";position:absolute;left:-9px;top:-9px;width:22px;height:22px;border-radius:50%;background:rgba(21,128,61,.28);animation:tap .45s ease-out forwards}
  @keyframes tap{from{transform:scale(.4);opacity:1}to{transform:scale(1.6);opacity:0}}
</style></head><body>
  <div class="chrome"><div class="dots"><i></i><i></i><i></i></div>
    <div class="omni"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>github.com</div><div style="width:58px"></div></div>
  <div class="page"><div><div class="b t"></div><div class="b s"></div><div class="files">${Array.from({ length: 11 }, (_, i) => `<div class="row"><span class="b" style="width:16px;height:16px"></span><span class="b" style="height:11px;width:${150 + ((i * 53) % 170)}px"></span><span class="b" style="height:11px;width:${170 + ((i * 37) % 200)}px;margin-left:auto;background:#eef0f3"></span></div>`).join('')}</div></div>
  <div class="side"><div class="b" style="width:90px;height:14px"></div><div class="b" style="width:280px"></div><div class="b" style="width:240px"></div><div class="b" style="width:260px"></div><div class="b" style="width:200px;margin-top:28px"></div><div class="b" style="width:270px"></div></div></div>
  <svg id="cursor" viewBox="0 0 24 24"><path d="M5 3.2v15.4l4.1-3.7 2.7 5.9 2.6-1.2-2.6-5.8h5.4z" fill="#fff" stroke="#111" stroke-width="1.4" stroke-linejoin="round"/></svg>
  <script>
    const c = document.getElementById('cursor')
    addEventListener('mousemove', (e) => { c.style.transform = 'translate(' + (e.clientX - 5) + 'px,' + (e.clientY - 3) + 'px)' }, true)
    addEventListener('mousedown', () => { c.classList.remove('down'); void c.offsetWidth; c.classList.add('down') }, true)
  </script>
</body></html>`

async function record(key) {
  const scene = SCENES[key]
  const page1 = readPage1(scene.page1)
  const framesDir = fs.mkdtempSync(path.join(os.tmpdir(), `usp-frames-${key}-`))
  const browser = await chromium.launch({ ignoreDefaultArgs: ['--hide-scrollbars'] })
  const ctx = await browser.newContext({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
    locale: scene.locale,
  })
  const page = await ctx.newPage()
  await page.route('https://github.com/**', (r) =>
    r.fulfill({ status: 200, contentType: 'text/html', body: hostHtml }),
  )
  await page.exposeBinding('__uspFixture', (_s, url) => {
    const u = new URL(url)
    if (u.pathname.endsWith('/scripts/by-site.json')) return { status: 200, text: bySite }
    if (u.pathname.includes('/scripts/by-site/') && (u.searchParams.get('page') ?? '1') === '1')
      return { status: 200, text: page1 }
    return { status: 200, text: '[]' }
  })
  await page.addInitScript(() => {
    const store = {}
    Object.assign(window, {
      GM_getValue: (k, d) => (k in store ? store[k] : d),
      GM_setValue: (k, v) => {
        store[k] = v
      },
      GM_deleteValue: (k) => {
        delete store[k]
      },
      GM_openInTab: () => {},
      GM_registerMenuCommand: () => 1,
      GM_unregisterMenuCommand: () => {},
      GM_xmlhttpRequest: (d) => {
        // A short, steady latency keeps the motion readable and identical between recordings.
        setTimeout(
          () =>
            window
              .__uspFixture(d.url)
              .then((r) =>
                d.onload?.({ status: r.status, responseText: r.text, response: r.text, finalUrl: d.url }),
              ),
          350,
        )
        return { abort() {} }
      },
    })
  })
  await page.addInitScript({ content: tldts })
  await page.addInitScript({ content: userscript })

  // Lossless frames with timestamps from the DevTools screencast.
  const cdp = await ctx.newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', async ({ data, metadata, sessionId }) => {
    const file = path.join(framesDir, `${String(frames.length).padStart(5, '0')}.png`)
    fs.writeFileSync(file, Buffer.from(data, 'base64'))
    frames.push({ file, t: metadata.timestamp })
    await cdp.send('Page.screencastFrameAck', { sessionId }).catch(() => {})
  })

  const mouse = { x: 640, y: 420 }
  const move = async (x, y, ms = 650) => {
    const steps = Math.max(8, Math.round(ms / 16))
    const sx = mouse.x
    const sy = mouse.y
    for (let i = 1; i <= steps; i++) {
      const k = i / steps
      const e = k < 0.5 ? 4 * k * k * k : 1 - (-2 * k + 2) ** 3 / 2 // easeInOutCubic
      await page.mouse.move(sx + (x - sx) * e, sy + (y - sy) * e)
      await page.waitForTimeout(ms / steps)
    }
    Object.assign(mouse, { x, y })
  }
  const center = async (locator) => {
    const b = await locator.boundingBox()
    return [b.x + b.width / 2, b.y + b.height / 2]
  }
  const click = async () => {
    await page.mouse.down()
    await page.waitForTimeout(70)
    await page.mouse.up()
  }

  await cdp.send('Page.startScreencast', { format: 'png', everyNthFrame: 1, maxWidth: W, maxHeight: H })
  await page.goto('https://github.com/', { waitUntil: 'domcontentloaded' })
  await page.mouse.move(mouse.x, mouse.y)

  // 1. The countdown ring appears and starts draining.
  const ring = page.locator('.usp-ring')
  await ring.waitFor({ state: 'visible' })
  await page.waitForTimeout(1500)
  // 2. Resting on the ring opens the panel; rows rise in.
  await move(...(await center(ring)), 900)
  await page.waitForTimeout(1300)
  // 3. Hovering a row reveals the green Install button.
  const cards = page.locator('.usp-card')
  const row2 = cards.nth(1)
  const r2 = await row2.boundingBox()
  await move(r2.x + r2.width * 0.42, r2.y + 16, 700)
  await page.waitForTimeout(900)
  // 4. Sorting by a column header: rows glide to their new places.
  const totalCol = page.locator('.usp-cols button').nth(1)
  await move(...(await center(totalCol)), 650)
  await click()
  await page.waitForTimeout(1200)
  // 5. Search narrows the list.
  const search = page
    .locator('.usp-search-input, .usp-header input[type="search"], .usp-header input')
    .first()
  await move(...(await center(search)), 650)
  await click()
  await page.keyboard.type(scene.search, { delay: 110 })
  await page.waitForTimeout(1300)
  // 6. Clear the search, open the details of a script with a long description.
  for (let i = 0; i < scene.search.length; i++) await page.keyboard.press('Backspace', { delay: 60 })
  await page.waitForTimeout(700)
  const longIdx = await cards.evaluateAll((els) => {
    let best = 0
    let len = 0
    els.slice(0, 6).forEach((el, i) => {
      const n = el.querySelector('.usp-row-desc')?.textContent?.length ?? 0
      if (n > len) {
        len = n
        best = i
      }
    })
    return best
  })
  const target = cards.nth(longIdx)
  const desc = target.locator('.usp-row-desc')
  await move(...(await center(desc)), 700)
  await click()
  await page.waitForTimeout(1100)
  // 7. Install: busy, then done.
  const install = target.locator('.usp-get')
  await move(...(await center(install)), 650)
  await page.waitForTimeout(250)
  await click()
  await page.waitForTimeout(2200)

  await cdp.send('Page.stopScreencast')
  await browser.close()

  // Encode: frame durations from the screencast timestamps, then a per-file palette GIF and an MP4.
  fs.mkdirSync(outDir, { recursive: true })
  const list = frames
    .map((f, i) => {
      const next = frames[i + 1]?.t ?? f.t + 1.2
      return `file '${f.file}'\nduration ${Math.max(0.001, next - f.t).toFixed(4)}`
    })
    .join('\n')
  const listFile = path.join(framesDir, 'frames.txt')
  fs.writeFileSync(listFile, `${list}\nfile '${frames.at(-1).file}'\n`)
  const gif = path.join(outDir, `userscript-plus-${key}.gif`)
  const mp4 = path.join(outDir, `userscript-plus-${key}.mp4`)
  const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { stdio: 'inherit' })
  ff([
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    listFile,
    '-vf',
    'fps=15,scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=5:diff_mode=rectangle',
    '-loop',
    '0',
    gif,
  ])
  ff([
    '-f',
    'concat',
    '-safe',
    '0',
    '-i',
    listFile,
    '-vf',
    'fps=30,scale=1280:-2:flags=lanczos,format=yuv420p',
    '-c:v',
    'libx264',
    '-crf',
    '20',
    '-movflags',
    '+faststart',
    mp4,
  ])
  fs.rmSync(framesDir, { recursive: true, force: true })
  const kb = (f) => `${Math.round(fs.statSync(f).size / 1024)} KB`
  console.log(
    `${key}: ${frames.length} frames, ${(frames.at(-1).t - frames[0].t).toFixed(1)} s → ${gif} (${kb(gif)}), ${mp4} (${kb(mp4)})`,
  )
}

const keys = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(SCENES)
for (const key of keys) await record(key)
