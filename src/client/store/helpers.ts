import { ACCENT_KEYS, cloneColors } from '../colors.ts'
import {
  CUSTOM_TEMPLATE_PREFIX,
  defaultTemplateId,
  paletteDiff,
  resolvedTemplateColors,
  templateDisplayName,
} from '../template-domain.ts'
import type {
  AccentKey,
  ColorMap,
  CustomTemplateRecord,
  DraftOrigin,
  PartialColorMap,
  ResolvedScheme,
  SystemOverrides,
  SystemTemplate,
  TemplateAliases,
  TemplateSelection,
  TemplateStorageEnvelopeV5,
  TemplateView,
} from '../types.ts'

/**
 * 判断两个草稿来源是否指向同一个模板。
 * @param left - 左侧来源。
 * @param right - 右侧来源。
 * @returns ID 相同时为 true。
 */
export function sameOrigin(left: DraftOrigin, right: DraftOrigin): boolean {
  return left.templateId === right.templateId
}

/**
 * 复制系统覆盖并替换指定模板的差异；diff 为 null 或空对象时移除该模板覆盖。
 * @param state - 当前存储状态。
 * @param templateId - 模板 ID。
 * @param diff - 新差异覆盖；null 表示移除。
 * @returns 新的只读覆盖表。
 */
export function withSystemOverride(
  state: TemplateStorageEnvelopeV5,
  templateId: string,
  diff: PartialColorMap | null,
): SystemOverrides {
  const next: Record<string, PartialColorMap> = {}
  for (const [id, value] of Object.entries(state.systemOverrides)) {
    if (id !== templateId) {
      next[id] = value
    }
  }
  if (diff !== null && Object.keys(diff).length > 0) {
    next[templateId] = diff
  }
  return next
}

/**
 * 去掉某个模板的本地别名，构造新的别名表。
 * @param aliases - 旧别名表。
 * @param id - 模板 ID。
 * @returns 新别名表。
 */
export function withoutAlias(aliases: TemplateAliases, id: string): TemplateAliases {
  const next: Record<string, string> = {}
  for (const [key, value] of Object.entries(aliases)) {
    if (key !== id) {
      next[key] = value
    }
  }
  return next
}

/**
 * 取指定模板 ID 的统一视图；不存在时返回 undefined。
 * @param id - 模板 ID。
 * @param templates - 当前系统模板目录。
 * @param state - 模板存储状态。
 * @returns 模板视图或 undefined。
 */
export function viewOfId(
  id: string,
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
): TemplateView | undefined {
  const system = templates.find(template => template.id === id)
  if (system !== undefined) {
    return {
      id: system.id,
      source: 'system',
      names: system.names,
      theme: system.theme,
      colors: system.colors,
      alias: state.aliases[system.id] ?? null,
    }
  }
  const custom = state.customTemplates.find(template => template.id === id)
  if (custom === undefined) {
    return undefined
  }
  return {
    id: custom.id,
    source: 'custom',
    name: custom.name,
    theme: custom.theme,
    colors: custom.colors,
  }
}

/**
 * 取默认系统模板的原始色板，作为最终兜底。
 * @param templates - 当前系统模板目录。
 * @param scheme - 最终色彩方案。
 * @returns 原始色板。
 */
export function defaultPalette(templates: readonly SystemTemplate[], scheme: ResolvedScheme): ColorMap {
  const fallbackId = defaultTemplateId(scheme)
  const fallback = templates.find(template => template.id === fallbackId)
  if (fallback === undefined) {
    throw new Error(`系统模板目录缺少 ${fallbackId}`)
  }
  return fallback.colors
}

/**
 * 取当前最终主题对应的草稿来源；失效或主题不匹配的选择回落到该主题默认模板。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param scheme - 最终色彩方案。
 * @returns 当前草稿来源。
 */
export function currentContext(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  scheme: ResolvedScheme,
): DraftOrigin {
  const selected = state.selection[scheme]
  const view = viewOfId(selected, templates, state)
  if (view !== undefined && view.theme === scheme) {
    return { templateId: selected }
  }
  return { templateId: defaultTemplateId(scheme) }
}

/**
 * 按来源解析一份模板色板，并叠加系统模板差异覆盖。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param origin - 草稿来源。
 * @param scheme - 最终色彩方案，用于最终兜底。
 * @returns 已应用色板。
 */
export function appliedColorsForOrigin(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  origin: DraftOrigin,
  scheme: ResolvedScheme,
): ColorMap {
  const view = viewOfId(origin.templateId, templates, state)
  if (view !== undefined) {
    return resolvedTemplateColors(view, state.systemOverrides)
  }
  const fallbackId = defaultTemplateId(scheme)
  const fallback = viewOfId(fallbackId, templates, state)
  if (fallback !== undefined) {
    return resolvedTemplateColors(fallback, state.systemOverrides)
  }
  return cloneColors(defaultPalette(templates, scheme))
}

/**
 * 取当前最终主题应显示在页面上的已应用色板。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param scheme - 最终色彩方案。
 * @returns 页面根元素应显示的色板。
 */
