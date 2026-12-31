import generatedCatalog from './generated/system-templates.json'
import { ACCENT_KEYS, cloneColors, cssVarName, sanitizeColor } from './colors.ts'
import { REVEAL_DELAY_MS } from './constants.ts'
import { loadSystemCatalog } from './template-config.ts'
import {
  CUSTOM_TEMPLATE_PREFIX,
  DEFAULT_TEMPLATE_ID,
  customRecordBody,
  isCustomTemplateTheme,
  localizedSystemName,
  mergePalette,
  normalizeTemplateName,
  paletteDiff,
  resolveBodyPalette,
  resolvePaletteKey,
  templateDisplayName,
  templateSupportsScheme,
} from './template-domain.ts'
import { loadTemplateStorage, saveTemplateStorage } from './template-storage.ts'
import type {
  AccentKey,
  ColorMap,
  ColorValue,
  CustomTemplateRecord,
  CustomTemplateTheme,
  DraftOrigin,
  PaletteKey,
  PartialColorMap,
  ResolvedScheme,
  SystemOverrides,
  SystemTemplate,
  TemplateAliases,
  TemplateBody,
  TemplateSelection,
  TemplateStorageEnvelopeV4,
  TemplateView,
} from './types.ts'

/** 面板作用域仅需要 CSS 变量的读写能力，便于测试注入轻量替身。 */
export interface PreviewScopeStyle {
  setProperty(property: string, value: string): void
  removeProperty(property: string): void
}

/** 预览作用域元素（或测试替身）需要满足的最小结构。 */
export interface PreviewScope {
  readonly style: PreviewScopeStyle
}

/** 面板状态快照：组件只读这一份视图，不直接接触存储与主题 DOM。 */
export interface AccentStateSnapshot {
  readonly activeScheme: ResolvedScheme
  readonly themeFollowsSystem: boolean
  readonly previewScheme: ResolvedScheme
  readonly selection: TemplateSelection
  readonly templates: readonly TemplateView[]
  readonly currentTemplateId: string
  readonly currentTemplate: TemplateView
  readonly draftOrigin: DraftOrigin
  readonly draftTemplate: TemplateView
  readonly colors: ColorMap
  readonly appliedColors: ColorMap
  readonly dirtyKeys: readonly AccentKey[]
  readonly dirty: boolean
  readonly editingOtherTarget: boolean
}

/** 新建模板输入。 */
export interface NewTemplateInput {
  readonly name: string
  readonly theme: CustomTemplateTheme
}

/** 模板切换结果：立即应用、需三选一保护或不可用。 */
export type TemplateSwitchOutcome = 'applied' | 'confirm-required' | 'unavailable'

/** 模板名称/来源操作失败原因。 */
export type TemplateErrorReason =
  | 'invalid-name'
  | 'duplicate-name'
  | 'unavailable'
  | 'system-template'

/** 模板级操作结果。 */
export type TemplateActionResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: TemplateErrorReason }

/** 有状态订阅者。 */
type StateListener = (snapshot: AccentStateSnapshot) => void

/** 订阅待应用颜色的监听器。 */
type DraftColorListener = (colors: ColorMap) => void

/** 订阅预览定位的监听器。 */
type PreviewListener = (id: AccentKey) => void

const BASE_SYSTEM_TEMPLATES: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)
let SYSTEM_TEMPLATES: readonly SystemTemplate[] = BASE_SYSTEM_TEMPLATES
const dirtyColorListeners = new Set<DraftColorListener>()
const stateListeners = new Set<StateListener>()
const previewListeners = new Set<PreviewListener>()

let stored: TemplateStorageEnvelopeV4 = loadTemplateStorage(SYSTEM_TEMPLATES).state
let activeScheme: ResolvedScheme = 'light'
let themeFollowsSystem = false
let previewScheme: ResolvedScheme = 'light'
let previewScope: PreviewScope | null = null
let rootColors: ColorMap | null = null
let draftOrigin: DraftOrigin = currentContext()
let draft: ColorMap = appliedColorsForOrigin(draftOrigin)

/** 预览滚动延迟句柄：取色停顿后才滚动，拖动过程中不做布局查询。 */
let revealTimer: ReturnType<typeof setTimeout> | null = null

