/**
 * English messages: the source of truth for message keys.
 * Owned by the `ui` worker in wave 1; translated by the `i18n` worker in wave 2.
 * Plurals: add `key_one` / `key_other` variants and pass `{ count }`.
 */
export const en = {
  'app.name': 'Userscript+',
  'app.tagline': 'Userscripts for the site you are on',
} as const

export type MessageKey = keyof typeof en
export type Messages = Record<MessageKey, string>
