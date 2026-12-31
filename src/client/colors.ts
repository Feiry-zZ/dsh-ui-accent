import { COLOR_PATTERN, VAR_PREFIX } from './constants.ts'
import type { AccentKey, ColorMap, ColorValue, PartialColorMap } from './types.ts'

/** 配色分类顺序：渲染、比较与 CSS 变量刷新均按此顺序。 */
export const ACCENT_KEYS: readonly AccentKey[] = [
  'heading',
  'strong',
  'inlineCode',
  'think',
  'question',
  'contextInjection',
  'bash',
  'edit',
  'write',
  'read',
  'search',
  'code',
  'todo',
  'skill',
  'plugin',
  'other',
  'cuaHeader',
  'cuaPointer',
  'cuaKeyboard',
  'cuaCapture',
]

/**
 * 判断未知值是否为普通对象记录。
 * @param value - 待检查的运行值。
 * @returns 是对象记录时为 true。
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 分类键转 CSS 变量名：驼峰键映射为连字符变量。
 * @param key - 分类键。
 * @returns 对应的 CSS 变量名。
 */
export function cssVarName(key: AccentKey): string {
  return VAR_PREFIX + key.replace(/[A-Z]/g, letter => '-' + letter.toLowerCase())
}

/**
 * 规范化颜色值：统一小写并把三位十六进制展开成六位。
 * @param value - 用户输入或存储中的原始值。
 * @returns 合法的小写六位十六进制颜色，非法值返回 null。
 */
export function sanitizeColor(value: unknown): string | null {
  // 只接受十六进制色值，避免把任意字符串写进 CSS 变量。
  if (typeof value !== 'string') {
    return null
  }
  const trimmed = value.trim().toLowerCase()
  if (!COLOR_PATTERN.test(trimmed)) {
    return null
  }
  if (trimmed.length === 4) {
    const expanded = trimmed
      .slice(1)
      .split('')
      .map(char => char + char)
      .join('')
    return `#${expanded}`
  }
  return trimmed
}

/**
 * 从任意对象中挑选已配置分类并校验颜色；null 是有效值，缺失键不会被补齐。
 * @param value - JSON.parse 后的原始配色对象。
 * @returns 仅包含合法分类与合法颜色值的配色表。
 */
export function pickColorMap(value: unknown): PartialColorMap {
  if (!isRecord(value)) {
    return {}
  }
  const colors: PartialColorMap = {}
  for (const key of ACCENT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      continue
    }
    const raw = value[key]
    if (raw === null) {
      colors[key] = null
      continue
    }
    const sanitized = sanitizeColor(raw)
    if (sanitized !== null) {
      colors[key] = sanitized
    }
  }
  return colors
}

/**
 * 读取一份完整色板：必须覆盖全部 20 个分类，任一分类非法即返回 null。
 * @param value - 外部配色对象。
 * @returns 归一化后的完整配色表，或 null 表示结构不完整。
 */
export function readFullColorMap(value: unknown): ColorMap | null {
  if (!isRecord(value)) {
    return null
  }
  for (const key of ACCENT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(value, key)) {
      return null
    }
    const raw = value[key]
    if (raw !== null && sanitizeColor(raw) === null) {
      return null
    }
  }
  const color = (raw: unknown): ColorValue => raw === null ? null : sanitizeColor(raw)
  return {
    heading: color(value['heading']),
    strong: color(value['strong']),
    inlineCode: color(value['inlineCode']),
    think: color(value['think']),
    question: color(value['question']),
    contextInjection: color(value['contextInjection']),
    bash: color(value['bash']),
    edit: color(value['edit']),
    write: color(value['write']),
    read: color(value['read']),
    search: color(value['search']),
    code: color(value['code']),
    todo: color(value['todo']),
    skill: color(value['skill']),
    plugin: color(value['plugin']),
    other: color(value['other']),
    cuaHeader: color(value['cuaHeader']),
    cuaPointer: color(value['cuaPointer']),
    cuaKeyboard: color(value['cuaKeyboard']),
    cuaCapture: color(value['cuaCapture']),
  }
}

/**
 * 把完整配色表转换为新的可变对象。
 * @param colors - 完整配色表。
 * @returns 浅拷贝。
 */
export function cloneColors(colors: ColorMap): ColorMap {
  return { ...colors }
}
