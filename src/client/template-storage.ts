import { ACCENT_KEYS, cloneColors, isRecord, pickColorMap, readFullColorMap } from './colors.ts'
import {
  LEGACY_STORAGE_KEYS,
  LEGACY_V4_STORAGE_KEY,
  STORAGE_KEY,
  STORAGE_VERSION,
} from './constants.ts'
import {
  CUSTOM_TEMPLATE_PREFIX,
  DEFAULT_TEMPLATE_IDS,
  defaultTemplateId,
  isDefaultTemplateId,
  isTemplateScheme,
  normalizeTemplateName,
} from './template-domain.ts'
import type {
  AccentKey,
  ColorMap,
  CustomTemplateRecord,
  PartialColorMap,
  ResolvedScheme,
  SystemOverrides,
  SystemTemplate,
  TemplateAliases,
  TemplateScheme,
  TemplateSelection,
  TemplateStorageEnvelopeV5,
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

/** 旧 v4 默认系统模板的稳定 ID；新目录中已拆成两个单主题默认模板。 */
const LEGACY_SYSTEM_DEFAULT_ID = 'system.default'

/** 自定义模板 ID 的格式约束。 */
const CUSTOM_TEMPLATE_ID_PATTERN = /^custom\.[A-Za-z0-9_-]+$/

/** 旧 v4 模板允许的主题范围，仅用于读取迁移输入。 */
type LegacyV4TemplateTheme = 'light' | 'dark' | 'any'

/** 旧 v4 色板键，仅用于读取迁移输入。 */
type LegacyV4PaletteKey = 'light' | 'dark' | 'single'

/** 旧 v4 自定义模板记录。 */
interface LegacyV4CustomTemplate {
  readonly id: string
  readonly name: string
  readonly theme: LegacyV4TemplateTheme
  readonly colors: ColorMap
}

/** 归一化后的 v4 迁移输入。 */
interface LegacyV4State {
  readonly selection: Readonly<Record<ResolvedScheme, string>>
  readonly customTemplates: readonly LegacyV4CustomTemplate[]
  readonly systemOverrides: Readonly<
    Record<string, Readonly<Partial<Record<LegacyV4PaletteKey, PartialColorMap>>>>
  >
  readonly aliases: Readonly<Record<string, string>>
}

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
export type TemplateStorageOrigin =
  | 'v5'
  | 'migrated-v4'
  | 'migrated-legacy'
  | 'invalid-v5'
  | 'invalid-v4'
  | 'default'

/** 读取本地存储后的状态与来源。 */
export interface LoadedTemplateStorage {
  readonly state: TemplateStorageEnvelopeV5
  readonly origin: TemplateStorageOrigin
}

/**
 * 创建没有任何自定义与覆盖的初始状态。
 * @returns 浅色与深色分别选择对应默认模板的空状态。
 */
export function createDefaultTemplateStorageState(): TemplateStorageEnvelopeV5 {
  return {
    version: STORAGE_VERSION,
    selection: {
      light: DEFAULT_TEMPLATE_IDS.light,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    },
    customTemplates: [],
    systemOverrides: {},
    aliases: {},
  }
}

/**
 * 取系统模板的默认展示名称，用于名称唯一性校验。
 * @param template - 系统模板。
 * @returns 中文优先的默认名称。
 */
function systemBaseName(template: SystemTemplate): string {
  return template.names['zh'] ?? template.names['en'] ?? Object.values(template.names)[0] ?? template.id
}

/**
 * 取每个主题已占用的系统模板默认名称。
 * @param systemTemplates - 系统模板目录。
 * @returns 浅色与深色各自的名称集合。
 */
function systemNamesByScheme(
  systemTemplates: readonly SystemTemplate[],
): Map<TemplateScheme, Set<string>> {
  const names = new Map<TemplateScheme, Set<string>>([
    ['light', new Set()],
    ['dark', new Set()],
  ])
  for (const template of systemTemplates) {
    names.get(template.theme)?.add(systemBaseName(template))
  }
  return names
}

/**
 * 取旧 v4 系统模板的默认名称集合，用于旧数据的全局重名校验。
 * @param systemTemplates - 当前系统模板目录（两个默认模板沿用旧名称）。
 * @returns 旧系统模板默认名称集合。
 */
function legacySystemBaseNames(systemTemplates: readonly SystemTemplate[]): Set<string> {
  const names = new Set<string>()
  for (const scheme of ['light', 'dark'] as const) {
    const template = systemTemplates.find(item => item.id === DEFAULT_TEMPLATE_IDS[scheme])
    if (template !== undefined) {
      names.add(systemBaseName(template))
    }
  }
  return names
}

/**
 * 判断一个模板 ID 是否在指定主题下存在且主题匹配。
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
    return system.theme === scheme
  }
  const custom = customTemplates.find(template => template.id === id)
  return custom !== undefined && custom.theme === scheme
}

/**
 * 解析并归一化主题选择，非法或主题不匹配的位置回落对应主题默认模板。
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
      : defaultTemplateId(scheme)
  }
  return { light: pick('light'), dark: pick('dark') }
}

/**
 * 解析 v5 自定义模板记录；非法、重复 ID 或同主题重名的条目被忽略。
 * @param value - 存储中的 customTemplates。
 * @param systemTemplates - 系统模板目录（提供已占用 ID 与名称）。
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
  const usedNames = systemNamesByScheme(systemTemplates)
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
      || !isTemplateScheme(theme)
      || colors === null
    ) {
      continue
    }
    const themeNames = usedNames.get(theme)
    if (themeNames === undefined || themeNames.has(name)) {
      continue
    }
    usedIds.add(id)
    themeNames.add(name)
    templates.push({ id, name, theme, colors })
  }
  return templates
}

/**
 * 解析 v5 系统模板别名；仅保留已知系统模板、同主题不重名的有效别名。
 * @param value - 存储中的 aliases。
 * @param systemTemplates - 系统模板目录。
 * @param customTemplates - 已通过校验的自定义模板。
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
  const byId = new Map(systemTemplates.map(template => [template.id, template]))
  const usedNames = systemNamesByScheme(systemTemplates)
  for (const template of customTemplates) {
    usedNames.get(template.theme)?.add(template.name)
  }
  const aliases: Record<string, string> = {}
  for (const [id, rawName] of Object.entries(value)) {
    const template = byId.get(id)
    if (template === undefined || isDefaultTemplateId(id)) {
      continue
    }
    const name = normalizeTemplateName(rawName)
    const themeNames = usedNames.get(template.theme)
    if (name === null || themeNames === undefined || themeNames.has(name)) {
      continue
    }
    aliases[id] = name
    themeNames.add(name)
  }
  return aliases
}

/**
 * 解析 v5 系统模板差异覆盖；仅保留已知系统模板与合法分类值。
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
  const overrides: Record<string, PartialColorMap> = {}
  for (const template of systemTemplates) {
    const raw = value[template.id]
    if (!isRecord(raw)) {
      continue
    }
    const colors = pickColorMap(raw)
    if (Object.keys(colors).length > 0) {
      overrides[template.id] = colors
    }
  }
  return overrides
}

/**
 * 解析并容错一个 v5 信封；只能从 version === 5 的对象读取，其余字段损坏时尽量保留有效项。
 * @param value - JSON.parse 后的未知值。
 * @param systemTemplates - 系统模板目录。
 * @returns 归一化状态；根本不是 v5 信封时返回 null。
 */
export function parseTemplateStorage(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): TemplateStorageEnvelopeV5 | null {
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
 * 判断旧 v4 模板 ID 是否可用于某个主题位置。
 * @param id - 旧模板 ID。
 * @param scheme - 主题。
 * @param customTemplates - 旧自定义模板。
 * @returns 可用时为 true。
 */
function canUseLegacyV4Template(
  id: string,
  scheme: ResolvedScheme,
  customTemplates: readonly LegacyV4CustomTemplate[],
): boolean {
  if (id === LEGACY_SYSTEM_DEFAULT_ID) {
    return true
  }
  const custom = customTemplates.find(template => template.id === id)
  return custom !== undefined && (custom.theme === 'any' || custom.theme === scheme)
}

/**
 * 解析并容错旧 v4 信封，仅用于迁移输入。
 * @param value - JSON.parse 后的未知值。
 * @param systemTemplates - 当前系统模板目录。
 * @returns 归一化旧状态；不是 version === 4 的信封时返回 null。
 */
function parseLegacyV4TemplateStorage(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): LegacyV4State | null {
  if (!isRecord(value) || value['version'] !== 4) {
    return null
  }
  const usedIds = new Set<string>([LEGACY_SYSTEM_DEFAULT_ID])
  const usedNames = legacySystemBaseNames(systemTemplates)
  const customTemplates: LegacyV4CustomTemplate[] = []
  const rawCustom = value['customTemplates']
  if (Array.isArray(rawCustom)) {
    for (const entry of rawCustom) {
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
        || (theme !== 'light' && theme !== 'dark' && theme !== 'any')
        || colors === null
      ) {
        continue
      }
      usedIds.add(id)
      usedNames.add(name)
      customTemplates.push({ id, name, theme, colors })
    }
  }
  const aliases: Record<string, string> = {}
  const rawAliases = value['aliases']
  if (isRecord(rawAliases)) {
    const name = normalizeTemplateName(rawAliases[LEGACY_SYSTEM_DEFAULT_ID])
    if (name !== null && !usedNames.has(name)) {
      aliases[LEGACY_SYSTEM_DEFAULT_ID] = name
    }
  }
  const rawSelection = isRecord(value['selection']) ? value['selection'] : {}
  const selectionOf = (scheme: ResolvedScheme): string => {
    const candidate = rawSelection[scheme]
    return typeof candidate === 'string'
      && canUseLegacyV4Template(candidate, scheme, customTemplates)
      ? candidate
      : LEGACY_SYSTEM_DEFAULT_ID
  }
  const systemOverrides: Record<string, Partial<Record<LegacyV4PaletteKey, PartialColorMap>>> = {}
  const rawOverrides = isRecord(value['systemOverrides']) ? value['systemOverrides'] : {}
  const rawDefaultOverrides = rawOverrides[LEGACY_SYSTEM_DEFAULT_ID]
  if (isRecord(rawDefaultOverrides)) {
    const parsed: Partial<Record<'light' | 'dark', PartialColorMap>> = {}
    for (const key of ['light', 'dark'] as const) {
      const rawPalette = rawDefaultOverrides[key]
      if (!isRecord(rawPalette)) {
        continue
      }
      const colors = pickColorMap(rawPalette)
      if (Object.keys(colors).length > 0) {
        parsed[key] = colors
      }
    }
    if (Object.keys(parsed).length > 0) {
      systemOverrides[LEGACY_SYSTEM_DEFAULT_ID] = parsed
    }
  }
  return {
    selection: { light: selectionOf('light'), dark: selectionOf('dark') },
    customTemplates,
    systemOverrides,
    aliases,
  }
}

/**
 * 为旧通用自定义模板派生唯一的单主题模板 ID。
 * @param oldId - 旧自定义模板 ID。
 * @param scheme - 目标主题。
 * @param usedIds - 已占用的自定义模板 ID 集合，会原地追加新 ID。
 * @returns 合法且未占用的派生 ID。
 */
function deriveCustomTemplateId(
  oldId: string,
  scheme: ResolvedScheme,
  usedIds: Set<string>,
): string {
  let candidate = `${oldId}-${scheme}`
  let suffix = 2
  while (usedIds.has(candidate)) {
    candidate = `${oldId}-${scheme}-${suffix}`
    suffix += 1
  }
  usedIds.add(candidate)
  return candidate
}

/**
 * 把旧 v4 模板状态无损转换为 v5：拆分默认模板与通用自定义模板并映射选择、覆盖和别名。
 * @param value - JSON.parse 后的旧 v4 信封。
 * @param systemTemplates - 当前单主题系统模板目录。
 * @returns 迁移后的 v5 状态；不是 v4 信封时返回 null。
 */
export function migrateTemplateStorageV4(
  value: unknown,
  systemTemplates: readonly SystemTemplate[],
): TemplateStorageEnvelopeV5 | null {
  const legacy = parseLegacyV4TemplateStorage(value, systemTemplates)
  if (legacy === null) {
    return null
  }
  const usedIds = new Set<string>([
    ...systemTemplates.map(template => template.id),
    ...legacy.customTemplates.map(template => template.id),
  ])
  const anyCopies = new Map<string, Readonly<Record<ResolvedScheme, string>>>()
  const customTemplates: CustomTemplateRecord[] = []
  for (const template of legacy.customTemplates) {
    if (template.theme === 'any') {
      const light = deriveCustomTemplateId(template.id, 'light', usedIds)
      const dark = deriveCustomTemplateId(template.id, 'dark', usedIds)
      anyCopies.set(template.id, { light, dark })
      customTemplates.push(
        { id: light, name: template.name, theme: 'light', colors: cloneColors(template.colors) },
        { id: dark, name: template.name, theme: 'dark', colors: cloneColors(template.colors) },
      )
    } else {
      customTemplates.push({
        id: template.id,
        name: template.name,
        theme: template.theme,
        colors: cloneColors(template.colors),
      })
    }
  }
  const systemOverrides: Record<string, PartialColorMap> = {}
  const legacyOverrides = legacy.systemOverrides[LEGACY_SYSTEM_DEFAULT_ID]
  if (legacyOverrides !== undefined) {
    if (legacyOverrides.light !== undefined) {
      systemOverrides[DEFAULT_TEMPLATE_IDS.light] = { ...legacyOverrides.light }
    }
    if (legacyOverrides.dark !== undefined) {
      systemOverrides[DEFAULT_TEMPLATE_IDS.dark] = { ...legacyOverrides.dark }
    }
  }
  const mapSelection = (id: string, scheme: ResolvedScheme): string => {
    if (id === LEGACY_SYSTEM_DEFAULT_ID) {
      return defaultTemplateId(scheme)
    }
    const copies = anyCopies.get(id)
    if (copies !== undefined) {
      return copies[scheme]
    }
    const custom = legacy.customTemplates.find(template => template.id === id)
    return custom !== undefined && custom.theme === scheme
      ? custom.id
      : defaultTemplateId(scheme)
  }
  return {
    version: STORAGE_VERSION,
    selection: {
      light: mapSelection(legacy.selection.light, 'light'),
      dark: mapSelection(legacy.selection.dark, 'dark'),
    },
    customTemplates,
    systemOverrides,
    aliases: {},
  }
}

/**
 * 把旧版颜色存储转换为 v5 状态：旧差异只进入默认深色模板。
 * @param colors - 旧版颜色对象（delta 或整表）。
 * @returns 迁移后的 v5 状态；没有可迁移差异时返回 null。
 */
export function migrateLegacyColors(colors: PartialColorMap): TemplateStorageEnvelopeV5 | null {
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
    systemOverrides: { [DEFAULT_TEMPLATE_IDS.dark]: overrides },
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
 * 从浏览器存储加载模板状态：存在 v5 就只读 v5；否则依次迁移 v4 与旧颜色；损坏的较新存储不回迁更旧数据。
 * @param systemTemplates - 系统模板目录。
 * @returns 状态与加载来源。
 */
export function loadTemplateStorage(systemTemplates: readonly SystemTemplate[]): LoadedTemplateStorage {
  const storage = getStorage()
  if (storage === null) {
    return { state: createDefaultTemplateStorageState(), origin: 'default' }
  }
  const rawV5 = safeGet(storage, STORAGE_KEY)
  if (rawV5 !== null) {
    try {
      const parsed: unknown = JSON.parse(rawV5)
      const state = parseTemplateStorage(parsed, systemTemplates)
      if (state !== null) {
        return { state, origin: 'v5' }
      }
    } catch {
      // 损坏的 v5 不回退迁移更旧数据，避免把过期颜色重新覆盖当前状态。
    }
    return { state: createDefaultTemplateStorageState(), origin: 'invalid-v5' }
  }
  const rawV4 = safeGet(storage, LEGACY_V4_STORAGE_KEY)
  if (rawV4 !== null) {
    try {
      const parsed: unknown = JSON.parse(rawV4)
      const state = migrateTemplateStorageV4(parsed, systemTemplates)
      if (state !== null) {
        saveTemplateStorage(state)
        return { state, origin: 'migrated-v4' }
      }
    } catch {
      // 损坏的 v4 不回退迁移旧颜色。
    }
    return { state: createDefaultTemplateStorageState(), origin: 'invalid-v4' }
  }
  const legacy = readLegacyColors()
  if (legacy !== null) {
    const migrated = migrateLegacyColors(legacy)
    if (migrated !== null) {
      saveTemplateStorage(migrated)
      return { state: migrated, origin: 'migrated-legacy' }
    }
  }
  return { state: createDefaultTemplateStorageState(), origin: 'default' }
}

/**
 * 写入模板状态；只写当前 v5 键，localStorage 不可用或写入失败时返回 false。
 * @param state - 完整 v5 状态。
 * @returns 是否成功写入。
 */
export function saveTemplateStorage(state: TemplateStorageEnvelopeV5): boolean {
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
