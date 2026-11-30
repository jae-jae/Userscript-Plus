import type { NotifyMode, ThemeSetting } from '@usp/core'
import { type MountedApp, mountApp } from '../src/index'
import { createFakeServices } from '../src/testing/fake-services'
import { generateRealisticScripts } from './mock-data'

const scripts = generateRealisticScripts(450)
const logEl = document.getElementById('action-log') as HTMLPreElement
const controlsEl = document.getElementById('controls') as HTMLDivElement
const popupHostWrapper = document.getElementById('popup-container') as HTMLDivElement
const pageHostEl = document.getElementById('usp-shadow-host') as HTMLDivElement
const pageShadow = pageHostEl.attachShadow({ mode: 'open' })

function log(msg: string) {
  const line = `[${new Date().toLocaleTimeString()}] ${msg}`
  logEl.textContent = `${line}\n${logEl.textContent ?? ''}`.slice(0, 4000)
}

const services = createFakeServices({
  host: 'gist.github.com',
  domain: 'github.com',
  scripts,
  pageSize: 50,
  sources: [
    { id: 'greasyfork', name: 'Greasy Fork', nsfw: false, defaultEnabled: true },
    { id: 'openuserjs', name: 'OpenUserJS', nsfw: false, defaultEnabled: true },
    { id: 'sleazyfork', name: 'Sleazy Fork', nsfw: true, defaultEnabled: false },
  ],
  onInstall(script) {
    log(`INSTALL: ${script.name} (${script.installUrl})`)
  },
  onOpenUrl(url) {
    log(`OPEN URL: ${url}`)
  },
})

let currentMode: 'page' | 'popup' = 'page'
let popupWidth = 420
let app: MountedApp | null = null
let popupHostEl: HTMLDivElement | null = null

async function mountPlayground(initiallyOpen = false) {
  app?.destroy()
  app = null
  popupHostWrapper.innerHTML = ''
  popupHostEl = null

  await services.catalog.init()

  if (currentMode === 'popup') {
    const frame = document.createElement('div')
    frame.className = 'popup-frame'
    frame.style.width = `${popupWidth}px`
    frame.style.height = '620px'
    popupHostEl = document.createElement('div')
    popupHostEl.style.width = '100%'
    popupHostEl.style.height = '100%'
    frame.appendChild(popupHostEl)
    popupHostWrapper.appendChild(frame)
    const shadow = popupHostEl.attachShadow({ mode: 'open' })
    app = mountApp(shadow, services, { mode: 'popup' })
    log(`Mounted in popup mode (${popupWidth}px)`)
  } else {
    app = mountApp(pageShadow, services, { mode: 'page', initiallyOpen })
    log(`Mounted in page mode (notify=${services.settings.value.value.notify.mode})`)
  }
}

function makeSelect<T extends string>(labelText: string, options: T[], value: T, onChange: (v: T) => void) {
  const label = document.createElement('label')
  label.textContent = `${labelText}: `
  const select = document.createElement('select')
  for (const opt of options) {
    const el = document.createElement('option')
    el.value = opt
    el.textContent = opt
    if (opt === value) el.selected = true
    select.appendChild(el)
  }
  select.addEventListener('change', () => onChange(select.value as T))
  label.appendChild(select)
  return label
}

function makeButton(text: string, onClick: () => void) {
  const btn = document.createElement('button')
  btn.type = 'button'
  btn.textContent = text
  btn.addEventListener('click', onClick)
  return btn
}

controlsEl.appendChild(
  makeSelect<'page' | 'popup'>('Mode', ['page', 'popup'], currentMode, (val) => {
    currentMode = val
    void mountPlayground(false)
  }),
)

controlsEl.appendChild(
  makeSelect<ThemeSetting>('Theme', ['system', 'light', 'dark'], 'system', (val) => {
    void services.settings.update({ theme: val })
    log(`Theme -> ${val}`)
  }),
)

controlsEl.appendChild(
  makeSelect<NotifyMode>('Notify', ['toast', 'badge', 'silent'], 'toast', (val) => {
    void services.settings.update({
      notify: { ...services.settings.value.value.notify, mode: val },
    })
    if (currentMode === 'page') void mountPlayground(false)
  }),
)

controlsEl.appendChild(
  makeSelect<string>('Popup Width', ['360', '420', '760'], '420', (val) => {
    popupWidth = Number(val)
    if (currentMode === 'popup') {
      void mountPlayground(false)
    }
  }),
)

controlsEl.appendChild(
  makeSelect<string>(
    'Network Sim',
    ['normal', 'slow-1200ms', 'partial-fail', 'all-fail'],
    'normal',
    (val) => {
      if (val === 'normal') {
        services.setDelayMs(0)
        services.setFailingSources([])
      } else if (val === 'slow-1200ms') {
        services.setDelayMs(1200)
        services.setFailingSources([])
      } else if (val === 'partial-fail') {
        services.setDelayMs(200)
        services.setFailingSources(['openuserjs'])
      } else {
        services.setDelayMs(200)
        services.setFailingSources(['greasyfork', 'openuserjs', 'sleazyfork'])
      }
      log(`Network simulation -> ${val}; reloading catalog...`)
      void services.catalog.reload()
    },
  ),
)

controlsEl.appendChild(
  makeSelect<string>(
    'Exact Total',
    ['immediate', 'delay-1500ms', 'delay-3000ms', 'pending-manual'],
    'immediate',
    (val) => {
      if (val === 'immediate') {
        services.setExactTotalDelayMs(0)
      } else if (val === 'delay-1500ms') {
        services.setExactTotalDelayMs(1500)
      } else if (val === 'delay-3000ms') {
        services.setExactTotalDelayMs(3000)
      } else {
        services.setExactTotalDelayMs(-1)
      }
      log(`Exact total mode -> ${val}; reloading catalog...`)
      void services.catalog.reload()
    },
  ),
)

controlsEl.appendChild(
  makeButton('Resolve Exact', () => {
    services.resolveExactTotal()
    log('Resolved exact total manually')
  }),
)

controlsEl.appendChild(makeButton('Open', () => app?.open()))
controlsEl.appendChild(makeButton('Close', () => app?.close()))
controlsEl.appendChild(makeButton('Toggle', () => app?.toggle()))
controlsEl.appendChild(
  makeButton('Remount', () => {
    void mountPlayground(false)
  }),
)

void mountPlayground(false)
