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
}

export type RuntimeRequest = HttpGetJsonRequest | TabsOpenRequest | BadgeSetRequest

export type HttpGetJsonResponse = { ok: true; data: unknown } | { ok: false; status: number; message: string }

export type SimpleResponse = { ok: true } | { ok: false; message: string }

export type ContentMessage = { type: 'panel:open' }

const RUNTIME_TYPES = new Set<RuntimeRequest['type']>(['http:getJson', 'tabs:open', 'badge:set'])

export function isRuntimeRequest(value: unknown): value is RuntimeRequest {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  const record = value as Record<string, unknown>
  return typeof record.type === 'string' && RUNTIME_TYPES.has(record.type as RuntimeRequest['type'])
}

export function isContentMessage(value: unknown): value is ContentMessage {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false
  return (value as Record<string, unknown>).type === 'panel:open'
}
