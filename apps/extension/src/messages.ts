export interface HttpGetJsonRequest {
  type: 'http:getJson'
  url: string
  headers?: Record<string, string>
}

export interface TabsOpenRequest {
  type: 'tabs:open'
  url: string
  active?: boolean
}

export interface BadgeSetRequest {
  type: 'badge:set'
  total: number
  totalExact?: boolean
}

export type RuntimeRequest = HttpGetJsonRequest | TabsOpenRequest | BadgeSetRequest

export type HttpGetJsonResponse = { ok: true; data: unknown } | { ok: false; status: number; message: string }

export type SimpleResponse = { ok: true } | { ok: false; message: string }

export type ContentMessage = { type: 'panel:open' }

function isStringRecord(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return Object.values(value).every((entry) => typeof entry === 'string')
}

export function isRuntimeRequest(value: unknown): value is RuntimeRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>

  switch (record.type) {
    case 'http:getJson':
      return (
        typeof record.url === 'string' && (record.headers === undefined || isStringRecord(record.headers))
      )
    case 'tabs:open':
      return (
        typeof record.url === 'string' && (record.active === undefined || typeof record.active === 'boolean')
      )
    case 'badge:set':
      return (
        typeof record.total === 'number' &&
        Number.isFinite(record.total) &&
        record.total >= 0 &&
        (record.totalExact === undefined || typeof record.totalExact === 'boolean')
      )
    default:
      return false
  }
}

export function isContentMessage(value: unknown): value is ContentMessage {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return (value as Record<string, unknown>).type === 'panel:open'
}
