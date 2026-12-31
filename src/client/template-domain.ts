import { ACCENT_KEYS, cloneColors } from './colors.ts'
import type {
  ColorMap,
  CustomTemplateRecord,
  CustomTemplateTheme,
  PaletteKey,
  PartialColorMap,
  ResolvedScheme,
  TemplateBody,
  TemplateTheme,
  TemplateView,
  SingleTemplateBody,
} from './types.ts'

/** 默认系统模板的稳定 ID；由配置目录保证一定存在。 */
export const DEFAULT_TEMPLATE_ID = 'system.default'

/** 自定义模板 ID 前缀，避免与系统模板配置冲突。 */
export const CUSTOM_TEMPLATE_PREFIX = 'custom.'

/** 模板显示名称的最大码点数。 */
export const MAX_TEMPLATE_NAME_LENGTH = 32

/** 自定义模板可选的全部主题适用范围。 */
export const CUSTOM_TEMPLATE_THEMES: readonly CustomTemplateTheme[] = ['light', 'dark', 'any']

/**
 * 判断值是否为 DSH 最终色彩方案。
 * @param value - 待检查的值。
 * @returns 为 light 或 dark 时为 true。
 */
export function isResolvedScheme(value: unknown): value is ResolvedScheme {
  return value === 'light' || value === 'dark'
}

/**
 * 判断值是否可作为自定义模板主题范围。
 * @param value - 待检查的值。
 * @returns 为 light、dark 或 any 时为 true。
 */
export function isCustomTemplateTheme(value: unknown): value is CustomTemplateTheme {
  return value === 'light' || value === 'dark' || value === 'any'
}

/**
 * 判断值是否为模板主题范围。
 * @param value - 待检查的值。
 * @returns 为 follow、light、dark 或 any 时为 true。
 */
export function isTemplateTheme(value: unknown): value is TemplateTheme {
  return value === 'follow' || isCustomTemplateTheme(value)
}

/**
 * 归一化模板显示名称：去首尾空白、拒绝空名称与超长名称。
 * @param value - 用户输入或外部存储值。
 * @returns 可用名称；非法时返回 null。
 */
export function normalizeTemplateName(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim()
  if (trimmed === '' || Array.from(trimmed).length > MAX_TEMPLATE_NAME_LENGTH) {
    return null
  }
  return trimmed
}

/**
 * 判断模板主题范围是否覆盖某个最终色彩方案。
 * @param theme - 模板主题范围。
 * @param scheme - DSH 最终色彩方案。
 * @returns 可用时为 true。
 */
export function templateSupportsScheme(theme: TemplateTheme, scheme: ResolvedScheme): boolean {
  return theme === 'follow' || theme === 'any' || theme === scheme
}

/**
 * 取模板主体中当前最终主题使用的色板。
 * @param body - 模板主体。
 * @param scheme - DSH 最终色彩方案。
 * @returns 完整色板；模板不适用于该主题时为 null。
 */
export function resolveBodyPalette(body: TemplateBody, scheme: ResolvedScheme): ColorMap | null {
  if (body.theme === 'follow') {
    return body.palettes[scheme]
  }
  if (body.theme === 'any' || body.theme === scheme) {
    return body.colors
  }
  return null
}

/**
 * 取模板主体在某个主题下使用的色板键，用于系统和草稿定位。
 * @param body - 模板主体。
 * @param scheme - DSH 最终色彩方案。
 * @returns 色板键；不适用于该主题时为 null。
 */
export function resolvePaletteKey(body: TemplateBody, scheme: ResolvedScheme): PaletteKey | null {
  if (body.theme === 'follow') {
    return scheme
  }
  return body.theme === 'any' || body.theme === scheme ? 'single' : null
}

/**
 * 取模板主体的主题适用范围。
 * @param body - 模板主体。
 * @returns 主题适用范围。
 */
export function bodyTheme(body: TemplateBody): TemplateTheme {
  return body.theme
}

/**
 * 创建单色板模板主体。
 * @param theme - 自定义模板主题范围。
 * @param colors - 完整色板。
 * @returns 模板主体。
 */
export function createSingleBody(theme: CustomTemplateTheme, colors: ColorMap): SingleTemplateBody {
  return { theme, colors: cloneColors(colors) }
}

/**
 * 根据自定义模板记录构造统一模板主体。
 * @param record - 自定义模板记录。
 * @returns 单色板模板主体。
 */
export function customRecordBody(record: CustomTemplateRecord): SingleTemplateBody {
  return { theme: record.theme, colors: record.colors }
}

/**
 * 合并系统模板的原始色板与本地差异覆盖；缺失项沿用原始值，null 是覆盖值。
 * @param base - 配置原始色板。
 * @param override - 本地差异覆盖。
 * @returns 合并后的完整配色表。
 */
export function mergePalette(base: ColorMap, override: PartialColorMap | undefined): ColorMap {
  if (override === undefined) {
    return cloneColors(base)
  }
  const merged = cloneColors(base)
  for (const key of ACCENT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(override, key)) {
      continue
    }
    const value = override[key]
    if (value !== undefined) {
      merged[key] = value
    }
  }
  return merged
}

/**
 * 计算完整色板相对基线的差异；未变化的分类不出现在结果中。
 * @param base - 配置原始色板。
 * @param colors - 当前完整色板。
 * @returns 差异覆盖表。
 */
export function paletteDiff(base: ColorMap, colors: ColorMap): PartialColorMap {
  const diff: PartialColorMap = {}
  for (const key of ACCENT_KEYS) {
    if (colors[key] !== base[key]) {
      diff[key] = colors[key]
    }
  }
  return diff
}

/**
 * 判断差异表是否没有任何覆盖键。
 * @param diff - 差异覆盖表。
 * @returns 没有覆盖项时为 true。
 */
export function isEmptyDiff(diff: PartialColorMap): boolean {
  return Object.keys(diff).length === 0
}

/**
 * 取系统模板在指定语言下的名称，缺失时回落到中文、英文或模板 ID。
 * @param names - 配置中的多语言名称。
 * @param locale - 当前语言标识。
 * @param fallbackId - 全部名称都缺失时的兜底 ID。
 * @returns 展示名称。
 */
export function localizedSystemName(
  names: Readonly<Record<string, string>>,
  locale: string,
  fallbackId: string,
): string {
  const key = locale.toLowerCase().split('-')[0] ?? locale
  return names[key] ?? names['zh'] ?? names['en'] ?? Object.values(names)[0] ?? fallbackId
}

/**
 * 取模板视图的当前显示名称：本地改名优先，其次配置/自定义名称。
 * @param template - 统一模板视图。
 * @param locale - 当前语言标识。
 * @returns 展示名称。
 */
export function templateDisplayName(template: TemplateView, locale: string): string {
  if (template.source === 'custom') {
    return template.name
  }
  if (template.alias !== null) {
    return template.alias
  }
  return localizedSystemName(template.names, locale, template.id)
}

/**
 * 取模板视图的主题适用范围。
 * @param template - 统一模板视图。
 * @returns 主题适用范围。
 */
export function templateThemeOf(template: TemplateView): TemplateTheme {
  return template.body.theme
}

/**
 * 取模板视图的显示来源标记所需数据。
 * @param template - 统一模板视图。
 * @returns 来源。
 */
export function templateSourceOf(template: TemplateView): 'system' | 'custom' {
  return template.source
}