export function currentRootColors(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  scheme: ResolvedScheme,
): ColorMap {
  return appliedColorsForOrigin(templates, state, currentContext(templates, state, scheme), scheme)
}

/**
 * 构造完整模板视图列表：系统模板在前，自定义模板按创建顺序追加。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @returns 全部模板视图。
 */
export function buildTemplateViews(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
): TemplateView[] {
  const views: TemplateView[] = []
  for (const template of templates) {
    views.push({
      id: template.id,
      source: 'system',
      names: template.names,
      theme: template.theme,
      colors: template.colors,
      alias: state.aliases[template.id] ?? null,
    })
  }
  for (const template of state.customTemplates) {
    views.push({
      id: template.id,
      source: 'custom',
      name: template.name,
      theme: template.theme,
      colors: template.colors,
    })
  }
  return views
}

/**
 * 取视图；找不到时回落当前主题的默认系统模板视图。
 * @param id - 目标模板 ID。
 * @param views - 全部模板视图。
 * @param templates - 当前系统模板目录。
 * @param scheme - 最终色彩方案。
 * @returns 可用视图。
 */
export function viewOf(
  id: string,
  views: readonly TemplateView[],
  templates: readonly SystemTemplate[],
  scheme: ResolvedScheme,
): TemplateView {
  const fallbackId = defaultTemplateId(scheme)
  return views.find(view => view.id === id)
    ?? views.find(view => view.id === fallbackId)
    ?? views[0]
    ?? {
      id: fallbackId,
      source: 'system',
      names: { zh: '默认模板' },
      theme: scheme,
      colors: defaultPalette(templates, scheme),
      alias: null,
    }
}

/**
 * 计算当前草稿相对基线的差异分类。
 * @param colors - 当前草稿。
 * @param baseline - 已应用基线。
 * @returns 差异分类键。
 */
export function diffKeys(colors: ColorMap, baseline: ColorMap): AccentKey[] {
  return ACCENT_KEYS.filter(key => colors[key] !== baseline[key])
}

/**
 * 把草稿写回其来源模板。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param origin - 草稿来源。
 * @param colors - 完整草稿。
 * @param scheme - 最终色彩方案。
 * @returns 新存储与差异分类。
 */
export function commitDraft(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  origin: DraftOrigin,
  colors: ColorMap,
  scheme: ResolvedScheme,
): { readonly state: TemplateStorageEnvelopeV5; readonly keys: AccentKey[] } {
  const oldApplied = appliedColorsForOrigin(templates, state, origin, scheme)
  const keys = diffKeys(colors, oldApplied)
  const system = templates.find(template => template.id === origin.templateId)
  if (system !== undefined) {
    const diff = paletteDiff(system.colors, colors)
    const nextOverrides = withSystemOverride(state, system.id, diff)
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

/**
 * 更新指定主题位置的选择；模板必须存在且主题匹配。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param id - 目标模板 ID。
 * @param scheme - 目标模板所属主题。
 * @returns 新状态或 null。
 */
export function selectionWithTemplate(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  id: string,
  scheme: ResolvedScheme,
): TemplateStorageEnvelopeV5 | null {
  const view = viewOfId(id, templates, state)
  if (view === undefined || view.theme !== scheme) {
    return null
  }
  const selection: TemplateSelection = { ...state.selection, [scheme]: id }
  return { ...state, selection }
}

/**
 * 判断名称是否已被同一主题的其他模板占用。
 * @param templates - 当前系统模板目录。
 * @param state - 当前存储状态。
 * @param name - 待检查名称。
 * @param locale - 当前语言。
 * @param theme - 目标主题。
 * @param excludeId - 排除的模板 ID。
 * @returns 已被占用时为 true。
 */
export function nameIsTaken(
  templates: readonly SystemTemplate[],
  state: TemplateStorageEnvelopeV5,
  name: string,
  locale: string,
  theme: 'light' | 'dark',
  excludeId?: string,
): boolean {
  return buildTemplateViews(templates, state).some(template => (
    template.theme === theme
    && template.id !== excludeId
    && templateDisplayName(template, locale) === name
  ))
}

/**
 * 生成自定义模板 ID。
 * @returns 新的模板 ID。
 */
export function createCustomTemplateId(): string {
  const cryptoApi = globalThis.crypto
  if (typeof cryptoApi.randomUUID === 'function') {
    return CUSTOM_TEMPLATE_PREFIX + cryptoApi.randomUUID()
  }
  return `${CUSTOM_TEMPLATE_PREFIX}${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

/**
 * 构造新建的自定义模板记录。
 * @param id - 模板 ID。
 * @param name - 归一化后的名称。
 * @param theme - 归属主题。
 * @param colors - 当前草稿的完整快照。
 * @returns 新模板记录。
 */
export function createCustomTemplateRecord(
  id: string,
  name: string,
  theme: 'light' | 'dark',
  colors: ColorMap,
): CustomTemplateRecord {
  return { id, name, theme, colors: cloneColors(colors) }
}
