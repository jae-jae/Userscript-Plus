import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const SIZES = [16, 32, 48, 96, 128]
const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(__dirname, '../public/icon')

const buildSvg = (size) => `
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 32 32" fill="none">
  <rect width="32" height="32" rx="7" fill="#2563eb" />
  <g transform="translate(4 4)">
    <path
      d="M5 4.5C5 3.67 5.67 3 6.5 3H14l5 5v11.5c0 .83-.67 1.5-1.5 1.5h-11C5.67 21 5 20.33 5 19.5v-15Z"
      stroke="#ffffff"
      stroke-width="2"
      stroke-linejoin="round"
    />
    <path d="M14 3v5h5" stroke="#ffffff" stroke-width="2" stroke-linejoin="round" />
    <path d="M12 10.5v6M9 13.5h6" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" />
  </g>
</svg>
`

async function main() {
  mkdirSync(outDir, { recursive: true })
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ deviceScaleFactor: 1 })
    const page = await context.newPage()
    for (const size of SIZES) {
      await page.setViewportSize({ width: size, height: size })
      await page.setContent(
        `<!doctype html><html><body style="margin:0;padding:0;background:transparent;overflow:hidden;">${buildSvg(size)}</body></html>`,
      )
      const buffer = await page.locator('svg').screenshot({
        omitBackground: true,
        type: 'png',
      })
      const target = resolve(outDir, `${size}.png`)
      writeFileSync(target, buffer)
      console.log(`Generated ${target} (${buffer.length} bytes)`)
    }
  } finally {
    await browser.close()
  }
}

await main()
