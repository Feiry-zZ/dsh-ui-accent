import { ACCENT_KEYS, isRecord, pickColorMap, readFullColorMap } from './colors.ts'
import { LEGACY_STORAGE_KEYS, STORAGE_KEY, STORAGE_VERSION } from './constants.ts'
import {
  CUSTOM_TEMPLATE_PREFIX,
  DEFAULT_TEMPLATE_ID,
  isCustomTemplateTheme,
  normalizeTemplateName,
  resolveBodyPalette,
  templateSupportsScheme,
} from './template-domain.ts'
import type {
  AccentKey,
  ColorMap,
  CustomTemplateRecord,
  PaletteKey,
  PartialColorMap,
  ResolvedScheme,
  SystemOverrides,
  SystemTemplate,
  TemplateAliases,
  TemplateSelection,
  TemplateStorageEnvelopeV4,
} from './types.ts'

/** 历史 v3 颜色表的冻结基线：只用于解释旧存储，不得参与当前渲染或重置。 */
const LEGACY_DARK_DEFAULTS: Readonly<ColorMap> = Object.freeze({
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
  cuaPointer: '#ff9e80',
  cuaKeyboard: '#ffd479',
  cuaCapture: '#f59ad2',
})

/** 历史版本整表落盘时曾包含的出厂默认，迁移时按“没有改过”处理。 */
const LEGACY_STALE_DEFAULTS: Readonly<Partial<Record<AccentKey, readonly string[]>>> = {
  think: ['#fb923c'],
  skill: ['#2dd4bf'],
  other: ['#c084fc'],
}

/** 自定义模板 ID 的格式约束。 */
const CUSTOM_TEMPLATE_ID_PATTERN = /^custom\.[A-Za-z0-9_-]+$/

/**
 * 安全读取浏览器 localStorage；SSR 或存储被禁用时返回 null。
 * @returns 存储对象或 null。
 */
function getStorage(): Storage | null {
  if (typeof window === 'undefined') {
    return null
  }
  try {
    const storage: Storage | undefined = window.localStorage
    return typeof storage === 'undefined' ? null : storage
  } catch {
    return null
  }
}

/**
 * 安全读取一项存储，读取本身抛错（隐私模式/权限限制）时按缺失处理。
 * @param storage - 存储对象。
 * @param key - 存储键。
 * @returns 原始文本或 null。
 */
function safeGet(storage: Storage, key: string): string | null {
  try {
    return storage.getItem(key)
  } catch {
    return null
  }
}

/** 本地存储加载来源，便于测试和迁移诊断。 */
export type TemplateStorageOrigin = 'v4' | 'migrated' | 'default' | 'invalid-v4'

/** 读取本地存储后的状态与来源。 */
export interface LoadedTemplateStorage {
  readonly state: TemplateStorageEnvelopeV4
  readonly origin: TemplateStorageOrigin
}

/**
 * 创建没有任何自定义与覆盖的初始状态。
 * @returns 双主题选择默认模板的空状态。
 */
export function createDefaultTemplateStorageState(): TemplateStorageEnvelopeV4 {
  return {
    version: STORAGE_VERSION,
    selection: { light: DEFAULT_TEMPLATE_ID, dark: DEFAULT_TEMPLATE_ID },
    customTemplates: [],
    systemOverrides: {},
    aliases: {},
  }
}

/**
 * 判断一个模板 ID 是否在指定主题下存在且适用。
 * @param id - 模板 ID。
 * @param scheme - 最终色彩方案。
 * @param systemTemplates - 系统模板目录。
 * @param customTemplates - 自定义模板列表。
 * @returns 可用时为 true。
 */
function canUseTemplate(
  id: string,
  scheme: ResolvedScheme,
  systemTemplates: readonly SystemTemplate[],
  customTemplates: readonly CustomTemplateRecord[],
): boolean {
  const system = systemTemplates.find(template => template.id === id)
  if (system !== undefined) {
    return resolveBodyPalette(system.body, scheme) !== null
  }
  const custom = customTemplates.find(template => template.id === id)
  return custom !== undefined && templateSupportsScheme(custom.theme, scheme)
}

/**
 * 解析并归一化主题选择，非法或不适用位置回落默认系统模板。
 * @param value - 存储中的 selection。
 * @param systemTemplates - 系统模板目录。
 * @param customTemplates - 已通过校验的自定义模板。
 * @returns 两个主题位置都有效的选择。
 */
