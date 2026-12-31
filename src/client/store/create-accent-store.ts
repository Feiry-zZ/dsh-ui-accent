import { ACCENT_KEYS, cloneColors, cssVarName, sanitizeColor } from '../colors.ts'
import { REVEAL_DELAY_MS } from '../constants.ts'
import {
  defaultTemplateId,
  isDefaultTemplateId,
  isTemplateScheme,
  localizedSystemName,
  normalizeTemplateName,
} from '../template-domain.ts'
import type {
  AccentKey,
  ColorMap,
  ColorValue,
  DraftOrigin,
  ResolvedScheme,
  TemplateSelection,
  TemplateStorageEnvelopeV5,
} from '../types.ts'
import {
  appliedColorsForOrigin,
  buildTemplateViews,
  commitDraft,
  createCustomTemplateId,
  createCustomTemplateRecord,
  currentContext,
  currentRootColors,
  diffKeys,
  nameIsTaken,
  sameOrigin,
  selectionWithTemplate,
  viewOf,
  viewOfId,
  withoutAlias,
  withSystemOverride,
} from './helpers.ts'
import type {
  AccentStateListener,
  AccentStateSnapshot,
  AccentStore,
  AccentStoreOptions,
  AccentPreviewListener,
  NewTemplateInput,
  PreviewScope,
  TemplateActionResult,
  TemplateSwitchOutcome,
} from './types.ts'

/**
 * 创建一个插件激活独占的状态实例；存储、主题、页面根与调度能力均由调用方注入。
 * @param options - 当前激活的系统模板目录与外部端口。
 * @returns 可读取、订阅、执行动作并释放的状态实例。
 */
