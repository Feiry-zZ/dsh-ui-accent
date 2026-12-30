import { COLOR_PATTERN, LEGACY_STORAGE_KEYS, STORAGE_KEY, STORAGE_VERSION, VAR_PREFIX } from './constants.ts'
import type {
  AccentKey,
  ColorMap,
  ColorStorageEnvelopeV3,
  ColorValue,
  PartialColorMap,
  StoredColors,
} from './types.ts'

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
  'cuaSource',
  'cuaPointer',
  'cuaKeyboard',
  'cuaCapture',
]

/**
 * 默认配色：结果标题紫色、加粗粉色、提问红色、其他工具浅烟紫；思考与行内代码
 * 默认不覆盖（分别沿用 DSH 原色灰与超链接蓝），技能沿用原先思考的橙色。
 * 上下文注入用与技能同系但更浅的杏橙；操作电脑独立成组：调用头淡紫、源代码雾蓝、
 * 指针动作珊瑚、键盘输入暖金、截图玫粉，观察与诊断行不覆盖、沿用 DSH 原色。
 * 值为 null 表示“不覆盖，保留 DSH 原本的颜色”。
 */
export const DEFAULTS: Readonly<Record<AccentKey, ColorValue>> = {
  heading: '#c084fc',
  strong: '#f472b6',
  inlineCode: null,
  think: null,
  question: '#f87171',
  contextInjection: '#fdba74',
  bash: '#b0cef2',
  edit: '#fbbf24',
  write: '#34d399',
  read: '#a5b4fc',
  search: '#38bdf8',
  code: '#a3e635',
  todo: '#e879f9',
  skill: '#fb923c',
  plugin: '#818cf8',
  other: '#ded7e5',
  cuaHeader: '#d6b3f2',
  cuaSource: '#a8c7fa',
  cuaPointer: '#ff9e80',
  cuaKeyboard: '#ffd479',
  cuaCapture: '#f59ad2',
}

/**
 * 历史出厂默认：旧版存储会把整张默认表一起写进去，迁移时把“恰好等于旧默认”
 * 的项视为没改过，交给当前默认处理（思考旧橙、技能旧青、其他工具旧紫）。
 */
const STALE_DEFAULTS: Readonly<Partial<Record<AccentKey, readonly string[]>>> = {
  think: ['#fb923c'],
  skill: ['#2dd4bf'],
  other: ['#c084fc'],
}

/** 未覆盖时给取色控件展示的占位色（仅视觉用途，不会写入页面）。 */
const FALLBACK_SWATCH: Readonly<Partial<Record<AccentKey, string>>> = {
  think: '#adb2b8',
  inlineCode: '#679efe',
}

/**
 * 判断值是否为普通对象记录。
 * @param value - 待检查的运行时值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 分类键转 CSS 变量名：驼峰键（如 inlineCode）映射为连字符变量（--dsh-accent-inline-code）。
 * @param key - DEFAULTS 的键。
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
  // #abc → #aabbcc：色块只认六位，dirty 比较也不该被三种写法干扰。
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
 * 读取某个分类的色块展示值：已覆盖用当前值，未覆盖用占位色。
 * @param key - 分类键。
 * @returns 可直接用于颜色输入框的六位十六进制色值。
 */
export function getSwatch(key: AccentKey): string {
  const value = DEFAULTS[key]
  if (value !== null) {
    return value
  }
  const fallback = FALLBACK_SWATCH[key]
  if (fallback !== undefined) {
    return fallback
  }
  // 当前所有 null 默认分类都配置了占位色；保底避免控件拿到空值。
  return '#000000'
}

/**
 * 从任意对象中挑选已配置分类并校验颜色。
 * @param value - JSON.parse 后的原始配色对象。
 * @returns 仅包含合法分类与合法颜色值的配色表。
 */
function pickColorMap(value: unknown): PartialColorMap {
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
 * 读取存储中的配色表：优先当前信封，其次迁移旧信封（v2）与旧扁平对象（v1）。
 * @returns 归一化配色表与是否发生迁移；null 表示没有任何可用存储。
 */
export function readStoredColors(): StoredColors | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const rawCurrent = window.localStorage.getItem(STORAGE_KEY)
    if (rawCurrent !== null) {
      const parsed: unknown = JSON.parse(rawCurrent)
      if (isRecord(parsed) && parsed.version === STORAGE_VERSION && isRecord(parsed.colors)) {
        return { colors: pickColorMap(parsed.colors), migrated: false }
      }
    }
    for (const key of LEGACY_STORAGE_KEYS) {
      const rawLegacy = window.localStorage.getItem(key)
      if (rawLegacy === null) {
        continue
      }
      const legacy: unknown = JSON.parse(rawLegacy)
      if (!isRecord(legacy)) {
        continue
      }
      // v2 是 {version, colors} 信封，v1 本身就是扁平色表，两种都归一成色表使用。
      const candidate = isRecord(legacy.colors) ? legacy.colors : legacy
      return { colors: pickColorMap(candidate), migrated: true }
    }
    return null
  } catch {
    // 存储被禁用或内容损坏时按“无自定义”处理。
    return null
  }
}

/**
 * 把配色表写入本地存储（带版本信封），只落盘与出厂默认不同的项。
 * 这样以后调整默认色时，没动过的分类会自动跟随新默认，不会被旧默认挡住。
 * @param colors - 待写入的配色对象。
 */
function writeStoredColors(colors: ColorMap): void {
  if (typeof window === 'undefined') {
    return
  }
  const custom: PartialColorMap = {}
  // 单次遍历筛出用户真正改过的分类，避免把整张默认表写进存储。
  for (const key of ACCENT_KEYS) {
    const value = colors[key]
    if (value !== DEFAULTS[key]) {
      custom[key] = value
    }
  }
  const envelope: ColorStorageEnvelopeV3 = { version: STORAGE_VERSION, colors: custom }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(envelope))
  for (const key of LEGACY_STORAGE_KEYS) {
    window.localStorage.removeItem(key)
  }
}

/**
 * 读取配色表：默认值打底，再叠加本地存储中的合法项。
 * @returns 全新配色对象。
 */
export function loadColors(): ColorMap {
  const merged: ColorMap = { ...DEFAULTS }
  const stored = readStoredColors()
  if (stored !== null) {
    // 逐项校验，缺失或损坏的字段自动回落到默认色。
    for (const key of ACCENT_KEYS) {
      const storedValue = stored.colors[key]
      if (storedValue === undefined) {
        continue
      }
      merged[key] = storedValue
    }
    if (stored.migrated) {
      // 旧存储把整张默认表也写了进去：与历史默认相同的项视为没改过，交给新默认。
      for (const key of ACCENT_KEYS) {
        const stale = STALE_DEFAULTS[key]
        const value = merged[key]
        if (stale !== undefined && value !== null && stale.includes(value)) {
          merged[key] = DEFAULTS[key]
        }
      }
      saveColors(merged)
    }
  }
  return merged
}

/**
 * 持久化配色表；存储不可用时仅保留内存状态。
 * @param colors - 待写入的配色对象。
 */
export function saveColors(colors: ColorMap): void {
  try {
    writeStoredColors(colors)
  } catch {
    // 存储写入失败不影响本次会话内的即时效果。
  }
}
