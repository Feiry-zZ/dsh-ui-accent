import { isRecord, readFullColorMap } from './colors.ts'
import {
  CUSTOM_TEMPLATE_PREFIX,
  DEFAULT_TEMPLATE_IDS,
  isTemplateScheme,
  localizedSystemName,
} from './template-domain.ts'
import type {
  ColorMap,
  ResolvedScheme,
  SystemTemplate,
  SystemTemplateConfig,
} from './types.ts'

/** 系统模板 ID 只允许小写字母、数字、点和连字符，且不能冒用自定义前缀。 */
const SYSTEM_TEMPLATE_ID_PATTERN = /^[a-z0-9]+(?:[.-][a-z0-9]+)*$/

/**
 * 读取必须存在的字段。
 * @param record - 配置对象。
 * @param key - 字段名。
 * @param label - 错误信息中的上下文。
 * @returns 字段原始值。
 */
function requireField(record: Record<string, unknown>, key: string, label: string): unknown {
  if (!Object.prototype.hasOwnProperty.call(record, key)) {
    throw new Error(`${label} 缺少字段 ${key}`)
  }
  return record[key]
}

/**
 * 拒绝配置里未声明的字段，避免拼写错误被静默忽略。
 * @param record - 配置对象。
 * @param allowed - 允许的字段集合。
 * @param label - 错误信息中的上下文。
 */
function assertKnownFields(record: Record<string, unknown>, allowed: readonly string[], label: string): void {
  for (const key of Object.keys(record)) {
    if (!allowed.includes(key)) {
      throw new Error(`${label} 含未知字段 ${key}`)
    }
  }
}

/**
 * 校验系统模板 ID。
 * @param value - 配置中的 id。
 * @param label - 错误信息中的上下文。
 * @returns 合法 ID。
 */
function readId(value: unknown, label: string): string {
  if (typeof value !== 'string' || !SYSTEM_TEMPLATE_ID_PATTERN.test(value)) {
    throw new Error(`${label} 的 id 不合法`)
  }
  if (value.startsWith(CUSTOM_TEMPLATE_PREFIX)) {
    throw new Error(`${label} 的 id 不能使用自定义前缀 ${CUSTOM_TEMPLATE_PREFIX}`)
  }
  return value
}

/**
 * 校验并归一化系统模板多语言名称。
 * @param value - 配置中的 names。
 * @param label - 错误信息中的上下文。
 * @returns 归一化名称表。
 */
function readNames(value: unknown, label: string): Readonly<Record<string, string>> {
  if (!isRecord(value)) {
    throw new Error(`${label} 的 names 必须是对象`)
  }
  const names: Record<string, string> = {}
  for (const [rawKey, rawName] of Object.entries(value)) {
    const key = rawKey.toLowerCase()
    if (key === '' || typeof rawName !== 'string' || rawName.trim() === '') {
      throw new Error(`${label} 的 names.${rawKey} 必须是非空字符串`)
    }
    if (Object.prototype.hasOwnProperty.call(names, key)) {
      throw new Error(`${label} 的 names 含重复语言 ${key}`)
    }
    names[key] = rawName.trim()
  }
  if (!Object.prototype.hasOwnProperty.call(names, 'zh')) {
    throw new Error(`${label} 的 names 必须包含 zh`)
  }
  return names
}

/**
 * 校验并归一化一份单主题系统模板配置。
 * @param value - JSON.parse 后的未知配置值。
 * @returns 归一化配置（三位颜色展开为六位、颜色小写）。
 */
export function normalizeSystemTemplateConfig(value: unknown): SystemTemplateConfig {
  if (!isRecord(value)) {
    throw new Error('系统模板配置必须是对象')
  }
  const idPreview = typeof value['id'] === 'string' ? value['id'] : '未知模板'
  const label = `系统模板 ${idPreview}`
  if (value['schemaVersion'] !== 2) {
    throw new Error(`${label} 的 schemaVersion 必须为 2`)
  }
  if (value['source'] !== 'system') {
    throw new Error(`${label} 的 source 必须为 system`)
  }
  assertKnownFields(
    value,
    ['schemaVersion', 'id', 'source', 'names', 'theme', 'colors'],
    label,
  )
  const id = readId(value['id'], label)
  const names = readNames(value['names'], label)
  const theme = value['theme']
  if (!isTemplateScheme(theme)) {
    throw new Error(`${label} 的 theme 必须为 light 或 dark`)
  }
  const colors = readFullColorMap(requireField(value, 'colors', label))
  if (colors === null) {
    throw new Error(`${label} 的 colors 必须是完整的 20 项色板`)
  }
  return {
    schemaVersion: 2,
    id,
    source: 'system',
    names,
    theme,
    colors,
  }
}

/**
 * 校验整个系统模板目录：数组、唯一 ID、浅色与深色默认模板成对存在。
 * @param value - 配置数组或生成目录 JSON。
 * @returns 归一化后的配置数组。
 */
export function normalizeSystemTemplateCatalog(value: unknown): readonly SystemTemplateConfig[] {
  if (!Array.isArray(value)) {
    throw new Error('系统模板目录必须是数组')
  }
  const configs: SystemTemplateConfig[] = []
  const ids = new Set<string>()
  for (const raw of value) {
    const config = normalizeSystemTemplateConfig(raw)
    if (ids.has(config.id)) {
      throw new Error(`系统模板目录含重复 ID ${config.id}`)
    }
    ids.add(config.id)
    configs.push(config)
  }
  const schemes: readonly ResolvedScheme[] = ['light', 'dark']
  for (const scheme of schemes) {
    const fallback = configs.find(config => config.id === DEFAULT_TEMPLATE_IDS[scheme])
    if (fallback === undefined) {
      throw new Error(`系统模板目录必须包含默认模板 ${DEFAULT_TEMPLATE_IDS[scheme]}`)
    }
    if (fallback.theme !== scheme) {
      throw new Error(`${DEFAULT_TEMPLATE_IDS[scheme]} 的 theme 必须为 ${scheme}`)
    }
  }
  return configs
}

/**
 * 把一份已校验配置转换为引擎使用的系统模板条目。
 * @param config - 归一化配置。
 * @returns 系统模板。
 */
export function systemTemplateFromConfig(config: SystemTemplateConfig): SystemTemplate {
  return { id: config.id, names: config.names, theme: config.theme, colors: config.colors }
}

/**
 * 校验并转换生成目录（未知输入），供客户端加载与测试使用。
 * @param value - 生成目录 JSON 或任意未知值。
 * @returns 系统模板列表。
 */
export function loadSystemCatalog(value: unknown): readonly SystemTemplate[] {
  return normalizeSystemTemplateCatalog(value).map(systemTemplateFromConfig)
}

/**
 * 读取配置在指定语言下的名称。
 * @param config - 已校验配置。
 * @param locale - 语言标识。
 * @returns 展示名称。
 */
export function systemConfigName(config: SystemTemplateConfig, locale: string): string {
  return localizedSystemName(config.names, locale, config.id)
}

/**
 * 取配置唯一的完整原始色板。
 * @param config - 已校验配置。
 * @returns 色板。
 */
export function configPalette(config: SystemTemplateConfig): ColorMap {
  return config.colors
}
