import type { MessageKey } from './i18n/index.ts'
import type { ResolvedScheme } from './types.ts'

/**
 * 取色彩方案对应的文案键。
 * @param scheme - 最终色彩方案。
 * @returns 文案键。
 */
export function schemeLabelKey(scheme: ResolvedScheme): MessageKey {
  return scheme === 'light' ? 'template.scheme.light' : 'template.scheme.dark'
}

/**
 * 替换文案里的 `{name}` 形式占位符。
 * @param message - 已翻译文案。
 * @param values - 占位符键值。
 * @returns 替换后的文案。
 */
export function formatMessage(message: string, values: Readonly<Record<string, string>>): string {
  return message.replace(/\{([a-zA-Z]+)\}/g, (full, key: string) => values[key] ?? full)
}