function readSelection(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
  customTemplates: readonly CustomTemplateRecord[],
): TemplateSelection {
  const source = isRecord(value) ? value : {}
  const pick = (scheme: ResolvedScheme): string => {
    const candidate = source[scheme]
    return typeof candidate === 'string'
      && canUseTemplate(candidate, scheme, systemTemplates, customTemplates)
      ? candidate
      : DEFAULT_TEMPLATE_ID
  }
  return { light: pick('light'), dark: pick('dark') }
}

/**
 * 解析自定义模板记录；非法、重复 ID 或重复名称的条目被忽略。
 * @param value - 存储中的 customTemplates。
 * @param systemTemplates - 系统模板目录（提供已占用名称）。
 * @returns 有效自定义模板列表。
 */
function readCustomTemplates(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): CustomTemplateRecord[] {
  if (!Array.isArray(value)) {
    return []
  }
  const usedIds = new Set(systemTemplates.map(template => template.id))
  const usedNames = new Set(
    systemTemplates.map(template => template.names['zh'] ?? template.names['en'] ?? template.id),
  )
  const templates: CustomTemplateRecord[] = []
  for (const entry of value) {
    if (!isRecord(entry)) {
      continue
    }
    const id = entry['id']
    const name = normalizeTemplateName(entry['name'])
    const theme = entry['theme']
    const colors = readFullColorMap(entry['colors'])
    if (
      typeof id !== 'string'
      || !CUSTOM_TEMPLATE_ID_PATTERN.test(id)
      || !id.startsWith(CUSTOM_TEMPLATE_PREFIX)
      || usedIds.has(id)
      || name === null
      || usedNames.has(name)
      || !isCustomTemplateTheme(theme)
      || colors === null
    ) {
      continue
    }
    usedIds.add(id)
    usedNames.add(name)
    templates.push({ id, name, theme, colors })
  }
  return templates
}

/**
 * 解析系统模板别名；仅保留已知模板的有效且不重名别名。
 * @param value - 存储中的 aliases。
 * @param systemTemplates - 系统模板目录。
 * @param customTemplates - 自定义模板列表。
 * @returns 有效别名表。
 */
function readAliases(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
  customTemplates: readonly CustomTemplateRecord[],
): TemplateAliases {
  if (!isRecord(value)) {
    return {}
  }
  const systemIds = new Set(systemTemplates.map(template => template.id))
  const usedNames = new Set<string>()
  for (const name of systemTemplates.map(template => template.names['zh'] ?? template.names['en'] ?? template.id)) {
    usedNames.add(name)
  }
  for (const template of customTemplates) {
    usedNames.add(template.name)
  }
  const aliases: Record<string, string> = {}
  for (const [id, rawName] of Object.entries(value)) {
    if (!systemIds.has(id)) {
      continue
    }
    const name = normalizeTemplateName(rawName)
    if (name === null || usedNames.has(name)) {
      continue
    }
    aliases[id] = name
    usedNames.add(name)
  }
  return aliases
}

/**
 * 读取一个模板允许的色板键。
 * @param template - 系统模板。
 * @returns 允许的色板键列表。
 */
function paletteKeysOf(template: SystemTemplate): readonly PaletteKey[] {
  return template.body.theme === 'follow' ? ['light', 'dark'] : ['single']
}

/**
 * 解析系统模板差异覆盖；仅保留已知系统模板、已知色板键和合法分类值。
 * @param value - 存储中的 systemOverrides。
 * @param systemTemplates - 系统模板目录。
 * @returns 有效覆盖表。
 */
function readSystemOverrides(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): SystemOverrides {
  if (!isRecord(value)) {
    return {}
  }
  const overrides: Record<string, Partial<Record<PaletteKey, PartialColorMap>>> = {}
  for (const template of systemTemplates) {
    const rawTemplate = value[template.id]
    if (!isRecord(rawTemplate)) {
      continue
    }
    const allowed = paletteKeysOf(template)
    const paletteOverrides: Partial<Record<PaletteKey, PartialColorMap>> = {}
    for (const key of allowed) {
      const rawPalette = rawTemplate[key]
      if (!isRecord(rawPalette)) {
        continue
      }
      const colors = pickColorMap(rawPalette)
      if (Object.keys(colors).length > 0) {
        paletteOverrides[key] = colors
      }
    }
    if (Object.keys(paletteOverrides).length > 0) {
      overrides[template.id] = paletteOverrides
    }
  }
  return overrides
}

