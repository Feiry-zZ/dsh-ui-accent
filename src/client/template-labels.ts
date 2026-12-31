import type { MessageKey } from './i18n/index.ts'
import type {
  ResolvedScheme,
  TemplateSource,
  TemplateTheme,
  TemplateView,
} from './types.ts'

/**
 * 取模板来源对应的文案键。
 * @param source - 系统或自定义。
 * @returns 文案键。
 */
export function sourceLabelKey(source: TemplateSource): MessageKey {
  return source === 'system' ? 'template.source.system' : 'template.source.custom'
}

/**
 * 取模板主题范围对应的文案键。
 * @param theme - 模板主题范围。
 * @returns 文案键。
 */
export function themeLabelKey(theme: TemplateTheme): MessageKey {
  switch (theme) {
    case 'follow':
      return 'template.theme.follow'
    case 'light':
      return 'template.theme.light'
    case 'dark':
      return 'template.theme.dark'
    case 'any':
      return 'template.theme.any'
  }
}

/**
 * 取色彩方案对应的文案键。
 * @param scheme - 最终色彩方案。
 * @returns 文案键。
 */
export function schemeLabelKey(scheme: ResolvedScheme): MessageKey {
  return scheme === 'light' ? 'template.scheme.light' : 'template.scheme.dark'
}

/**
 * 取预览底色对应的文案键。
 * @param scheme - 预览底色。
 * @returns 文案键。
 */
export function previewSchemeLabelKey(scheme: ResolvedScheme): MessageKey {
  return scheme === 'light' ? 'preview.scheme.light' : 'preview.scheme.dark'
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

/**
 * 取模板视图的主题范围。
 * @param template - 模板视图。
 * @returns 主题范围。
 */
export function templateTheme(template: TemplateView): TemplateTheme {
  return template.body.theme
}