/** 本轮最后改动的分类键，停顿后用于定位预览样例。 */
let revealTargetId: AccentKey | null = null

/** 待写入的变量键：拖动取色时把高频事件攒起来，每帧只刷一次面板作用域。 */
let visualKeys = new Set<AccentKey>()

/** 已排期的视觉刷新句柄（requestAnimationFrame 返回值）。 */
let visualFrame: number | null = null

/** 判断两个草稿来源是否指向同一个模板色板。 */
function sameOrigin(left: DraftOrigin, right: DraftOrigin): boolean {
  return left.templateId === right.templateId
    && left.paletteKey === right.paletteKey
    && left.scheme === right.scheme
}

/** 固定顺序的色板键，用于构造不含动态 delete 的新覆盖表。 */
const PALETTE_KEYS: readonly PaletteKey[] = ['light', 'dark', 'single']

/**
 * 复制系统覆盖并替换指定模板/色板的差异；diff 为 null 或空对象时移除该色板覆盖。
 * @param state - 当前存储状态。
 * @param templateId - 模板 ID。
 * @param paletteKey - 目标色板键。
 * @param diff - 新差异覆盖；null 表示移除。
 * @returns 新的只读覆盖表。
 */
function withPaletteOverride(
  state: TemplateStorageEnvelopeV4,
  templateId: string,
  paletteKey: PaletteKey,
  diff: PartialColorMap | null,
): SystemOverrides {
  const previousTemplate = state.systemOverrides[templateId]
  const nextTemplate: Partial<Record<PaletteKey, PartialColorMap>> = {}
  for (const key of PALETTE_KEYS) {
    if (key === paletteKey) {
      if (diff !== null && Object.keys(diff).length > 0) {
        nextTemplate[key] = diff
      }
      continue
    }
    const existing = previousTemplate?.[key]
    if (existing !== undefined) {
      nextTemplate[key] = existing
    }
  }
  const nextOverrides: Record<string, Partial<Record<PaletteKey, PartialColorMap>>> = {}
  for (const [id, value] of Object.entries(state.systemOverrides)) {
    if (id !== templateId) {
      nextOverrides[id] = value
    }
  }
  if (Object.keys(nextTemplate).length > 0) {
    nextOverrides[templateId] = nextTemplate
  }
  return nextOverrides
}

/**
 * 去掉某个模板的本地别名，构造新的别名表。
 * @param aliases - 旧别名表。
 * @param id - 模板 ID。
 * @returns 新别名表。
 */
function withoutAlias(aliases: TemplateAliases, id: string): TemplateAliases {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(aliases)) {
    if (key !== id) {
      next[key] = value
    }
  }
  return next
}

/** 取当前主题位置解析后的模板主体；目录保证默认模板存在，异常时返回 null。 */
function bodyOfTemplate(id: string, state: TemplateStorageEnvelopeV4 = stored): TemplateBody | null {
  const system = SYSTEM_TEMPLATES.find(template => template.id === id)
  if (system !== undefined) {
    return system.body
  }
  const custom = state.customTemplates.find(template => template.id === id)
  return custom === undefined ? null : customRecordBody(custom)
}

/** 取默认系统模板在某个主题下的原始色板，作为最终兜底。 */
function defaultPalette(scheme: ResolvedScheme): ColorMap {
  const fallback = SYSTEM_TEMPLATES.find(template => template.id === DEFAULT_TEMPLATE_ID)
  if (fallback === undefined) {
    throw new Error(`系统模板目录缺少 ${DEFAULT_TEMPLATE_ID}`)
  }
  const palette = resolveBodyPalette(fallback.body, scheme)
  if (palette === null) {
    throw new Error(`默认模板不适用于 ${scheme}`)
  }
  return palette
}

/** 取当前最终主题对应的草稿来源；失效或不适用的选择回落到默认模板。 */
function currentContext(state: TemplateStorageEnvelopeV4 = stored, scheme: ResolvedScheme = activeScheme): DraftOrigin {
  const selected = state.selection[scheme]
  const body = bodyOfTemplate(selected, state)
  if (body !== null) {
    const paletteKey = resolvePaletteKey(body, scheme)
    if (paletteKey !== null) {
      return { templateId: selected, paletteKey, scheme }
    }
  }
  return { templateId: DEFAULT_TEMPLATE_ID, paletteKey: scheme, scheme }
}

