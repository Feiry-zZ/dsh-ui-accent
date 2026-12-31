import { ACCENT_KEYS, cloneColors } from './colors.ts'
import type {
  ColorMap,
  PartialColorMap,
  ResolvedScheme,
  SystemOverrides,
  TemplateScheme,
  TemplateView,
} from './types.ts'

/** 浅色与深色默认系统模板的稳定 ID；由配置目录保证成对存在。 */
export const DEFAULT_TEMPLATE_IDS: Readonly<Record<ResolvedScheme, string>> = Object.freeze({
  light: 'system.default.light',
  dark: 'system.default.dark',
})

/** 自定义模板 ID 前缀，避免与系统模板配置冲突。 */
export const CUSTOM_TEMPLATE_PREFIX = 'custom.'

/** 模板显示名称的最大码点数。 */
export const MAX_TEMPLATE_NAME_LENGTH = 32

/**
 * 判断值是否为模板允许的唯一主题。
 * @param value - 待检查的值。
 * @returns 为 light 或 dark 时为 true。
 */
export function isTemplateScheme(value: unknown): value is TemplateScheme {
  return value === 'light' || value === 'dark'
}

/**
 * 取某个主题的默认系统模板 ID。
 * @param scheme - 最终色彩方案。
 * @returns 该主题的默认模板 ID。
 */
export function defaultTemplateId(scheme: ResolvedScheme): string {
  return DEFAULT_TEMPLATE_IDS[scheme]
}

/**
 * 判断模板 ID 是否为内置的浅色或深色默认模板。
 * @param id - 模板 ID。
 * @returns 是默认模板时为 true。
 */
export function isDefaultTemplateId(id: string): boolean {
  return id === DEFAULT_TEMPLATE_IDS.light || id === DEFAULT_TEMPLATE_IDS.dark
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
 * 取模板视图当前生效的完整色板：系统模板合并本地覆盖，自定义模板使用快照。
 * @param template - 统一模板视图。
 * @param overrides - 系统模板差异覆盖。
 * @returns 完整配色表。
 */
export function resolvedTemplateColors(
  template: TemplateView,
  overrides: SystemOverrides,
): ColorMap {
  if (template.source === 'system') {
    return mergePalette(template.colors, overrides[template.id])
  }
  return cloneColors(template.colors)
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
  if (template.source === 'system' && isDefaultTemplateId(template.id)) {
    return localizedSystemName(template.names, locale, template.id)
  }
  if (template.source === 'custom') {
    return template.name
  }
  if (template.alias !== null) {
    return template.alias
  }
  return localizedSystemName(template.names, locale, template.id)
}
