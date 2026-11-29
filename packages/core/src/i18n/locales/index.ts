import type { LocaleCode } from '../../types'
import { en, type Messages } from './en'
import fr from './fr'
import it from './it'
import ja from './ja'
import ru from './ru'
import tr from './tr'
import zhCN from './zh-CN'
import zhTW from './zh-TW'

export { en }

/** Message catalogs by locale. English is complete; others may be partial. */
export const catalogs: Record<LocaleCode, Partial<Messages>> = {
  en,
  'zh-CN': zhCN,
  'zh-TW': zhTW,
  ja,
  ru,
  fr,
  tr,
  it,
}
