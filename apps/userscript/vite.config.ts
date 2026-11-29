import crypto from 'node:crypto'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'
import monkey from 'vite-plugin-monkey'
import pkg from './package.json' with { type: 'json' }

const LOGO_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none">',
  '<rect width="24" height="24" rx="5" fill="#2563eb"/>',
  '<g stroke="#ffffff" stroke-width="2" stroke-linejoin="round">',
  '<path d="M5 4.5C5 3.67 5.67 3 6.5 3H14l5 5v11.5c0 .83-.67 1.5-1.5 1.5h-11C5.67 21 5 20.33 5 19.5v-15Z"/>',
  '<path d="M14 3v5h5"/>',
  '<path d="M12 10.5v6M9 13.5h6" stroke-width="2.2" stroke-linecap="round"/>',
  '</g>',
  '</svg>',
].join('')

const ICON_DATA_URI = `data:image/svg+xml;base64,${Buffer.from(LOGO_SVG).toString('base64')}`

const RELEASE_URL =
  'https://github.com/jae-jae/Userscript-Plus/releases/latest/download/userscript-plus.user.js'

const connectHosts = ['api.greasyfork.org', 'greasyfork.org', 'api.sleazyfork.org', 'sleazyfork.org']

const requireFromCore = createRequire(path.resolve(import.meta.dirname, '../../packages/core/package.json'))
const tldtsPkg = JSON.parse(fs.readFileSync(requireFromCore.resolve('tldts/package.json'), 'utf8')) as {
  version: string
}
const tldtsUmdBytes = fs.readFileSync(requireFromCore.resolve('tldts/dist/index.umd.min.js'))
const tldtsSha384 = crypto.createHash('sha384').update(tldtsUmdBytes).digest('base64')
const tldtsRequireUrl = `https://cdn.jsdelivr.net/npm/tldts@${tldtsPkg.version}/dist/index.umd.min.js#sha384-${tldtsSha384}`

function externalTldtsPlugin() {
  const virtualId = '\0virtual:tldts'
  return {
    name: 'usp:external-tldts',
    enforce: 'pre' as const,
    resolveId(source: string) {
      if (source === 'tldts') return virtualId
    },
    load(id: string) {
      if (id !== virtualId) return
      return [
        'const t = () => (typeof tldts !== "undefined" ? tldts : globalThis.tldts)',
        'export const parse = (...args) => t().parse(...args)',
        'export const getDomain = (...args) => t().getDomain(...args)',
        'export const getSubdomain = (...args) => t().getSubdomain(...args)',
        'export const getPublicSuffix = (...args) => t().getPublicSuffix(...args)',
        'export const getDomainWithoutSuffix = (...args) => t().getDomainWithoutSuffix(...args)',
        'export const getHostname = (...args) => t().getHostname(...args)',
        'export const getFullDomain = (...args) => t().getFullDomain(...args)',
        'export default globalThis.tldts',
      ].join('\n')
    },
  }
}

export default defineConfig(({ mode }) => {
  const isE2e = mode === 'e2e'

  return {
    define: {
      __USP_E2E__: JSON.stringify(isE2e),
    },
    build: {
      outDir: isE2e ? 'dist/e2e' : 'dist',
    },
    plugins: [
      externalTldtsPlugin(),
      preact(),
      monkey({
        entry: 'src/main.ts',
        userscript: {
          name: {
            '': 'Userscript+ : Show Site All UserJS',
            'zh-CN': 'Userscript+ : 显示当前网站所有可用的UserJS脚本',
            'zh-TW': 'Userscript+ : 顯示當前網站所有可用的UserJS腳本',
            ja: 'Userscript+：現在のサイトの利用可能なすべてのUserJSスクリプトを表示',
            ru: 'Userscript+ : Показать пользовательские скрипты (UserJS) для сайта',
            fr: 'Userscript+ : Afficher tous les scripts UserJS disponibles pour ce site',
            tr: 'Userscript+ : Bu sitede kullanılabilir tüm UserJS betiklerini göster',
            it: 'Userscript+ : Mostra tutti gli script UserJS disponibili per questo sito',
          },
          description: {
            '': 'Show all available UserJS scripts for the current website, with quick search, filtering, and one-click install.',
            'zh-CN': '显示当前网站所有可用的 UserJS 脚本，支持快速搜索、筛选与一键安装。',
            'zh-TW': '顯示當前網站所有可用的 UserJS 腳本，支援快速搜尋、篩選與一鍵安裝。',
            ja: '現在のサイトで利用可能なすべての UserJS スクリプトを表示し、素早い検索・絞り込み・ワンクリックインストールに対応します。',
            ru: 'Показывает все доступные UserJS-скрипты для текущего сайта с быстрым поиском, фильтрацией и установкой в один клик.',
            fr: 'Affiche tous les scripts UserJS disponibles pour le site actuel, avec recherche rapide, filtrage et installation en un clic.',
            tr: 'Geçerli web sitesi için kullanılabilir tüm UserJS betiklerini hızlı arama, filtreleme ve tek tıkla kurulum ile gösterir.',
            it: 'Mostra tutti gli script UserJS disponibili per il sito corrente, con ricerca rapida, filtri e installazione con un clic.',
          },
          version: pkg.version,
          namespace: 'https://github.com/jae-jae/Userscript-Plus',
          author: 'Jaeger',
          homepageURL: 'https://github.com/jae-jae/Userscript-Plus',
          supportURL: 'https://github.com/jae-jae/Userscript-Plus/issues',
          license: 'MIT',
          icon: ICON_DATA_URI,
          match: ['*://*/*'],
          require: [tldtsRequireUrl],
          noframes: true,
          'run-at': 'document-idle',
          downloadURL: RELEASE_URL,
          updateURL: RELEASE_URL,
          connect: connectHosts,
        },
        build: {
          fileName: isE2e ? 'userscript-plus.e2e.user.js' : 'userscript-plus.user.js',
        },
      }),
    ],
  }
})