export function createAccentStore(options: AccentStoreOptions): AccentStore {
  const { templates, storage, theme, root, visual } = options
  let stored: TemplateStorageEnvelopeV5 = storage.load(templates).state
  let activeScheme: ResolvedScheme = theme.getScheme()
  let previewScope: PreviewScope | null = null
  let draftOrigin: DraftOrigin = currentContext(templates, stored, activeScheme)
  let draft: ColorMap = appliedColorsForOrigin(templates, stored, draftOrigin, activeScheme)
  let disposed = false
  let snapshotCache: AccentStateSnapshot | null = null

  const stateListeners = new Set<AccentStateListener>()
  const previewListeners = new Set<AccentPreviewListener>()

  let revealCancel: (() => void) | null = null
  let revealTargetId: AccentKey | null = null
  let visualKeys = new Set<AccentKey>()
  let visualCancel: (() => void) | null = null

  function invalidateSnapshot(): void {
    snapshotCache = null
  }

  function baselineColors(): ColorMap {
    return appliedColorsForOrigin(templates, stored, draftOrigin, activeScheme)
  }

  function currentTemplateId(): string {
    return currentContext(templates, stored, activeScheme).templateId
  }

  function dirtyNow(): AccentKey[] {
    return diffKeys(draft, baselineColors())
  }

  function createSnapshot(): AccentStateSnapshot {
    const views = buildTemplateViews(templates, stored)
    const currentTemplateIdValue = currentTemplateId()
    const baseline = baselineColors()
    const keys = dirtyNow()
    return {
      activeScheme,
      selection: { ...stored.selection },
      templates: views,
      currentTemplateId: currentTemplateIdValue,
      currentTemplate: viewOf(currentTemplateIdValue, views, templates, activeScheme),
      draftOrigin: { ...draftOrigin },
      draftTemplate: viewOf(draftOrigin.templateId, views, templates, activeScheme),
      colors: cloneColors(draft),
      appliedColors: baseline,
      dirtyKeys: keys,
      dirty: keys.length > 0,
    }
  }

  function getSnapshot(): AccentStateSnapshot {
    if (snapshotCache === null) {
      snapshotCache = createSnapshot()
    }
    return snapshotCache
  }

  function emitState(): void {
    if (disposed) {
      return
    }
    invalidateSnapshot()
    const snapshot = getSnapshot()
    for (const listener of [...stateListeners]) {
      listener(snapshot)
    }
  }

  function writeRootFromState(): void {
    root.apply(currentRootColors(templates, stored, activeScheme))
  }

  function applyDraftToScope(keys: readonly AccentKey[]): void {
    if (previewScope !== null) {
      visual.applyScope(previewScope, draft, keys)
    }
  }

  function cancelVisual(): void {
    if (visualCancel !== null) {
      visualCancel()
      visualCancel = null
    }
  }

  function flushVisual(): void {
    const keys = visualKeys
    visualKeys = new Set<AccentKey>()
    if (keys.size === 0) {
      return
    }
    applyDraftToScope([...keys])
    emitState()
  }

  function scheduleVisual(id: AccentKey): void {
    visualKeys.add(id)
    if (visualCancel !== null || disposed) {
      return
    }
    visualCancel = visual.requestFrame(() => {
      visualCancel = null
      flushVisual()
    })
  }

  function applyDiscreteDraftChange(): void {
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
  }

  function flushPreviewReveal(): void {
    if (disposed) {
      return
    }
    revealCancel = null
    const id = revealTargetId
    revealTargetId = null
    if (id !== null) {
      for (const listener of [...previewListeners]) {
        listener(id)
      }
    }
  }

  function cancelPreviewReveal(): void {
    if (revealCancel !== null) {
      revealCancel()
      revealCancel = null
    }
    revealTargetId = null
  }

  function schedulePreviewReveal(id: AccentKey): void {
    if (disposed) {
      return
    }
    revealTargetId = id
    if (revealCancel !== null) {
      revealCancel()
    }
    revealCancel = visual.requestTimeout(flushPreviewReveal, REVEAL_DELAY_MS)
  }

  function rebaseDraftToCurrent(): void {
    draftOrigin = currentContext(templates, stored, activeScheme)
    draft = appliedColorsForOrigin(templates, stored, draftOrigin, activeScheme)
  }

  function applyStoredState(next: TemplateStorageEnvelopeV5): void {
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    stored = next
    storage.save(stored)
    rebaseDraftToCurrent()
    writeRootFromState()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
  }

  function switchStoredState(next: TemplateStorageEnvelopeV5, targetScheme: 'light' | 'dark'): boolean {
    if (targetScheme === activeScheme) {
      applyStoredState(next)
      return true
    }
    const previous = stored
    stored = next
    storage.save(stored)
    try {
      theme.setScheme(targetScheme)
    } catch {
      stored = previous
      storage.save(stored)
      emitState()
      return false
    }
    if (activeScheme !== targetScheme) {
      emitState()
    }
    return true
  }

  function selectTemplate(id: string): TemplateSwitchOutcome {
    if (disposed) {
      return 'unavailable'
    }
    const target = viewOfId(id, templates, stored)
    if (target === undefined) {
      return 'unavailable'
    }
    const targetScheme = target.theme
    if (targetScheme === activeScheme && id === currentTemplateId()) {
      return 'applied'
    }
    if (dirtyNow().length > 0) {
      return 'confirm-required'
    }
    const next = selectionWithTemplate(templates, stored, id, targetScheme)
    if (next === null) {
      return 'unavailable'
    }
    return switchStoredState(next, targetScheme) ? 'applied' : 'unavailable'
  }

  function resolveTemplateSwitch(id: string, choice: 'apply' | 'discard'): boolean {
    if (disposed) {
      return false
    }
    const target = viewOfId(id, templates, stored)
    if (target === undefined) {
      return false
    }
    const targetScheme = target.theme
    if (targetScheme === activeScheme && id === currentTemplateId()) {
      return false
    }
    const base = choice === 'apply'
      ? commitDraft(templates, stored, draftOrigin, draft, activeScheme).state
      : stored
    const next = selectionWithTemplate(templates, base, id, targetScheme)
    if (next === null) {
      return false
    }
    return switchStoredState(next, targetScheme)
  }

  function resetCurrentSystemTemplate(): TemplateActionResult {
    if (disposed) {
      return { ok: false, reason: 'unavailable' }
    }
    const origin = currentTemplateId()
    const system = templates.find(template => template.id === origin)
    if (system === undefined) {
      return { ok: false, reason: 'unavailable' }
    }
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    if (stored.systemOverrides[system.id] !== undefined) {
      const nextOverrides = withSystemOverride(stored, system.id, null)
      stored = { ...stored, systemOverrides: nextOverrides }
      storage.save(stored)
    }
    rebaseDraftToCurrent()
    writeRootFromState()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
    return { ok: true, id: system.id }
  }

  function createTemplate(input: NewTemplateInput, locale = 'zh'): TemplateActionResult {
    if (disposed) {
      return { ok: false, reason: 'unavailable' }
    }
    const name = normalizeTemplateName(input.name)
    if (name === null) {
      return { ok: false, reason: 'invalid-name' }
    }
    if (!isTemplateScheme(input.theme)) {
      return { ok: false, reason: 'unavailable' }
    }
    if (nameIsTaken(templates, stored, name, locale, input.theme)) {
      return { ok: false, reason: 'duplicate-name' }
    }
    const id = createCustomTemplateId()
    const record = createCustomTemplateRecord(id, name, input.theme, draft)
    let next: TemplateStorageEnvelopeV5 = {
      ...stored,
      customTemplates: [...stored.customTemplates, record],
    }
    const applicable = input.theme === activeScheme
    if (applicable) {
      const selected = selectionWithTemplate(templates, next, id, input.theme)
      if (selected === null) {
        return { ok: false, reason: 'unavailable' }
      }
      next = selected
    }
    stored = next
    storage.save(stored)
    if (applicable) {
      cancelVisual()
      visualKeys = new Set<AccentKey>()
      rebaseDraftToCurrent()
      writeRootFromState()
      applyDraftToScope(ACCENT_KEYS)
    }
    emitState()
    return { ok: true, id }
  }

  function renameTemplate(id: string, rawName: string, locale = 'zh'): TemplateActionResult {
    if (disposed) {
      return { ok: false, reason: 'unavailable' }
    }
    if (isDefaultTemplateId(id)) {
      return { ok: false, reason: 'system-template' }
    }
    const name = normalizeTemplateName(rawName)
    if (name === null) {
      return { ok: false, reason: 'invalid-name' }
    }
    const views = buildTemplateViews(templates, stored)
    const target = views.find(view => view.id === id)
    if (target === undefined) {
      return { ok: false, reason: 'unavailable' }
    }
    if (nameIsTaken(templates, stored, name, locale, target.theme, id)) {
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
      const customTemplates = stored.customTemplates.map(template => (
        template.id === id ? { ...template, name } : template
      ))
      stored = { ...stored, customTemplates, aliases: withoutAlias(stored.aliases, id) }
    }
    storage.save(stored)
    emitState()
    return { ok: true, id }
  }

  function deleteTemplate(id: string): TemplateActionResult {
    if (disposed) {
      return { ok: false, reason: 'unavailable' }
    }
    const system = templates.find(template => template.id === id)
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
    const selection: TemplateSelection = stored.selection[target.theme] === id
      ? { ...stored.selection, [target.theme]: defaultTemplateId(target.theme) }
      : stored.selection
    stored = { ...stored, customTemplates, selection, aliases: withoutAlias(stored.aliases, id) }
    storage.save(stored)
    if (
      draftOrigin.templateId === id
      || (!sameOrigin(draftOrigin, currentContext(templates, stored, activeScheme)) && dirtyNow().length === 0)
    ) {
      rebaseDraftToCurrent()
      applyDraftToScope(ACCENT_KEYS)
    }
    writeRootFromState()
    emitState()
    return { ok: true, id }
  }

  function applyDraft(): AccentKey[] {
    if (disposed) {
      return []
    }
    const commit = commitDraft(templates, stored, draftOrigin, draft, activeScheme)
    if (commit.keys.length === 0) {
      return []
    }
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    stored = commit.state
    storage.save(stored)
    rebaseDraftToCurrent()
    writeRootFromState()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
    return commit.keys
  }

  function beginDraft(): void {
    if (disposed) {
      return
    }
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    rebaseDraftToCurrent()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
  }

  function syncResolvedScheme(scheme: ResolvedScheme): void {
    if (disposed || scheme === activeScheme) {
      return
    }
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    cancelPreviewReveal()
    activeScheme = scheme
    rebaseDraftToCurrent()
    writeRootFromState()
    applyDraftToScope(ACCENT_KEYS)
    emitState()
  }

  function setColor(id: AccentKey, value: ColorValue): void {
    if (disposed) {
      return
    }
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
    invalidateSnapshot()
    scheduleVisual(id)
    schedulePreviewReveal(id)
  }

  function revertColor(id: AccentKey): void {
    if (disposed) {
      return
    }
    const baseline = baselineColors()
    if (draft[id] === baseline[id]) {
      return
    }
    const updated = cloneColors(draft)
    updated[id] = baseline[id]
    draft = updated
    if (dirtyNow().length === 0) {
      if (!sameOrigin(draftOrigin, currentContext(templates, stored, activeScheme))) {
        rebaseDraftToCurrent()
      }
    }
    applyDiscreteDraftChange()
  }

  function setPreviewScope(scope: PreviewScope | null): void {
    if (disposed) {
      return
    }
    previewScope = scope
    if (scope !== null) {
      applyDraftToScope(ACCENT_KEYS)
    }
  }

  function dispose(): void {
    if (disposed) {
      return
    }
    disposed = true
    cancelVisual()
    visualKeys = new Set<AccentKey>()
    cancelPreviewReveal()
    stateListeners.clear()
    previewListeners.clear()
    previewScope = null
    snapshotCache = null
    root.dispose()
  }

  root.apply(currentRootColors(templates, stored, activeScheme), true)

  return {
    getSnapshot,
    subscribe(listener) {
      if (disposed) {
        return () => {
          // 已释放实例不再接收订阅。
        }
      }
      stateListeners.add(listener)
      return () => {
        stateListeners.delete(listener)
      }
    },
    subscribePreview(listener) {
      if (disposed) {
        return () => {
          // 已释放实例不再接收订阅。
        }
      }
      previewListeners.add(listener)
      return () => {
        previewListeners.delete(listener)
      }
    },
    getColors: () => cloneColors(draft),
    getAppliedColors: () => baselineColors(),
    dirtyKeys: dirtyNow,
    hasPending(colors) {
      const baseline = baselineColors()
      return ACCENT_KEYS.some(key => colors[key] !== baseline[key])
    },
    previewColor(id) {
      const fallback = id === 'inlineCode'
        ? 'var(--dsh-accent-preview-link)'
        : id === 'think'
          ? 'var(--dsh-accent-preview-think)'
          : 'var(--dsh-accent-preview-label)'
      return `var(${cssVarName(id)}, ${fallback})`
    },
    setColor,
    revertColor,
    revertAllDraft: beginDraft,
    beginDraft,
    discardDraft: beginDraft,
    applyDraft,
    setPreviewScope,
    cancelPreviewReveal,
    syncResolvedScheme,
    selectTemplate,
    resolveTemplateSwitch,
    createTemplate,
    renameTemplate,
    deleteTemplate,
    resetCurrentSystemTemplate,
    dispose,
  }
}