/** 取系统模板某个色板的配置原始色。 */
function systemBaseline(system: SystemTemplate, paletteKey: PaletteKey): ColorMap | null {
  if (system.body.theme === 'follow') {
    if (paletteKey === 'light') {
      return system.body.palettes.light
    }
    if (paletteKey === 'dark') {
      return system.body.palettes.dark
    }
    return null
  }
  return paletteKey === 'single' ? system.body.colors : null
}

/** 按来源解析一份模板色板，并叠加系统模板差异覆盖。 */
function appliedColorsForOrigin(origin: DraftOrigin, state: TemplateStorageEnvelopeV4 = stored): ColorMap {
  const system = SYSTEM_TEMPLATES.find(template => template.id === origin.templateId)
  if (system !== undefined) {
    const base = systemBaseline(system, origin.paletteKey)
    if (base !== null) {
      const override = state.systemOverrides[system.id]?.[origin.paletteKey]
      return mergePalette(base, override)
    }
  }
  const custom = state.customTemplates.find(template => template.id === origin.templateId)
  if (custom !== undefined) {
    return cloneColors(custom.colors)
  }
  return cloneColors(defaultPalette(origin.scheme))
}

/** 当前最终主题应显示在页面上的已应用色板。 */
function currentRootColors(state: TemplateStorageEnvelopeV4 = stored): ColorMap {
  return appliedColorsForOrigin(currentContext(state, activeScheme), state)
}

/** 构造完整模板视图列表：系统模板在前，自定义模板按创建顺序追加。 */
function buildTemplateViews(state: TemplateStorageEnvelopeV4 = stored): TemplateView[] {
  const views: TemplateView[] = []
  for (const template of SYSTEM_TEMPLATES) {
    views.push({
      id: template.id,
      source: 'system',
      names: template.names,
      body: template.body,
      alias: state.aliases[template.id] ?? null,
    })
  }
  for (const template of state.customTemplates) {
    views.push({
      id: template.id,
      source: 'custom',
      name: template.name,
      body: customRecordBody(template),
    })
  }
  return views
}

/** 取视图；找不到时回落默认系统模板视图。 */
function viewOf(id: string, views: readonly TemplateView[] = buildTemplateViews()): TemplateView {
  return views.find(view => view.id === id)
    ?? views.find(view => view.id === DEFAULT_TEMPLATE_ID)
    ?? {
      id: DEFAULT_TEMPLATE_ID,
      source: 'system',
      names: { zh: '默认模板' },
      body: { theme: 'follow', palettes: { light: defaultPalette('light'), dark: defaultPalette('dark') } },
      alias: null,
    }
}

/** 计算草稿相对其上次应用色板的差异分类。 */
function draftDirtyKeys(): AccentKey[] {
  const baseline = appliedColorsForOrigin(draftOrigin)
  return ACCENT_KEYS.filter(key => draft[key] !== baseline[key])
}

/** 生成当前状态快照。 */
function createSnapshot(): AccentStateSnapshot {
  const views = buildTemplateViews()
  const currentContextValue = currentContext()
  const currentTemplateId = currentContextValue.templateId
  const baseline = appliedColorsForOrigin(draftOrigin)
  const keys = draftDirtyKeys()
  return {
    activeScheme,
    themeFollowsSystem,
    previewScheme,
    selection: { ...stored.selection },
    templates: views,
    currentTemplateId,
    currentTemplate: viewOf(currentTemplateId, views),
    draftOrigin: { ...draftOrigin },
    draftTemplate: viewOf(draftOrigin.templateId, views),
    colors: cloneColors(draft),
    appliedColors: baseline,
    dirtyKeys: keys,
    dirty: keys.length > 0,
    editingOtherTarget: !sameOrigin(draftOrigin, currentContextValue),
  }
}

/** 通知所有状态订阅者：模板、主题、草稿或预览底色发生变化。 */
function emitState(): void {
  const snapshot = createSnapshot()
  for (const listener of stateListeners) {
    listener(snapshot)
  }
  for (const listener of dirtyColorListeners) {
    listener(cloneColors(snapshot.colors))
  }
}

