import type { UserScript } from '@usp/core'

const LOCALES = ['en', 'zh-CN', 'zh-TW', 'ja', 'ru', 'fr', 'tr', 'it', 'es', 'de'] as const
const LICENSES = ['MIT', 'GPL-3.0-only', 'Apache-2.0', 'MPL-2.0', undefined] as const

const SAMPLES: ReadonlyArray<{
  locale: string
  name: string
  description: string
  author: string
}> = [
  {
    locale: 'en',
    name: 'GitHub File Tree & Code Folding',
    description:
      'Adds a persistent VS Code-style file explorer sidebar, quick jump-to-symbol outline, and collapsible diff sections across pull requests and repository views.',
    author: 'octo-tools',
  },
  {
    locale: 'zh-CN',
    name: 'GitHub 中文增强 & 高速下载助手',
    description:
      '为 GitHub 界面提供全面汉化、Release 文件镜像加速下载、仓库体积统计以及一键复制 Raw 地址功能，支持自定义镜像源与暗黑模式适配。',
    author: 'zh-dev-cn',
  },
  {
    locale: 'ja',
    name: 'GitHub 拡張ナビゲーション・差分プレビュー',
    description:
      'プルリクエストのファイル一覧をツリー表示し、画像の比較プレビューやワンクリックでのコードコピーボタンを追加するユーティリティスクリプトです。',
    author: 'kuro-works',
  },
  {
    locale: 'ru',
    name: 'Расширенный интерфейс и быстрая навигация по репозиториям',
    description:
      'Добавляет древовидную структуру файлов, быстрый поиск по коммитам, отображение размера репозитория и удобное копирование фрагментов кода одним нажатием.',
    author: 'ivan-scripts',
  },
  {
    locale: 'fr',
    name: 'Amélioration de la lecture de code et raccourcis clavier',
    description:
      'Ajoute des raccourcis personnalisables, la coloration syntaxique étendue et le masquage automatique des fichiers générés dans les revues de code.',
    author: 'claire-fr',
  },
  {
    locale: 'tr',
    name: 'Hızlı Kod Önizleme ve Sekme Düzenleyici',
    description:
      'Depo sayfalarında dosya boyutlarını gösterir, uzun değişiklik listelerini filtreler ve sık kullanılan dallar arasında hızlı geçiş sağlar.',
    author: 'demir-tr',
  },
  {
    locale: 'it',
    name: 'Navigazione Rapida e Filtri Avanzati per Repository',
    description:
      'Migliora la leggibilità delle pull request con filtri rapidi per estensione file, statistiche di commit e pulsanti di copia immediata.',
    author: 'marco-it',
  },
  {
    locale: 'zh-TW',
    name: '程式碼折疊與檔案大小顯示工具',
    description:
      '在瀏覽原始碼與 Pull Request 時顯示每個檔案的精確大小，並提供一鍵折疊已檢閱檔案與自訂快捷鍵功能。',
    author: 'taipei-hacker',
  },
]

export function generateRealisticScripts(count = 250): UserScript[] {
  const now = Date.now()
  const scripts: UserScript[] = []

  for (let i = 0; i < count; i++) {
    const sample = SAMPLES[i % SAMPLES.length]
    if (!sample) continue
    const locale = (i % 11 === 0 ? LOCALES[i % LOCALES.length] : sample.locale) ?? sample.locale
    const sourceId = i % 15 === 0 ? 'sleazyfork' : i % 5 === 0 ? 'openuserjs' : 'greasyfork'

    const daysAgo = Math.floor((i * 3.7) % 900)
    const updatedAt = new Date(now - daysAgo * 86400_000).toISOString()
    const createdAt = new Date(now - (daysAgo + 120 + (i % 300)) * 86400_000).toISOString()

    const totalInstalls = Math.max(12, Math.round(850000 / (i + 1) ** 1.15 + ((i * 7919) % 4500)))
    const dailyInstalls = Math.max(0, Math.round(totalInstalls / 240 + ((i * 17) % 45)))

    const good = Math.max(0, Math.round(totalInstalls / 420) + (i % 12))
    const ok = Math.max(0, Math.round(good * 0.14) + (i % 3))
    const bad = Math.max(0, Math.round(good * 0.04) + (i % 2))

    const name =
      i === 2 ? `<img src=x onerror=alert(1)> ${sample.name} #${i + 1}` : `${sample.name} #${i + 1}`

    scripts.push({
      sourceId,
      id: String(10000 + i),
      name,
      description:
        i % 3 === 0
          ? `${sample.description} Includes extra keyboard shortcuts, configurable theme tokens, and zero-dependency performance optimizations for large repositories (variant ${i + 1}).`
          : sample.description,
      version: `${1 + (i % 5)}.${(i * 3) % 14}.${i % 9}`,
      authors:
        i % 6 === 0
          ? [
              { name: sample.author, url: `https://greasyfork.org/users/${100 + i}` },
              { name: `collab-${i % 19}`, url: `https://greasyfork.org/users/${500 + i}` },
            ]
          : [{ name: sample.author, url: `https://greasyfork.org/users/${100 + i}` }],
      url: `https://${sourceId}.org/scripts/${10000 + i}`,
      installUrl: `https://${sourceId}.org/scripts/${10000 + i}/code/script.user.js`,
      supportUrl: i % 4 !== 0 ? `https://${sourceId}.org/scripts/${10000 + i}/feedback` : undefined,
      locale,
      license: LICENSES[i % LICENSES.length],
      codeSize: 2200 + ((i * 1337) % 140000),
      totalInstalls,
      dailyInstalls,
      fanScore: good * 2 + ok - bad * 3,
      ratings: { good, ok, bad },
      createdAt,
      updatedAt,
    })
  }

  return scripts
}
