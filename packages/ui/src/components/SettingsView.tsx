import { useSignal } from '@preact/signals'
import {
  type AppServices,
  type BadgeCorner,
  type LocaleCode,
  type NotifyMode,
  SUPPORTED_LOCALES,
  type ThemeSetting,
} from '@usp/core'
import type { JSX } from 'preact'
import { isSourceEnabled } from '../utils/format'
import { AlertIcon, ArrowUpRightIcon, ChevronLeftIcon, CloseIcon, SmartphoneIcon } from './Icons'

const TIDE_URL_ZH = 'https://tide.1team.top/zh/'
const TIDE_URL_EN = 'https://tide.1team.top/'

function getTideBrowserUrl(locale: LocaleCode): string {
  return locale === 'zh-CN' || locale === 'zh-TW' ? TIDE_URL_ZH : TIDE_URL_EN
}

interface SettingsViewProps {
  services: AppServices
  animateClass?: string
  onBack: () => void
}

const LOCALE_LABELS: Record<LocaleCode, string> = {
  en: 'English',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
  ja: '日本語',
  ru: 'Русский',
  fr: 'Français',
  tr: 'Türkçe',
  it: 'Italiano',
}

const THEMES: ReadonlyArray<{ value: ThemeSetting; labelKey: string }> = [
  { value: 'system', labelKey: 'settings.theme.system' },
  { value: 'light', labelKey: 'settings.theme.light' },
  { value: 'dark', labelKey: 'settings.theme.dark' },
]

const NOTIFY_MODES: ReadonlyArray<{ value: NotifyMode; labelKey: string }> = [
  { value: 'toast', labelKey: 'settings.notify.toast' },
  { value: 'badge', labelKey: 'settings.notify.badge' },
  { value: 'silent', labelKey: 'settings.notify.silent' },
]

const CORNERS: ReadonlyArray<{ value: BadgeCorner; labelKey: string }> = [
  { value: 'tl', labelKey: 'settings.badge.corner.tl' },
  { value: 'tr', labelKey: 'settings.badge.corner.tr' },
  { value: 'bl', labelKey: 'settings.badge.corner.bl' },
  { value: 'br', labelKey: 'settings.badge.corner.br' },
]