/** 把当前已应用配色写入根元素；按差异键批量写入，初次写入时全量。 */
function writeRootColors(colors: ColorMap, force = false): void {
  if (typeof document === 'undefined') {
    rootColors = cloneColors(colors)
    return
  }
  const root = document.documentElement
  const previous = rootColors
  const keys = force || previous === null ? ACCENT_KEYS : ACCENT_KEYS.filter(key => colors[key] !== previous[key])
  for (const key of keys) {
    const value = colors[key]
    if (value === null) {
      root.style.removeProperty(cssVarName(key))
    } else {
      root.style.setProperty(cssVarName(key), value)
    }
  }
  if (force || previous === null || keys.includes('think')) {
    if (colors.think === null) {
      root.removeAttribute('data-dsh-accent-think')
    } else {
      root.setAttribute('data-dsh-accent-think', '')
    }
  }
  if (force || previous === null) {
    root.setAttribute('data-dsh-accent', 'on')
  }
  rootColors = cloneColors(colors)
}

/** 把当前最终主题的已应用色板同步到根元素。 */
function writeRootFromState(): void {
  writeRootColors(currentRootColors())
}

/** 把草稿颜色写到面板作用域，只影响预览区域。 */
function applyDraftToScope(keys: Iterable<AccentKey>): void {
  const scope = previewScope
  if (scope === null) {
    return
  }
  for (const key of keys) {
    const value = draft[key]
    if (value === null) {
      scope.style.removeProperty(cssVarName(key))
    } else {
      scope.style.setProperty(cssVarName(key), value)
    }
  }
}

/** 清理动画帧调度。 */
function cancelVisual(): void {
  if (visualFrame !== null) {
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(visualFrame)
    }
    visualFrame = null
  }
}

/** 立即把攒下的颜色写进面板作用域并通知界面重新渲染。 */
function flushVisual(): void {
  cancelVisual()
  const keys = visualKeys
  visualKeys = new Set<AccentKey>()
  if (keys.size === 0) {
    return
  }
  applyDraftToScope(keys)
  emitState()
}

/** 排一次面板视觉刷新；拖动取色只写面板作用域。 */
function scheduleVisual(id: AccentKey): void {
  visualKeys.add(id)
  if (visualFrame !== null) {
    return
  }
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    visualFrame = window.requestAnimationFrame(flushVisual)
    return
  }
  flushVisual()
}

/** 立即完成一次离散草稿操作（还原/使用原色），取消未执行的拖动帧。 */
function applyDiscreteDraftChange(): void {
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  applyDraftToScope(ACCENT_KEYS)
  emitState()
}

/** 丢弃待执行定位并触发最近一次预览定位。 */
function flushPreviewReveal(): void {
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
    revealTimer = null
  }
  const id = revealTargetId
  revealTargetId = null
  if (id !== null) {
    for (const listener of previewListeners) {
      listener(id)
    }
  }
}

/** 延迟定位预览；拖动过程中不查询布局。 */
function schedulePreviewReveal(id: AccentKey): void {
  revealTargetId = id
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
  }
  revealTimer = setTimeout(flushPreviewReveal, REVEAL_DELAY_MS)
}

/** 取消待执行的预览定位，面板卸载时调用。 */
export function cancelPreviewReveal(): void {
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
    revealTimer = null
  }
  revealTargetId = null
}

/** 用当前最终主题的已应用色板重置草稿和来源。 */
function rebaseDraftToCurrent(): void {
  draftOrigin = currentContext()
  draft = appliedColorsForOrigin(draftOrigin)
}

/** 用一个状态里的选择替换当前存储，并重新加载草稿。 */
function applyStoredState(next: TemplateStorageEnvelopeV4): void {
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  stored = next
  saveTemplateStorage(stored)
  rebaseDraftToCurrent()
  writeRootFromState()
  applyDraftToScope(ACCENT_KEYS)
  emitState()
}

/**
 * 把草稿写回其来源模板，返回新存储与差异分类；不写页面、不通知订阅者。
 * @param state - 当前存储状态。
 * @param origin - 草稿来源。
 * @param colors - 待应用完整草稿。
 * @returns 新状态与相对旧已应用值的差异分类。
 */
