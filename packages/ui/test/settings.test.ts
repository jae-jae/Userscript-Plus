import { fireEvent, waitFor, within } from '@testing-library/preact'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type MountedApp, mountApp } from '../src/index'
import { createFakeServices, makeFakeScript } from '../src/testing/fake-services'
import { setMockSystemDark } from './setup'

function mountInSettingsView(services: ReturnType<typeof createFakeServices>) {
  const host = document.createElement('div')
  document.body.appendChild(host)
  const app = mountApp(host, services, { mode: 'popup' })
  const root = host.querySelector('.usp-root') as HTMLElement
  const scope = within(root)
  fireEvent.click(scope.getByRole('button', { name: /Settings/i }))
  return { host, app, root, scope }
}

describe('settings view', () => {
  let mounted: MountedApp | null = null

  afterEach(() => {
    mounted?.destroy()
    mounted = null
  })

  it('switches theme and follows system matchMedia changes live', async () => {
    setMockSystemDark(false)
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { theme: 'system' },
    })
    await services.catalog.init()

    const { app, root, scope } = mountInSettingsView(services)
    mounted = app

    expect(root.getAttribute('data-theme')).toBe('system')
    expect(root.getAttribute('data-resolved-theme')).toBe('light')

    setMockSystemDark(true)
    await waitFor(() => {
      expect(root.getAttribute('data-resolved-theme')).toBe('dark')
    })

    fireEvent.click(scope.getByRole('button', { name: 'Light' }))
    await waitFor(() => {
      expect(root.getAttribute('data-theme')).toBe('light')
      expect(root.getAttribute('data-resolved-theme')).toBe('light')
    })

    fireEvent.click(scope.getByRole('button', { name: 'Dark' }))
    await waitFor(() => {
      expect(root.getAttribute('data-theme')).toBe('dark')
      expect(root.getAttribute('data-resolved-theme')).toBe('dark')
    })
  })

  it('updates language, notification mode, toast seconds, and badge corner', async () => {
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
    })
    await services.catalog.init()

    const { app, scope } = mountInSettingsView(services)
    mounted = app

    const langSelect = scope.getByRole('combobox', { name: /Language/i })
    fireEvent.change(langSelect, { target: { value: 'ja' } })
    expect(services.settings.value.value.language).toBe('ja')
    expect(services.i18n.locale.value).toBe('ja')

    fireEvent.click(scope.getByRole('button', { name: 'Show nothing (open from the menu)' }))
    expect(services.settings.value.value.notify.mode).toBe('silent')

    const secondsInput = scope.getByRole('spinbutton', { name: /Countdown \(seconds\)/i })
    fireEvent.change(secondsInput, { target: { value: '12' } })
    expect(services.settings.value.value.notify.toastSeconds).toBe(12)

    fireEvent.click(scope.getByRole('button', { name: 'Top left' }))
    expect(services.settings.value.value.badge.corner).toBe('tl')
  })

  it('requires adult-content confirmation before enabling an NSFW source', async () => {
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      sources: [
        { id: 'greasyfork', name: 'Greasy Fork', nsfw: false, defaultEnabled: true },
        { id: 'sleazyfork', name: 'Sleazy Fork', nsfw: true, defaultEnabled: false },
      ],
    })
    await services.catalog.init()

    const { app, scope } = mountInSettingsView(services)
    mounted = app

    const nsfwToggle = scope.getByRole('checkbox', { name: 'Sleazy Fork' }) as HTMLInputElement
    expect(nsfwToggle.checked).toBe(false)

    // Clicking NSFW checkbox shows warning instead of enabling immediately
    fireEvent.click(nsfwToggle)
    expect(services.settings.value.value.enabledSources.sleazyfork).toBeUndefined()
    expect(scope.getByText(/adult content \(NSFW\)/i)).not.toBeNull()

    // Cancelling keeps it disabled
    fireEvent.click(scope.getByRole('button', { name: 'Cancel' }))
    expect(scope.queryByText(/adult content \(NSFW\)/i)).toBeNull()
    expect(services.settings.value.value.enabledSources.sleazyfork).toBeUndefined()

    // Confirming enables it
    fireEvent.click(nsfwToggle)
    fireEvent.click(scope.getByRole('button', { name: 'Enable' }))
    await waitFor(() => {
      expect(services.settings.value.value.enabledSources.sleazyfork).toBe(true)
    })
  })

  it('removes hidden sites and resets all settings with confirmation', async () => {
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: {
        theme: 'dark',
        disabledHosts: ['foo.com', 'bar.org'],
      },
    })
    const resetSpy = vi.spyOn(services.settings, 'reset')
    await services.catalog.init()

    const { app, scope } = mountInSettingsView(services)
    mounted = app

    fireEvent.click(scope.getByRole('button', { name: 'Remove foo.com' }))
    await waitFor(() => {
      expect(services.settings.value.value.disabledHosts).toEqual(['bar.org'])
    })

    // Reset requires confirm step
    fireEvent.click(scope.getByRole('button', { name: /Reset all settings/i }))
    expect(resetSpy).not.toHaveBeenCalled()

    fireEvent.click(scope.getByRole('button', { name: /Confirm reset/i }))
    await waitFor(() => {
      expect(resetSpy).toHaveBeenCalledTimes(1)
      expect(services.settings.value.value.theme).toBe('system')
      expect(services.settings.value.value.disabledHosts).toEqual([])
    })
  })

  it('renders Tide Browser recommendation with locale-aware URL and opens it via services.openUrl', async () => {
    const services = createFakeServices({
      scripts: [makeFakeScript(0)],
      initialSettings: { language: 'en' },
    })
    await services.catalog.init()

    const { app, scope } = mountInSettingsView(services)
    mounted = app

    const promoLink = scope.getByRole('link', {
      name: /Run userscripts on iPhone & iPad → Tide Browser/i,
    }) as HTMLAnchorElement
    expect(promoLink.getAttribute('href')).toBe('https://tide.1team.top/')
    expect(promoLink.getAttribute('target')).toBe('_blank')
    expect(promoLink.getAttribute('rel')).toBe('noopener noreferrer')
    expect(scope.getByText(/Free, ad-free native iOS & iPadOS browser/i)).not.toBeNull()

    fireEvent.click(promoLink)
    expect(services.openedUrls).toEqual(['https://tide.1team.top/'])

    const langSelect = scope.getByRole('combobox', { name: /Language/i })
    fireEvent.change(langSelect, { target: { value: 'zh-CN' } })
    await waitFor(() => {
      expect(promoLink.getAttribute('href')).toBe('https://tide.1team.top/zh/')
    })

    fireEvent.click(promoLink)
    expect(services.openedUrls).toEqual(['https://tide.1team.top/', 'https://tide.1team.top/zh/'])

    fireEvent.change(langSelect, { target: { value: 'zh-TW' } })
    await waitFor(() => {
      expect(promoLink.getAttribute('href')).toBe('https://tide.1team.top/zh/')
    })

    fireEvent.change(langSelect, { target: { value: 'ja' } })
    await waitFor(() => {
      expect(promoLink.getAttribute('href')).toBe('https://tide.1team.top/')
    })

    fireEvent.click(promoLink)
    expect(services.openedUrls).toEqual([
      'https://tide.1team.top/',
      'https://tide.1team.top/zh/',
      'https://tide.1team.top/',
    ])
  })
})