export function SettingsView({ services, animateClass, onBack }: SettingsViewProps): JSX.Element {
  const settings = services.settings.value.value
  const { i18n } = services

  const pendingNsfwSourceId = useSignal<string | null>(null)
  const confirmReset = useSignal(false)

  const handleToastSecondsChange = (raw: string) => {
    const parsed = Number.parseInt(raw, 10)
    if (Number.isNaN(parsed)) return
    const clamped = Math.max(3, Math.min(30, parsed))
    void services.settings.update({
      notify: {
        ...settings.notify,
        toastSeconds: clamped,
      },
    })
  }

  const handleSourceToggle = (sourceId: string, nsfw: boolean, currentlyEnabled: boolean) => {
    if (!currentlyEnabled && nsfw) {
      pendingNsfwSourceId.value = sourceId
      return
    }
    if (pendingNsfwSourceId.value === sourceId) {
      pendingNsfwSourceId.value = null
    }
    void services.settings.update({
      enabledSources: {
        ...settings.enabledSources,
        [sourceId]: !currentlyEnabled,
      },
    })
  }

  const confirmEnableNsfw = (sourceId: string) => {
    pendingNsfwSourceId.value = null
    void services.settings.update({
      enabledSources: {
        ...settings.enabledSources,
        [sourceId]: true,
      },
    })
  }

  const removeHiddenHost = (host: string) => {
    void services.settings.update({
      disabledHosts: settings.disabledHosts.filter((h) => h !== host),
    })
  }

  const handleConfirmReset = () => {
    confirmReset.value = false
    pendingNsfwSourceId.value = null
    void services.settings.reset()
  }

  const tideUrl = getTideBrowserUrl(i18n.locale.value)

  const handleOpenTide = (event: MouseEvent) => {
    event.preventDefault()
    services.openUrl(tideUrl)
  }

  return (
    <div class={['usp-settings', animateClass].filter(Boolean).join(' ')}>
      <div class="usp-settings-nav">
        <button type="button" class="usp-btn usp-btn--ghost usp-btn--sm" onClick={onBack}>
          <ChevronLeftIcon size={15} />
          <span>{i18n.t('settings.back')}</span>
        </button>
        <h2 class="usp-settings-heading">{i18n.t('settings.title')}</h2>
      </div>

      <section class="usp-settings-group">
        <div class="usp-setting-row">
          <span class="usp-setting-label">{i18n.t('settings.theme')}</span>
          <fieldset class="usp-segmented" aria-label={i18n.t('settings.theme')}>
            {THEMES.map((item) => (
              <button
                key={item.value}
                type="button"
                class="usp-seg-btn"
                aria-pressed={settings.theme === item.value ? 'true' : 'false'}
                onClick={() => void services.settings.update({ theme: item.value })}
              >
                {i18n.t(item.labelKey)}
              </button>
            ))}
          </fieldset>
        </div>

        <div class="usp-setting-row">
          <label class="usp-setting-label" for="usp-language-select">
            {i18n.t('settings.language')}
          </label>
          <select
            id="usp-language-select"
            class="usp-select"
            value={settings.language}
            onChange={(e) =>
              void services.settings.update({
                language: (e.currentTarget as HTMLSelectElement).value as 'auto' | LocaleCode,
              })
            }
          >
            <option value="auto">{i18n.t('settings.language.auto')}</option>
            {SUPPORTED_LOCALES.map((code) => (
              <option key={code} value={code}>
                {LOCALE_LABELS[code]}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section class="usp-settings-group">
        <div class="usp-setting-row">
          <span class="usp-setting-label">{i18n.t('settings.notify.mode')}</span>
          <fieldset class="usp-segmented" aria-label={i18n.t('settings.notify.mode')}>
            {NOTIFY_MODES.map((item) => (
              <button
                key={item.value}
                type="button"
                class="usp-seg-btn"
                aria-pressed={settings.notify.mode === item.value ? 'true' : 'false'}
                onClick={() =>
                  void services.settings.update({
                    notify: {
                      ...settings.notify,
                      mode: item.value,
                    },
                  })
                }
              >
                {i18n.t(item.labelKey)}
              </button>
            ))}
          </fieldset>
        </div>

        <div class="usp-setting-row">
          <label class="usp-setting-label" for="usp-toast-seconds">
            {i18n.t('settings.notify.toastSeconds')}
          </label>
          <input
            id="usp-toast-seconds"
            type="number"
            min={3}
            max={30}
            class="usp-number-input"
            value={settings.notify.toastSeconds}
            onChange={(e) => handleToastSecondsChange((e.currentTarget as HTMLInputElement).value)}
          />
        </div>

        <div class="usp-setting-row">
          <span class="usp-setting-label">{i18n.t('settings.badge.corner')}</span>
          <fieldset class="usp-segmented" aria-label={i18n.t('settings.badge.corner')}>
            {CORNERS.map((item) => (
              <button
                key={item.value}
                type="button"
                class="usp-seg-btn"
                aria-pressed={settings.badge.corner === item.value ? 'true' : 'false'}
                onClick={() =>
                  void services.settings.update({
                    badge: {
                      ...settings.badge,
                      corner: item.value,
                    },
                  })
                }
              >
                {i18n.t(item.labelKey)}
              </button>
            ))}
          </fieldset>
        </div>
      </section>

      <section class="usp-settings-group">
        <span class="usp-setting-section-title">{i18n.t('settings.sources')}</span>
        {services.sources.map((source) => {
          const enabled = isSourceEnabled(settings, source)
          const awaitingConfirm = pendingNsfwSourceId.value === source.id
          return (
            <div key={source.id} class="usp-source-item">
              <div class="usp-source-row">
                <div class="usp-source-info">
                  <label class="usp-toggle">
                    <input
                      type="checkbox"
                      checked={enabled}
                      aria-label={source.name}
                      onChange={() => handleSourceToggle(source.id, source.nsfw, enabled)}
                    />
                    <span>{source.name}</span>
                  </label>
                  {source.nsfw && (
                    <span class="usp-nsfw-pill" title={i18n.t('settings.sources.nsfwTitle')}>
                      {i18n.t('settings.sources.nsfwBadge')}
                    </span>
                  )}
                </div>
              </div>

              {awaitingConfirm && (
                <div class="usp-confirm-box" role="alert">
                  <span class="usp-banner-text">
                    <AlertIcon size={15} />
                    <span>{i18n.t('settings.sources.nsfwMessage', { source: source.name })}</span>
                  </span>
                  <div class="usp-confirm-actions">
                    <button
                      type="button"
                      class="usp-btn usp-btn--accent usp-btn--sm"
                      onClick={() => confirmEnableNsfw(source.id)}
                    >
                      {i18n.t('settings.sources.nsfwConfirm')}
                    </button>
                    <button
                      type="button"
                      class="usp-btn usp-btn--secondary usp-btn--sm"
                      onClick={() => {
                        pendingNsfwSourceId.value = null
                      }}
                    >
                      {i18n.t('settings.sources.cancel')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </section>

      <section class="usp-settings-group">
        <span class="usp-setting-section-title">{i18n.t('settings.hiddenSites')}</span>
        {settings.disabledHosts.length === 0 ? (
          <span class="usp-hidden-empty">{i18n.t('settings.hiddenSites.empty')}</span>
        ) : (
          <div class="usp-hidden-list">
            {settings.disabledHosts.map((host) => (
              <div key={host} class="usp-hidden-item">
                <span>{host}</span>
                <button
                  type="button"
                  class="usp-icon-btn"
                  aria-label={i18n.t('settings.hiddenSites.remove', { host })}
                  onClick={() => removeHiddenHost(host)}
                >
                  <CloseIcon size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <section class="usp-settings-group">
        <a
          href={tideUrl}
          target="_blank"
          rel="noopener noreferrer"
          class="usp-promo-link"
          onClick={handleOpenTide}
        >
          <span class="usp-promo-icon" aria-hidden="true">
            <SmartphoneIcon size={15} />
          </span>
          <span class="usp-promo-body">
            <span class="usp-promo-title">{i18n.t('settings.mobile.tideTitle')}</span>
            <span class="usp-promo-desc">{i18n.t('settings.mobile.tideDesc')}</span>
          </span>
          <span class="usp-promo-arrow" aria-hidden="true">
            <ArrowUpRightIcon size={15} />
          </span>
        </a>
      </section>

      <section class="usp-settings-group">
        {!confirmReset.value ? (
          <div class="usp-setting-row">
            <button
              type="button"
              class="usp-btn usp-btn--danger-outline"
              onClick={() => {
                confirmReset.value = true
              }}
            >
              {i18n.t('settings.reset')}
            </button>
          </div>
        ) : (
          <div class="usp-confirm-box usp-confirm-box--danger" role="alert">
            <span class="usp-banner-text">{i18n.t('settings.reset.confirmTitle')}</span>
            <div class="usp-confirm-actions">
              <button type="button" class="usp-btn usp-btn--danger usp-btn--sm" onClick={handleConfirmReset}>
                {i18n.t('settings.reset.confirm')}
              </button>
              <button
                type="button"
                class="usp-btn usp-btn--secondary usp-btn--sm"
                onClick={() => {
                  confirmReset.value = false
                }}
              >
                {i18n.t('settings.reset.cancel')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  )
}
