import { useSignal } from '@preact/signals'
import type { AppServices, UserScript } from '@usp/core'
import type { JSX } from 'preact'
import { useEffect, useRef } from 'preact/hooks'
import { formatBytes, isSafeHttpUrl } from '../utils/format'
import {
  ChevronDownIcon,
  ChevronUpIcon,
  ClockIcon,
  DownloadIcon,
  ExternalLinkIcon,
  ThumbUpIcon,
  UserIcon,
} from './Icons'

interface ScriptCardProps {
  script: UserScript
  services: AppServices
  sourceName: string | undefined
  showSourceChip: boolean
}

export function ScriptCard({ script, services, sourceName, showSourceChip }: ScriptCardProps): JSX.Element {
  const { i18n } = services
  const descExpanded = useSignal(false)
  const detailsOpen = useSignal(false)
  const descOverflowing = useSignal(false)
  const descRef = useRef<HTMLParagraphElement>(null)

  useEffect(() => {
    const el = descRef.current
    if (!el) return
    const overflows = el.scrollHeight > el.clientHeight + 1 || script.description.length > 120
    descOverflowing.value = overflows
  }, [script.description])

  const openExternal = (event: Event, url: string) => {
    event.preventDefault()
    services.openUrl(url)
  }

  const safeScriptUrl = isSafeHttpUrl(script.url) ? script.url : '#'
  const safeSupportUrl = isSafeHttpUrl(script.supportUrl) ? script.supportUrl : undefined

  const dailyCompact = i18n.formatNumber(script.dailyInstalls, { compact: true })
  const dailyFull = i18n.formatNumber(script.dailyInstalls)
  const totalCompact = i18n.formatNumber(script.totalInstalls, { compact: true })
  const totalFull = i18n.formatNumber(script.totalInstalls)

  const goodCount = i18n.formatNumber(script.ratings.good)
  const okCount = i18n.formatNumber(script.ratings.ok)
  const badCount = i18n.formatNumber(script.ratings.bad)

  const updatedRel = i18n.formatRelative(script.updatedAt)
  const updatedFull = i18n.formatDate(script.updatedAt)
  const createdFull = i18n.formatDate(script.createdAt)

  const hasLongDescription = descOverflowing.value || script.description.length > 120

  return (
    <li class="usp-card">
      <div class="usp-card-top">
        <div class="usp-card-title-wrap">
          {showSourceChip && sourceName && (
            <div class="usp-card-badges">
              <span class="usp-source-chip">{sourceName}</span>
            </div>
          )}
          <a href={safeScriptUrl} class="usp-card-name" onClick={(e) => openExternal(e, script.url)}>
            <span>{script.name}</span>
            <ExternalLinkIcon size={13} />
          </a>
        </div>

        <div class="usp-card-actions">
          <button
            type="button"
            class="usp-btn usp-btn--primary usp-btn--sm"
            title={i18n.t('card.installAria', { name: script.name })}
            onClick={() => services.install(script)}
          >
            <DownloadIcon size={14} />
            <span>{i18n.t('card.install')}</span>
          </button>
        </div>
      </div>

      {script.description && (
        <>
          <p
            ref={descRef}
            class={descExpanded.value ? 'usp-card-desc' : 'usp-card-desc usp-card-desc--clamped'}
          >
            {script.description}
          </p>
          {hasLongDescription && (
            <button
              type="button"
              class="usp-text-link"
              onClick={() => {
                descExpanded.value = !descExpanded.value
              }}
            >
              {descExpanded.value ? i18n.t('card.less') : i18n.t('card.more')}
            </button>
          )}
        </>
      )}

      <div class="usp-card-authors">
        <UserIcon size={13} />
        {script.authors.length > 0 ? (
          script.authors.map((author, idx) => (
            <span key={`${author.name}-${idx}`}>
              {idx > 0 && ', '}
              <a
                href={isSafeHttpUrl(author.url) ? author.url : '#'}
                class="usp-author-link"
                onClick={(e) => openExternal(e, author.url)}
              >
                {author.name}
              </a>
            </span>
          ))
        ) : (
          <span>{i18n.t('card.unknownAuthor')}</span>
        )}
      </div>

      <div class="usp-card-meta">
        <span class="usp-meta-item">{i18n.t('card.version', { version: script.version })}</span>

        <span class="usp-meta-item" title={i18n.t('card.dailyInstallsTitle', { count: dailyFull })}>
          {i18n.t('card.dailyInstalls', { count: dailyCompact })}
        </span>

        <span class="usp-meta-item" title={i18n.t('card.totalInstallsTitle', { count: totalFull })}>
          <DownloadIcon size={12} />
          {i18n.t('card.totalInstalls', { count: totalCompact })}
        </span>

        <span
          class="usp-meta-item usp-ratings"
          title={i18n.t('card.ratingsTitle', {
            good: goodCount,
            ok: okCount,
            bad: badCount,
          })}
        >
          <ThumbUpIcon size={12} />
          <span class="usp-rating-good">{goodCount}</span>
          <span>/</span>
          <span>{okCount}</span>
          <span>/</span>
          <span class="usp-rating-bad">{badCount}</span>
        </span>

        <span class="usp-meta-item" title={updatedFull}>
          <ClockIcon size={12} />
          {i18n.t('card.updated', { relative: updatedRel })}
        </span>

        {script.locale && <span class="usp-meta-tag">{script.locale}</span>}
        {script.license && <span class="usp-meta-tag">{script.license}</span>}
      </div>

      <button
        type="button"
        class="usp-card-details-toggle"
        aria-expanded={detailsOpen.value ? 'true' : 'false'}
        onClick={() => {
          detailsOpen.value = !detailsOpen.value
        }}
      >
        {detailsOpen.value ? <ChevronUpIcon size={13} /> : <ChevronDownIcon size={13} />}
        <span>{i18n.t('card.details')}</span>
      </button>

      {detailsOpen.value && (
        <div class="usp-card-details">
          <span class="usp-detail-pair">
            <span>{i18n.t('card.created')}:</span>
            <strong>{createdFull}</strong>
          </span>

          {script.codeSize !== undefined && (
            <span class="usp-detail-pair">
              <span>{i18n.t('card.codeSize')}:</span>
              <strong>{formatBytes(script.codeSize, i18n)}</strong>
            </span>
          )}

          {script.supportUrl && (
            <a
              href={safeSupportUrl ?? '#'}
              class="usp-text-link"
              onClick={(e) => openExternal(e, script.supportUrl ?? '')}
            >
              {i18n.t('card.support')}
            </a>
          )}

          <a href={safeScriptUrl} class="usp-text-link" onClick={(e) => openExternal(e, script.url)}>
            {i18n.t('card.sourcePage')}
          </a>
        </div>
      )}
    </li>
  )
}