/**
 * 解析并容错一个 v4 信封；只能从 version === 4 的对象读取，其余字段损坏时尽量保留有效项。
 * @param value - JSON.parse 后的未知值。
 * @param systemTemplates - 系统模板目录。
 * @returns 归一化状态；根本不是 v4 信封时返回 null。
 */
export function parseTemplateStorage(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): TemplateStorageEnvelopeV4 | null {
  if (!isRecord(value) || value['version'] !== STORAGE_VERSION) {
    return null
  }
  const customTemplates = readCustomTemplates(value['customTemplates'], systemTemplates)
  const aliases = readAliases(value['aliases'], systemTemplates, customTemplates)
  return {
    version: STORAGE_VERSION,
    selection: readSelection(value['selection'], systemTemplates, customTemplates),
    customTemplates,
    systemOverrides: readSystemOverrides(value['systemOverrides'], systemTemplates),
    aliases,
  }
}

/**
 * 把旧版颜色存储转换为 v4 状态：旧差异只进入默认模板深色色板。
 * @param colors - 旧版颜色对象（delta 或整表）。
 * @returns 迁移后的 v4 状态；没有可迁移差异时返回 null。
 */
export function migrateLegacyColors(colors: PartialColorMap): TemplateStorageEnvelopeV4 | null {
  const overrides: PartialColorMap = {}
  for (const key of ACCENT_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(colors, key)) {
      continue
    }
    const value = colors[key]
    if (value === undefined) {
      continue
    }
    const stale = LEGACY_STALE_DEFAULTS[key]
    if (value !== null && stale !== undefined && stale.includes(value)) {
      continue
    }
    if (value === LEGACY_DARK_DEFAULTS[key]) {
      continue
    }
    overrides[key] = value
  }
  if (Object.keys(overrides).length === 0) {
    return null
  }
  const state = createDefaultTemplateStorageState()
  return {
    ...state,
    systemOverrides: { [DEFAULT_TEMPLATE_ID]: { dark: overrides } },
  }
}

/**
 * 读取旧版本地颜色：优先旧 v3，其次 v2 信封与 v1 扁平表。
 * @returns 旧颜色表；没有任何旧存储时为 null。
 */
function readLegacyColors(): PartialColorMap | null {
  const storage = getStorage()
  if (storage === null) {
    return null
  }
  for (const key of LEGACY_STORAGE_KEYS) {
    const raw = safeGet(storage, key)
    if (raw === null) {
      continue
    }
    try {
      const parsed: unknown = JSON.parse(raw)
      if (!isRecord(parsed)) {
        continue
      }
      // v2/v3 是 {version, colors} 信封，v1 本身就是扁平色表。
      const candidate = isRecord(parsed['colors']) ? parsed['colors'] : parsed
      return pickColorMap(candidate)
    } catch {
      continue
    }
  }
  return null
}

/**
 * 从浏览器存储加载模板状态：存在 v4 就只读 v4（损坏也不回迁旧数据），否则迁移旧颜色。
 * @param systemTemplates - 系统模板目录。
 * @returns 状态与加载来源。
 */
export function loadTemplateStorage(systemTemplates: readonly SystemTemplate[]): LoadedTemplateStorage {
  const storage = getStorage()
  if (storage === null) {
    return { state: createDefaultTemplateStorageState(), origin: 'default' }
  }
  const rawV4 = safeGet(storage, STORAGE_KEY)
  if (rawV4 !== null) {
    try {
      const parsed: unknown = JSON.parse(rawV4)
      const state = parseTemplateStorage(parsed, systemTemplates)
      if (state !== null) {
        return { state, origin: 'v4' }
      }
    } catch {
      // 损坏的 v4 不回退迁移旧 v3，避免把过期颜色重新覆盖当前状态。
    }
    return { state: createDefaultTemplateStorageState(), origin: 'invalid-v4' }
  }
  const legacy = readLegacyColors()
  if (legacy !== null) {
    const migrated = migrateLegacyColors(legacy)
    if (migrated !== null) {
      saveTemplateStorage(migrated)
      return { state: migrated, origin: 'migrated' }
    }
  }
  return { state: createDefaultTemplateStorageState(), origin: 'default' }
}

/**
 * 写入模板状态；localStorage 不可用或写入失败时返回 false。
 * @param state - 完整 v4 状态。
 * @returns 是否成功写入。
 */
export function saveTemplateStorage(state: TemplateStorageEnvelopeV4): boolean {
  const storage = getStorage()
  if (storage === null) {
    return false
  }
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state))
    return true
  } catch {
    return false
  }
}
