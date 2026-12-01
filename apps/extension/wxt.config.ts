import preact from '@preact/preset-vite'
import { builtinSources } from '@usp/sources'
import { defineConfig } from 'wxt'
import pkg from './package.json' with { type: 'json' }

const ICONS = {
  16: 'icon/16.png',
  32: 'icon/32.png',
  48: 'icon/48.png',
  96: 'icon/96.png',
  128: 'icon/128.png',
} as const

const CONNECT_HOSTS = Array.from(new Set(builtinSources.flatMap((source) => source.connectHosts)))
const HOST_PERMISSIONS = CONNECT_HOSTS.map((host) => `https://${host}/*`)

function stripUnimportPlugin(plugins: unknown[] | undefined): void {
  if (!Array.isArray(plugins)) return
  for (let i = plugins.length - 1; i >= 0; i--) {
    const entry = plugins[i]
    if (Array.isArray(entry)) {
      stripUnimportPlugin(entry)
    } else if (entry && typeof entry === 'object' && 'name' in entry && entry.name === 'unimport') {
      plugins.splice(i, 1)
    }
  }
}

export default defineConfig({
  imports: false,
  manifestVersion: 3,
  manifest: ({ browser }) => ({
    // Localized through public/_locales/<lang>/messages.json (en is the default).
    default_locale: 'en',
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    version: pkg.version,
    homepage_url: 'https://github.com/jae-jae/Userscript-Plus',
    icons: ICONS,
    action: {
      default_title: '__MSG_actionTitle__',
      default_icon: ICONS,
    },
    permissions: ['storage', 'activeTab', 'contextMenus'],
    host_permissions: HOST_PERMISSIONS,
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'userscript-plus@jae-jae.github.io',
              // data_collection_permissions needs Firefox 140+ (Android 142+).
              strict_min_version: '140.0',
              data_collection_permissions: {
                required: ['none'],
              },
            },
            gecko_android: {
              strict_min_version: '142.0',
            },
          },
        }
      : {}),
  }),
  zip: {
    artifactTemplate: 'userscript-plus-{{version}}-{{browser}}.zip',
    sourcesTemplate: 'userscript-plus-{{version}}-sources.zip',
  },
  vite: ({ mode }) => ({
    plugins: [preact()],
    define: {
      __USP_E2E__: JSON.stringify(mode === 'e2e'),
    },
    build: {
      rolldownOptions: {
        optimization: {
          inlineConst: false,
        },
      },
    },
  }),
  hooks: {
    // WXT takes action.default_title from the popup's <title>; use the localized message instead.
    'build:manifestGenerated': (_wxt, manifest) => {
      if (manifest.action) manifest.action.default_title = '__MSG_actionTitle__'
    },
    'vite:build:extendConfig': (_entrypoints, config) => {
      stripUnimportPlugin(config.plugins)
    },
    'vite:devServer:extendConfig': (config) => {
      stripUnimportPlugin(config.plugins)
    },
  },
})