function commitDraft(
  state: TemplateStorageEnvelopeV4,
  origin: DraftOrigin,
  colors: ColorMap,
): { readonly state: TemplateStorageEnvelopeV4; readonly keys: AccentKey[] } {
  const oldApplied = appliedColorsForOrigin(origin, state)
  const keys = ACCENT_KEYS.filter(key => colors[key] !== oldApplied[key])
  const system = SYSTEM_TEMPLATES.find(template => template.id === origin.templateId)
  if (system !== undefined) {
    const baseline = systemBaseline(system, origin.paletteKey)
    if (baseline === null) {
      return { state, keys: [] }
    }
    const diff = paletteDiff(baseline, colors)
    const nextOverrides = withPaletteOverride(state, system.id, origin.paletteKey, diff)
    return { state: { ...state, systemOverrides: nextOverrides }, keys }
  }
  const custom = state.customTemplates.find(template => template.id === origin.templateId)
  if (custom === undefined) {
    return { state, keys: [] }
  }
  const nextCustom = state.customTemplates.map(template => (
    template.id === custom.id ? { ...template, colors: cloneColors(colors) } : template
  ))
  return { state: { ...state, customTemplates: nextCustom }, keys }
}

/** 应用主题选择：通用模板同时占两位，其余只替换当前最终主题位置。 */
function selectionWithTemplate(
  state: TemplateStorageEnvelopeV4,
  id: string,
  scheme: ResolvedScheme,
): TemplateStorageEnvelopeV4 | null {
  const body = bodyOfTemplate(id, state)
  if (body === null || !templateSupportsScheme(body.theme, scheme)) {
    return null
  }
  const selection: TemplateSelection = body.theme === 'any'
    ? { light: id, dark: id }
    : { ...state.selection, [scheme]: id }
  return { ...state, selection }
}

/** 判断名称是否已被其他模板占用（按指定语言的显示名）。 */
function nameIsTaken(name: string, locale: string, excludeId?: string): boolean {
  return buildTemplateViews().some(template => (
    template.id !== excludeId && templateDisplayName(template, locale) === name
  ))
}

