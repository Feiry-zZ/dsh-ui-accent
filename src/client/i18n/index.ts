import { de } from './de.ts'
import { en } from './en.ts'
import { es } from './es.ts'
import { fr } from './fr.ts'
import { ja } from './ja.ts'
import { pt } from './pt.ts'
import { ru } from './ru.ts'
import { zh } from './zh.ts'
import type { MessageKey } from './zh.ts'

export type { MessageKey } from './zh.ts'

/** 支持的语言列表：顺序与 DSH 语言目录及历史注册顺序一致。 */
export const SUPPORTED_LOCALES = ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt'] as const

/** 支持的语言标识联合类型。 */
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number]

/** 单语言字典：键集与简体中文完全一致。 */
export type MessageDict = Record<MessageKey, string>

/** 翻译函数：只接受当前命名空间内的文案键。 */
export type TFunction = (key: MessageKey) => string

/** 全部语言字典：键集一致，与 DSH 支持的语言 id 一一对应。 */
export const DICTS: Record<SupportedLocale, MessageDict> = { zh, en, ja, es, fr, de, ru, pt }

/**
 * 从字典读取文案；运行时缺失键时回退到键名，避免渲染空字符串。
 * @param dict - 当前语言字典。
 * @param key - 文案键。
 * @returns 翻译后的文案。
 */
function translateFrom(dict: MessageDict, key: MessageKey): string {
  if (!Object.prototype.hasOwnProperty.call(dict, key)) {
    return key
  }
  return dict[key]
}

/**
 * 为指定语言创建翻译函数。
 * @param locale - 语言标识。
 * @returns 该语言的翻译函数。
 */
export function dictionaryTranslate(locale: SupportedLocale): TFunction {
  const dict = DICTS[locale]
  return key => translateFrom(dict, key)
}

/** 当前翻译函数未绑定 locale 时使用简体中文兜底。 */
export const fallbackTranslate: TFunction = key => translateFrom(DICTS.zh, key)
