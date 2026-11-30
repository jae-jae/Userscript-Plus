import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from '@playwright/test'

const SIZES = [16, 32, 48, 96, 128]
const __dirname = dirname(fileURLToPath(import.meta.url))
const outDir = resolve(__dirname, '../public/icon')

const ICON_SVG = readFileSync(resolve(__dirname, '../../../assets/logo/icon.svg'), 'utf8')

/**
 * Small sizes get pixel-snapped tiles so the gaps stay crisp (same proportions as icon.svg):
 * 16 px: 4 px tiles with 2 px gaps; 32 px: 8 px tiles with 4 px gaps.
 */
const pixelSvg = (size, tile, gap, radius) => {
  const start = (size - (tile * 2 + gap)) / 2
  const at = [start, start + tile + gap]
  const tiles = at
    .flatMap((y) => at.map((x) => [x, y]))
    .map(
      ([x, y], i) =>
        `<rect x="${x}" y="${y}" width="${tile}" height="${tile}" rx="${radius}" fill="${i === 3 ? '#2fbf62' : '#f4f5f7'}"/>`,
    )
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}"><rect width="${size}" height="${size}" rx="${size * 0.225}" fill="#16181d"/>${tiles}</svg>`
}

const buildSvg = (size) => {
  if (size === 16) return pixelSvg(16, 4, 2, 1.2)
  if (size === 32) return pixelSvg(32, 8, 4, 2.3)
  return ICON_SVG.replace(/width="24" height="24"/, `width="${size}" height="${size}"`).replace(
    /<title>.*?<\/title>/,
    '',
  )
}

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