/** 生成自定义模板 ID。 */
function createCustomTemplateId(): string {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi.randomUUID === 'function') {
    return CUSTOM_TEMPLATE_PREFIX + cryptoApi.randomUUID()
  }
  return `${CUSTOM_TEMPLATE_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * 在插件启动时以 DSH 最终主题初始化页面配色，并强制全量刷新根元素。
 * @param scheme - DSH 最终色彩方案。
 */
export function setInitialScheme(scheme: ResolvedScheme, followsSystem = false): void {
  activeScheme = scheme
  themeFollowsSystem = followsSystem
  previewScheme = scheme
  rebaseDraftToCurrent()
  writeRootColors(currentRootColors(), true)
  emitState()
}

/**
 * 响应 DSH 最终主题变化：切换已应用页面；有未应用草稿时保留其来源且不提交。
 * @param scheme - 新的最终色彩方案。
 */
export function syncResolvedScheme(scheme: ResolvedScheme, followsSystem = themeFollowsSystem): void {
  const sameScheme = scheme === activeScheme
  if (sameScheme && followsSystem === themeFollowsSystem) {
    return
  }
  if (sameScheme) {
    themeFollowsSystem = followsSystem
    emitState()
    return
  }
  const previousScheme = activeScheme
  const wasDirty = draftDirtyKeys().length > 0
  activeScheme = scheme
  themeFollowsSystem = followsSystem
  if (!wasDirty) {
    rebaseDraftToCurrent()
    if (previewScheme === previousScheme) {
      previewScheme = scheme
    }
    applyDraftToScope(ACCENT_KEYS)
  }
  writeRootFromState()
  emitState()
}

/**
 * 面板挂载：从当前最终主题的模板已应用色板开始编辑。
 */
export function beginDraft(): void {
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  rebaseDraftToCurrent()
  applyDraftToScope(ACCENT_KEYS)
  emitState()
}

/** 面板卸载时丢弃未应用颜色修改。 */
export const discardDraft: () => void = beginDraft

/**
 * 绑定或解绑预览作用域；挂载时把整份草稿写到面板作用域。
 * @param element - 面板根节点或轻量测试替身，null 表示卸载。
 */
export function setPreviewScope(element: PreviewScope | null): void {
  previewScope = element
  if (element !== null) {
    applyDraftToScope(ACCENT_KEYS)
  }
}

/**
 * 切换预览底色；不改变 DSH 主题、根元素配色或模板选择。
 * @param scheme - 预览底色。
 */
export function setPreviewScheme(scheme: ResolvedScheme): void {
  if (scheme === previewScheme) {
    return
  }
  previewScheme = scheme
  emitState()
}

/**
 * 修改单个分类的草稿颜色：只更新草稿与预览，不写根元素、不落盘。
 * @param id - 分类键。
 * @param value - 新颜色；null 表示原色。
 */
export function setColor(id: AccentKey, value: ColorValue): void {
  const next = value === null ? null : sanitizeColor(value)
  if (value !== null && next === null) {
    return
  }
  if (draft[id] === next) {
    return
  }
  const updated = cloneColors(draft)
  updated[id] = next
  draft = updated
  scheduleVisual(id)
  schedulePreviewReveal(id)
}

/**
 * 单项还原：把分类草稿恢复为当前来源模板上次应用值。
 * @param id - 分类键。
 */
export function revertColor(id: AccentKey): void {
  const baseline = appliedColorsForOrigin(draftOrigin)
  if (draft[id] === baseline[id]) {
    return
  }
  const updated = cloneColors(draft)
  updated[id] = baseline[id]
  draft = updated
  if (draftDirtyKeys().length === 0) {
    if (!sameOrigin(draftOrigin, currentContext())) {
      rebaseDraftToCurrent()
    }
  }
  applyDiscreteDraftChange()
}

/**
 * 使用原色：把分类草稿设为 null，等待“应用”写入当前模板。
 * @param id - 分类键。
 */
export function useNativeColor(id: AccentKey): void {
  if (draft[id] === null) {
    return
  }
  const updated = cloneColors(draft)
  updated[id] = null
  draft = updated
  applyDiscreteDraftChange()
  schedulePreviewReveal(id)
}

/** 还原全部更改：丢弃草稿并跟随当前最终主题的已应用色板。 */
export const revertAllDraft: () => void = beginDraft

/**
 * 待应用草稿相对其来源模板已应用值的差异键。
 * @returns 差异分类键。
 */
export function dirtyKeys(): AccentKey[] {
  return draftDirtyKeys()
}

/**
 * 判断一份配色相对当前草稿来源的已应用值是否有差异。
 * @param colors - 待比较配色。
 * @returns 存在任意差异时为 true。
 */
export function hasPending(colors: ColorMap): boolean {
  const baseline = appliedColorsForOrigin(draftOrigin)
  return ACCENT_KEYS.some(key => colors[key] !== baseline[key])
}

/**
 * 应用草稿到其来源模板并持久化；不新建模板，不改变选择。
 * @returns 本次写入的分类键；无差异时为空。
 */
export function applyDraft(): AccentKey[] {
  const commit = commitDraft(stored, draftOrigin, draft)
  if (commit.keys.length === 0) {
    return []
  }
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  stored = commit.state
  saveTemplateStorage(stored)
  rebaseDraftToCurrent()
  writeRootFromState()
  applyDraftToScope(ACCENT_KEYS)
  emitState()
  return commit.keys
}

/**
 * 选择可用模板；无草稿修改时立即应用并保存选择，有修改时返回需确认状态。
 * @param id - 目标模板 ID。
 * @returns 切换结果。
 */
export function selectTemplate(id: string): TemplateSwitchOutcome {
  const body = bodyOfTemplate(id)
  if (body === null || !templateSupportsScheme(body.theme, activeScheme)) {
    return 'unavailable'
  }
  if (id === currentContext().templateId) {
    return 'applied'
  }
  if (draftDirtyKeys().length > 0) {
    return 'confirm-required'
  }
  const next = selectionWithTemplate(stored, id, activeScheme)
  if (next === null) {
    return 'unavailable'
  }
  applyStoredState(next)
  return 'applied'
}

/**
 * 处理需确认的模板切换：先应用旧模板修改再切换，或丢弃修改后切换。
 * @param id - 目标模板 ID。
 * @param choice - apply 或 discard。
 * @returns 是否完成切换。
 */
export function resolveTemplateSwitch(id: string, choice: 'apply' | 'discard'): boolean {
  const body = bodyOfTemplate(id)
  if (body === null || !templateSupportsScheme(body.theme, activeScheme)) {
    return false
  }
  if (id === currentContext().templateId) {
    return false
  }
  const base = choice === 'apply' ? commitDraft(stored, draftOrigin, draft).state : stored
  const next = selectionWithTemplate(base, id, activeScheme)
  if (next === null) {
    return false
  }
  applyStoredState(next)
  return true
}

/**
 * 将当前系统模板在 DSH 最终主题下使用的色板重置为配置原始值。
 * @returns 操作结果；自定义模板不可重置。
 */
export function resetCurrentSystemTemplate(): TemplateActionResult {
  const origin = currentContext()
  const system = SYSTEM_TEMPLATES.find(template => template.id === origin.templateId)
  if (system === undefined) {
    return { ok: false, reason: 'unavailable' }
  }
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  const previousTemplate = stored.systemOverrides[system.id]
  if (previousTemplate !== undefined && Object.prototype.hasOwnProperty.call(previousTemplate, origin.paletteKey)) {
    const nextOverrides = withPaletteOverride(stored, system.id, origin.paletteKey, null)
    stored = { ...stored, systemOverrides: nextOverrides }
    saveTemplateStorage(stored)
  }
  rebaseDraftToCurrent()
  writeRootFromState()
  applyDraftToScope(ACCENT_KEYS)
  emitState()
  return { ok: true, id: system.id }
}

/**
 * 新建自定义模板：名称与主题范围必填，复制当前草稿完整配色并立即保存。
 * @param input - 名称与主题范围。
 * @param locale - 用于重名检查的当前语言。
 * @returns 创建结果。
 */
export function createTemplate(input: NewTemplateInput, locale = 'zh'): TemplateActionResult {
  const name = normalizeTemplateName(input.name)
  if (name === null) {
    return { ok: false, reason: 'invalid-name' }
  }
  if (!isCustomTemplateTheme(input.theme)) {
    return { ok: false, reason: 'unavailable' }
  }
  if (nameIsTaken(name, locale)) {
    return { ok: false, reason: 'duplicate-name' }
  }
  const id = createCustomTemplateId()
  const record: CustomTemplateRecord = {
    id,
    name,
    theme: input.theme,
    colors: cloneColors(draft),
  }
  let next: TemplateStorageEnvelopeV4 = {
    ...stored,
    customTemplates: [...stored.customTemplates, record],
  }
  const applicable = templateSupportsScheme(input.theme, activeScheme)
  if (applicable) {
    const selected = selectionWithTemplate(next, id, activeScheme)
    if (selected === null) {
      return { ok: false, reason: 'unavailable' }
    }
    next = selected
  }
  stored = next
  saveTemplateStorage(stored)
  if (applicable) {
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    rebaseDraftToCurrent()
    writeRootFromState()
  }
  applyDraftToScope(ACCENT_KEYS)
  emitState()
  return { ok: true, id }
}

/**
 * 重命名任意模板：立即保存，不改 ID、来源、主题范围、颜色、选择或草稿。
 * @param id - 模板 ID。
 * @param rawName - 新名称。
 * @param locale - 当前语言。
 * @returns 操作结果。
 */
export function renameTemplate(id: string, rawName: string, locale = 'zh'): TemplateActionResult {
  const name = normalizeTemplateName(rawName)
  if (name === null) {
    return { ok: false, reason: 'invalid-name' }
  }
  const views = buildTemplateViews()
  const target = views.find(view => view.id === id)
  if (target === undefined) {
    return { ok: false, reason: 'unavailable' }
  }
  if (nameIsTaken(name, locale, id)) {
    return { ok: false, reason: 'duplicate-name' }
  }
  if (target.source === 'system') {
    const defaultName = localizedSystemName(target.names, locale, target.id)
    if (name === defaultName) {
      stored = { ...stored, aliases: withoutAlias(stored.aliases, id) }
    } else {
      stored = { ...stored, aliases: { ...stored.aliases, [id]: name } }
    }
  } else {
    const templates = stored.customTemplates.map(template => (
      template.id === id ? { ...template, name } : template
    ))
    stored = { ...stored, customTemplates: templates, aliases: withoutAlias(stored.aliases, id) }
  }
  saveTemplateStorage(stored)
  emitState()
  return { ok: true, id }
}

/**
 * 删除自定义模板，并让引用它的主题位置立即回退默认模板。
 * @param id - 模板 ID。
 * @returns 操作结果；系统模板不可删除。
 */
export function deleteTemplate(id: string): TemplateActionResult {
  const system = SYSTEM_TEMPLATES.find(template => template.id === id)
  if (system !== undefined) {
    return { ok: false, reason: 'system-template' }
  }
  const target = stored.customTemplates.find(template => template.id === id)
  if (target === undefined) {
    return { ok: false, reason: 'unavailable' }
  }
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  const customTemplates = stored.customTemplates.filter(template => template.id !== id)
  const selection: TemplateSelection = {
    light: stored.selection.light === id ? DEFAULT_TEMPLATE_ID : stored.selection.light,
    dark: stored.selection.dark === id ? DEFAULT_TEMPLATE_ID : stored.selection.dark,
  }
  stored = { ...stored, customTemplates, selection, aliases: withoutAlias(stored.aliases, id) }
  saveTemplateStorage(stored)
  if (
    draftOrigin.templateId === id
    || (!sameOrigin(draftOrigin, currentContext()) && draftDirtyKeys().length === 0)
  ) {
    rebaseDraftToCurrent()
    applyDraftToScope(ACCENT_KEYS)
  }
  writeRootFromState()
  emitState()
  return { ok: true, id }
}

/**
 * 订阅完整面板状态；模板、主题、草稿与预览变化都会通知。
 * @param listener - 状态快照回调。
 * @returns 取消订阅函数。
 */
export function subscribeState(listener: StateListener): () => void {
  stateListeners.add(listener)
  return () => {
    stateListeners.delete(listener)
  }
}

/**
 * 订阅草稿颜色变化（兼容旧预览与测试接口）。
 * @param listener - 颜色回调。
 * @returns 取消订阅函数。
 */
export function subscribeColors(listener: DraftColorListener): () => void {
  dirtyColorListeners.add(listener)
  return () => {
    dirtyColorListeners.delete(listener)
  }
}

/**
 * 订阅预览定位事件。
 * @param listener - 取色后的回调。
 * @returns 取消订阅函数。
 */
export function subscribePreview(listener: PreviewListener): () => void {
  previewListeners.add(listener)
  return () => {
    previewListeners.delete(listener)
  }
}

/**
 * 读取当前草稿配色副本。
 * @returns 草稿浅拷贝。
 */
export function getColors(): ColorMap {
  return cloneColors(draft)
}

/**
 * 读取草稿来源模板上次应用后的色板副本，用于判断是否可应用与单项还原。
 * @returns 已应用色板浅拷贝。
 */
export function getAppliedColors(): ColorMap {
  return appliedColorsForOrigin(draftOrigin)
}

/**
 * 读取面板状态快照，供组件首次渲染和测试使用。
 * @returns 当前快照。
 */
export function getStateSnapshot(): AccentStateSnapshot {
  return createSnapshot()
}

/**
 * 预览行颜色：优先读取草稿变量，缺省时按分类回落到预览作用域原生令牌。
 * @param id - 分类键。
 * @returns CSS color 表达式。
 */
export function previewColor(id: AccentKey): string {
  const fallback = id === 'inlineCode'
    ? 'var(--dsh-accent-preview-link)'
    : id === 'think'
      ? 'var(--dsh-accent-preview-think)'
      : 'var(--dsh-accent-preview-label)'
  return `var(${cssVarName(id)}, ${fallback})`
}

/**
 * 仅测试使用：清空动画帧并重新加载存储与默认草稿，避免模块级状态跨用例污染。
 * @param scheme - 测试期望的最终方案，默认浅色。
 */
export function resetStateForTesting(
  scheme: ResolvedScheme = 'light',
  templates: readonly SystemTemplate[] = BASE_SYSTEM_TEMPLATES,
): void {
  cancelVisual()
  cancelPreviewReveal()
  visualKeys = new Set<AccentKey>()
  previewScope = null
  rootColors = null
  SYSTEM_TEMPLATES = templates
  stored = loadTemplateStorage(SYSTEM_TEMPLATES).state
  activeScheme = scheme
  themeFollowsSystem = false
  previewScheme = scheme
  rebaseDraftToCurrent()
}

/** 暴露当前舞台，仅用于确认状态层未误读 DSH 偏好而非最终方案。 */
export { currentRootColors as readCurrentPalette }
