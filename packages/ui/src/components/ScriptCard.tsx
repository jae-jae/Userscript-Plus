import { useSignal } from '@preact/signals'
import type { AppServices, UserScript } from '@usp/core'
import type { JSX } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { formatBytes, getFreshness, getRatingPercent, isSafeHttpUrl } from '../utils/format'
import { CheckIcon, ChevronRightIcon, DownloadIcon } from './Icons'

interface ScriptCardProps {
  script: UserScript
  services: AppServices
  sourceName: string | undefined
  showSourceChip: boolean
  isOpen: boolean
  isNarrow: boolean
  staggerIndex: number | null
  leaving: boolean
  onToggle: () => void
  rowRef: (el: HTMLLIElement | null) => void
}

type InstallPhase = 'idle' | 'busy' | 'done'

export function ScriptCard({
  script,
  services,
  sourceName,
  showSourceChip,
  isOpen,
  isNarrow,
  staggerIndex,
  leaving,
  onToggle,
  rowRef,
}: ScriptCardProps): JSX.Element {
  const { i18n } = services
  const installPhase = useSignal<InstallPhase>('idle')
  const busyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const doneTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    return () => {
      if (busyTimerRef.current !== null) clearTimeout(busyTimerRef.current)
      if (doneTimerRef.current !== null) clearTimeout(doneTimerRef.current)
    }
  }, [])

  const openExternal = (event: Event, url: string | undefined) => {
    event.preventDefault()
    event.stopPropagation()
    if (!isSafeHttpUrl(url)) return
    services.openUrl(url)
  }

  const safeScriptUrl = isSafeHttpUrl(script.url) ? script.url : undefined
  const safeInstallUrl = isSafeHttpUrl(script.installUrl) ? script.installUrl : undefined
  const safeSupportUrl = isSafeHttpUrl(script.supportUrl) ? script.supportUrl : undefined

  const dailyCompact = i18n.formatNumber(script.dailyInstalls, { compact: true })
  const dailyFull = i18n.formatNumber(script.dailyInstalls)
  const totalCompact = i18n.formatNumber(script.totalInstalls, { compact: true })
  const totalFull = i18n.formatNumber(script.totalInstalls)

  const goodCount = i18n.formatNumber(script.ratings.good)
  const okCount = i18n.formatNumber(script.ratings.ok)
  const badCount = i18n.formatNumber(script.ratings.bad)
  const ratingPct = getRatingPercent(script.ratings)

  const freshness = getFreshness(script.updatedAt)
  const updatedRel = i18n.formatRelative(script.updatedAt)
  const updatedFull = i18n.formatDate(script.updatedAt)
  const createdFull = i18n.formatDate(script.createdAt)

  const authorNames =
    script.authors.length > 0 ? script.authors.map((a) => a.name).join(', ') : i18n.t('card.unknownAuthor')

  const handleInstallClick = (event: MouseEvent) => {
    event.stopPropagation()
    if (!safeInstallUrl || installPhase.value === 'busy') return

    services.install(script)

    if (busyTimerRef.current !== null) clearTimeout(busyTimerRef.current)
    if (doneTimerRef.current !== null) clearTimeout(doneTimerRef.current)

    installPhase.value = 'busy'
    busyTimerRef.current = setTimeout(() => {
      busyTimerRef.current = null
      installPhase.value = 'done'
      doneTimerRef.current = setTimeout(() => {
        doneTimerRef.current = null
        installPhase.value = 'idle'
      }, 2000)
    }, 600)
  }

  const handleRowClick = (event: MouseEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button')) return
    onToggle()
  }

  const handleRowKeyDown = (event: KeyboardEvent) => {
    const target = event.target as HTMLElement | null
    if (target?.closest('a, button')) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      onToggle()
    }
  }

  const rowClasses = [
    'usp-card',
    isOpen ? 'usp-card--open' : '',
    staggerIndex !== null ? 'usp-row--enter' : '',
    leaving ? 'usp-row--leave' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const installBtnClasses = [
    'usp-get',
    installPhase.value === 'busy' ? 'usp-get--busy' : '',
    installPhase.value === 'done' ? 'usp-get--done' : '',
  ]
    .filter(Boolean)
    .join(' ')

  const installLabel =
    installPhase.value === 'busy'
      ? i18n.t('card.opening')
      : installPhase.value === 'done'
        ? i18n.t('card.opened')
        : i18n.t('card.install')

  const installAriaLabel = safeInstallUrl
    ? i18n.t('card.installAria', { name: script.name })
    : i18n.t('card.installUnsafe')

  const narrowMetaText = i18n.t('card.narrowMeta', {
    daily: i18n.t('card.dailyInstalls', { count: dailyCompact }),
    total: totalCompact,
    rating: ratingPct === null ? '—' : `${ratingPct}%`,
    updated: updatedRel,
  })

  return (
    <li
      ref={rowRef}
      class={rowClasses}
      style={
        staggerIndex !== null ? ({ '--usp-i': staggerIndex } as Record<string, string | number>) : undefined
      }
      onClick={handleRowClick}
      onKeyDown={handleRowKeyDown}
    >
      <span
        class={`usp-dot usp-dot--${freshness}`}
        title={i18n.t('card.updatedDate', { date: updatedFull })}
        aria-hidden="true"
      />

      <div class="usp-row-main">
        <button
          type="button"
          class="usp-row-head usp-row-toggle"
          aria-expanded={isOpen ? 'true' : 'false'}
          onClick={onToggle}
        >
          <span class="usp-row-name">{script.name}</span>
          <span class="usp-row-authors">{authorNames}</span>
          <span class="usp-chev" aria-hidden="true">
            <ChevronRightIcon size={12} />
          </span>
        </button>

        {script.description && (
          <p class="usp-row-desc" title={script.description}>
            {script.description}
          </p>
        )}

        {isNarrow && <span class="usp-row-pm usp-mono">{narrowMetaText}</span>}

        <div class="usp-row-more" aria-hidden={isOpen ? 'false' : 'true'}>
          <div class="usp-row-more-inner">
            <div class="usp-row-meta">
              <span class="usp-mono">{i18n.t('card.version', { version: script.version })}</span>
              {script.license && <span>{script.license}</span>}
              {script.locale && <span>{script.locale}</span>}
              {showSourceChip && sourceName && <span>{sourceName}</span>}
              <span>
                {i18n.t('card.created')}: {createdFull}
              </span>
              {script.codeSize !== undefined && (
                <span class="usp-mono">
                  {i18n.t('card.codeSize')}: {formatBytes(script.codeSize, i18n)}
                </span>
              )}

              {safeScriptUrl ? (
                <a
                  href={safeScriptUrl}
                  tabIndex={isOpen ? undefined : -1}
                  onClick={(e) => openExternal(e, safeScriptUrl)}
                >
                  {i18n.t('card.sourcePage')}
                </a>
              ) : (
                <span>{i18n.t('card.sourcePage')}</span>
              )}

              {script.authors.map((author, idx) => {
                const safeAuthorUrl = isSafeHttpUrl(author.url) ? author.url : undefined
                return safeAuthorUrl ? (
                  <a
                    key={`${author.name}-${idx}`}
                    href={safeAuthorUrl}
                    tabIndex={isOpen ? undefined : -1}
                    onClick={(e) => openExternal(e, safeAuthorUrl)}
                  >
                    {author.name}
                  </a>
                ) : (
                  <span key={`${author.name}-${idx}`}>{author.name}</span>
                )
              })}

              {script.supportUrl &&
                (safeSupportUrl ? (
                  <a
                    href={safeSupportUrl}
                    tabIndex={isOpen ? undefined : -1}
                    onClick={(e) => openExternal(e, safeSupportUrl)}
                  >
                    {i18n.t('card.support')}
                  </a>
                ) : (
                  <span>{i18n.t('card.support')}</span>
                ))}
            </div>
          </div>
        </div>
      </div>

      {!isNarrow && (
        <>
          <span class="usp-row-num usp-mono" title={i18n.t('card.dailyInstallsTitle', { count: dailyFull })}>
            {dailyCompact}
          </span>

          <span class="usp-row-num usp-mono" title={i18n.t('card.totalInstallsTitle', { count: totalFull })}>
            {totalCompact}
          </span>

          <span
            class="usp-row-rate usp-mono"
            title={
              ratingPct === null
                ? i18n.t('card.noRatings')
                : i18n.t('card.ratingsTitle', {
                    good: goodCount,
                    ok: okCount,
                    bad: badCount,
                  })
            }
          >
            {ratingPct === null ? (
              <span class="usp-muted">—</span>
            ) : (
              <>
                <span>{ratingPct}%</span>
                <span class="usp-rate-bar" aria-hidden="true">
                  <span style={{ width: `${ratingPct}%` }} />
                </span>
              </>
            )}
          </span>

          <span class="usp-row-num usp-muted" title={updatedFull}>
            {updatedRel}
          </span>
        </>
      )}

      <button
        type="button"
        class={installBtnClasses}
        disabled={!safeInstallUrl}
        aria-label={installAriaLabel}
        title={installAriaLabel}
        onClick={handleInstallClick}
      >
        <span class="usp-get-ring" aria-hidden="true" />
        <span class="usp-get-ico" aria-hidden="true">
          {installPhase.value === 'done' ? <CheckIcon size={14} /> : <DownloadIcon size={14} />}
        </span>
        <span class="usp-get-lab">{installLabel}</span>
      </button>
    </li>
  )
}
