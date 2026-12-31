// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import {
  DEFAULT_TEMPLATE_ID,
  templateDisplayName,
} from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'
import {
  applyDraft,
  beginDraft,
  createTemplate,
  deleteTemplate,
  dirtyKeys,
  getAppliedColors,
  getColors,
  getStateSnapshot,
  renameTemplate,
  resetCurrentSystemTemplate,
  resetStateForTesting,
  resolveTemplateSwitch,
  revertAllDraft,
  revertColor,
  selectTemplate,
  setColor,
  setInitialScheme,
  setPreviewScheme,
  syncResolvedScheme,
  useNativeColor,
} from '../src/client/state.ts'
import type { ColorMap, SystemTemplate } from '../src/client/types.ts'

const baseTemplates: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)

interface StyleWrite {
  readonly name: string
  readonly value: string | null
}

const rootWrites: StyleWrite[] = []
let pendingFrame: FrameRequestCallback | null = null

function defaultTemplateColors(): { light: ColorMap; dark: ColorMap } {
  const template = baseTemplates.find(item => item.id === DEFAULT_TEMPLATE_ID)
  if (template === undefined || template.body.theme !== 'follow') {
    throw new Error('缺少默认模板')
  }
  return template.body.palettes
}

function readState(templates: readonly SystemTemplate[] = baseTemplates) {
  return loadTemplateStorage(templates).state
}

function start(scheme: 'light' | 'dark' = 'light', templates: readonly SystemTemplate[] = baseTemplates): void {
  resetStateForTesting(scheme, templates)
  setInitialScheme(scheme)
  beginDraft()
  rootWrites.length = 0
}

describe('模板驱动的配色状态', () => {
  beforeEach(() => {
    localStorage.clear()
    rootWrites.length = 0
    pendingFrame = null
    vi.spyOn(document.documentElement.style, 'setProperty').mockImplementation((name, value) => {
      rootWrites.push({ name, value: value ?? null })
    })
    vi.spyOn(document.documentElement.style, 'removeProperty').mockImplementation((name) => {
      rootWrites.push({ name, value: null })
      return ''
    })
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: (callback: FrameRequestCallback): number => {
        pendingFrame = callback
        return 1
      },
    })
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      writable: true,
      value: (): void => {
        pendingFrame = null
      },
    })
  })

  it('浅色与深色位置独立记忆模板，通用模板占两位，默认只改当前位', () => {
    start('light')
    const universal = createTemplate({ name: '通用方案', theme: 'any' }, 'zh')
    expect(universal.ok).toBe(true)
    if (!universal.ok) {
      throw new Error('通用模板应创建成功')
    }
    let snapshot = getStateSnapshot()
    expect(snapshot.selection).toEqual({ light: universal.id, dark: universal.id })
    expect(snapshot.currentTemplateId).toBe(universal.id)
    expect(snapshot.dirty).toBe(false)

    syncResolvedScheme('dark')
    expect(getStateSnapshot().currentTemplateId).toBe(universal.id)
    expect(selectTemplate(DEFAULT_TEMPLATE_ID)).toBe('applied')
    snapshot = getStateSnapshot()
    expect(snapshot.selection).toEqual({ light: universal.id, dark: DEFAULT_TEMPLATE_ID })
    expect(snapshot.currentTemplateId).toBe(DEFAULT_TEMPLATE_ID)
    expect(readState().selection).toEqual({ light: universal.id, dark: DEFAULT_TEMPLATE_ID })

    syncResolvedScheme('light')
    expect(getStateSnapshot().currentTemplateId).toBe(universal.id)
  })

  it('不存在的或当前主题不适用的模板不可选', () => {
    start('light')
    expect(selectTemplate('custom.missing')).toBe('unavailable')
    const dark = createTemplate({ name: '仅深色', theme: 'dark' }, 'zh')
    expect(dark.ok).toBe(true)
    if (!dark.ok) {
      throw new Error('仅深色模板应创建成功')
    }
    expect(selectTemplate(dark.id)).toBe('unavailable')
    const snapshot = getStateSnapshot()
    expect(snapshot.currentTemplateId).toBe(DEFAULT_TEMPLATE_ID)
    expect(snapshot.selection.dark).toBe(DEFAULT_TEMPLATE_ID)
  })

  it('选中即应用，有未应用修改时返回确认并支持丢弃切换', () => {
    start('light')
    const first = createTemplate({ name: '模板甲', theme: 'light' }, 'zh')
    if (!first.ok) {
      throw new Error('模板甲应创建成功')
    }
    const second = createTemplate({ name: '模板乙', theme: 'light' }, 'zh')
    if (!second.ok) {
      throw new Error('模板乙应创建成功')
    }
    // 新建后当前是乙；先选中甲，再修改并尝试切回乙。
    expect(selectTemplate(first.id)).toBe('applied')
    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    expect(selectTemplate(second.id)).toBe('confirm-required')
    const before = getStateSnapshot()
    expect(before.currentTemplateId).toBe(first.id)
    expect(before.colors.heading).toBe('#123456')
    expect(readState().selection.light).toBe(first.id)
    expect(resolveTemplateSwitch(second.id, 'discard')).toBe(true)
    const after = getStateSnapshot()
    expect(after.currentTemplateId).toBe(second.id)
    expect(after.dirty).toBe(false)
    expect(after.draftOrigin.templateId).toBe(second.id)
    expect(readState().customTemplates.find(template => template.id === first.id)?.colors.heading)
      .toBe(defaultTemplateColors().light.heading)
  })

  it('应用当前修改并切换时写回旧自定义模板而不是新模板', () => {
    start('light')
    const first = createTemplate({ name: '模板甲', theme: 'light' }, 'zh')
    if (!first.ok) {
      throw new Error('模板甲应创建成功')
    }
    const second = createTemplate({ name: '模板乙', theme: 'light' }, 'zh')
    if (!second.ok) {
      throw new Error('模板乙应创建成功')
    }
    expect(selectTemplate(first.id)).toBe('applied')
    setColor('heading', '#654321')
    expect(resolveTemplateSwitch(second.id, 'apply')).toBe(true)
    const state = readState()
    expect(state.selection.light).toBe(second.id)
    expect(state.customTemplates.find(template => template.id === first.id)?.colors.heading).toBe('#654321')
    expect(state.customTemplates.find(template => template.id === second.id)?.colors.heading)
      .toBe(defaultTemplateColors().light.heading)
    expect(getStateSnapshot().dirty).toBe(false)
  })

  it('拖动只写面板作用域，应用一次写差异键并保存到当前系统模板', () => {
    start('light')
    setColor('bash', '#111111')
    setColor('bash', '#222222')
    setColor('bash', '#333333')
    expect(rootWrites).toHaveLength(0)
    expect(pendingFrame).not.toBeNull()
    if (pendingFrame !== null) {
      pendingFrame(16)
    }
    expect(rootWrites).toHaveLength(0)
    expect(applyDraft()).toEqual(['bash'])
    expect(rootWrites.filter(write => write.name === '--dsh-accent-bash')).toEqual([
      { name: '--dsh-accent-bash', value: '#333333' },
    ])
    const state = readState()
    expect(state.customTemplates).toEqual([])
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light?.bash).toBe('#333333')
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark?.bash).toBeUndefined()
    expect(dirtyKeys()).toEqual([])
    expect(getAppliedColors().bash).toBe('#333333')
  })

  it('修改默认模板浅色与深色分别保存差异，未覆盖项继续取配置', () => {
    start('light')
    setColor('heading', '#123456')
    applyDraft()
    let state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toBeUndefined()
    expect(state.customTemplates).toEqual([])

    syncResolvedScheme('dark')
    setColor('think', '#abcdef')
    applyDraft()
    state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toEqual({ think: '#abcdef' })
    expect(state.customTemplates).toEqual([])
  })

  it('只重置当前最终主题对应的系统色板，保留另一主题与模板别名', () => {
    start('light')
    setColor('heading', '#123456')
    applyDraft()
    syncResolvedScheme('dark')
    setColor('heading', '#654321')
    applyDraft()
    syncResolvedScheme('light')
    expect(renameTemplate(DEFAULT_TEMPLATE_ID, '我的默认', 'zh')).toEqual({ ok: true, id: DEFAULT_TEMPLATE_ID })
    rootWrites.length = 0

    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_ID })
    const state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toBeUndefined()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toEqual({ heading: '#654321' })
    expect(getStateSnapshot().colors.heading).toBe(defaultTemplateColors().light.heading)
    expect(state.aliases[DEFAULT_TEMPLATE_ID]).toBe('我的默认')
    const snapshot = getStateSnapshot()
    const view = snapshot.templates.find(template => template.id === DEFAULT_TEMPLATE_ID)
    expect(view === undefined ? '' : templateDisplayName(view, 'zh')).toBe('我的默认')

    syncResolvedScheme('dark')
    expect(getStateSnapshot().colors.heading).toBe('#654321')
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_ID })
    expect(readState().systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toBeUndefined()
    expect(getStateSnapshot().colors.heading).toBe(defaultTemplateColors().dark.heading)
  })

  it('只有一份色板的通用系统模板重置其唯一色板', () => {
    const base = baseTemplates[0]
    if (base === undefined || base.body.theme !== 'follow') {
      throw new Error('缺少默认模板')
    }
    const fixture: SystemTemplate = {
      id: 'system.any-fixture',
      names: { zh: '通用系统', en: 'Universal system' },
      body: { theme: 'any', colors: { ...base.body.palettes.light } },
    }
    const catalog = [...baseTemplates, fixture]
    start('light', catalog)
    expect(selectTemplate(fixture.id)).toBe('applied')
    const snapshot = getStateSnapshot()
    expect(snapshot.selection).toEqual({ light: fixture.id, dark: fixture.id })
    setColor('heading', '#123456')
    applyDraft()
    expect(readState(catalog).systemOverrides[fixture.id]?.single?.heading).toBe('#123456')
    syncResolvedScheme('dark')
    expect(getStateSnapshot().colors.heading).toBe('#123456')
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: fixture.id })
    expect(readState(catalog).systemOverrides[fixture.id]).toBeUndefined()
    expect(getStateSnapshot().colors.heading).toBe(base.body.palettes.light.heading)
    syncResolvedScheme('light')
    expect(getStateSnapshot().colors.heading).toBe(base.body.palettes.light.heading)
  })

  it('自定义模板只能由显式新建产生，复制草稿配色且原模板不变', () => {
    start('light')
    setColor('heading', '#123456')
    const created = createTemplate({ name: '晨雾', theme: 'light' }, 'zh')
    expect(created.ok).toBe(true)
    if (!created.ok) {
      throw new Error('模板应创建成功')
    }
    const snapshot = getStateSnapshot()
    expect(snapshot.currentTemplateId).toBe(created.id)
    expect(snapshot.selection.light).toBe(created.id)
    expect(snapshot.dirty).toBe(false)
    const state = readState()
    expect(state.customTemplates.find(template => template.id === created.id)?.colors.heading).toBe('#123456')
    expect(state.systemOverrides).toEqual({})
    expect(resetCurrentSystemTemplate()).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('应用自定义模板覆盖其完整色板，通用模板更新后两主题共用', () => {
    start('light')
    const created = createTemplate({ name: '通用', theme: 'any' }, 'zh')
    if (!created.ok) {
      throw new Error('模板应创建成功')
    }
    setColor('heading', '#112233')
    applyDraft()
    expect(readState().customTemplates.find(template => template.id === created.id)?.colors.heading).toBe('#112233')
    expect(readState().customTemplates).toHaveLength(1)
    syncResolvedScheme('dark')
    expect(getStateSnapshot().colors.heading).toBe('#112233')
  })

  it('缺少名称、重名与仅另一主题的新建被正确校验', () => {
    start('light')
    expect(createTemplate({ name: '   ', theme: 'light' }, 'zh')).toEqual({ ok: false, reason: 'invalid-name' })
    expect(createTemplate({ name: 'x'.repeat(33), theme: 'light' }, 'zh'))
      .toEqual({ ok: false, reason: 'invalid-name' })
    expect(createTemplate({ name: '默认模板', theme: 'light' }, 'zh'))
      .toEqual({ ok: false, reason: 'duplicate-name' })
    const before = getStateSnapshot()
    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    expect(dark.ok).toBe(true)
    if (!dark.ok) {
      throw new Error('应保存仅深色模板')
    }
    const after = getStateSnapshot()
    expect(after.currentTemplateId).toBe(before.currentTemplateId)
    expect(after.selection).toEqual(before.selection)
    expect(after.colors).toEqual(before.colors)
    expect(after.templates.some(template => template.id === dark.id)).toBe(true)
  })

  it('改名立即保存且不改变草稿、选择、颜色或主题范围', () => {
    start('light')
    const created = createTemplate({ name: '旧名', theme: 'light' }, 'zh')
    if (!created.ok) {
      throw new Error('模板应创建成功')
    }
    setColor('heading', '#445566')
    expect(renameTemplate(created.id, '新名', 'zh')).toEqual({ ok: true, id: created.id })
    const snapshot = getStateSnapshot()
    expect(snapshot.colors.heading).toBe('#445566')
    expect(snapshot.currentTemplateId).toBe(created.id)
    expect(snapshot.selection.light).toBe(created.id)
    expect(snapshot.dirty).toBe(true)
    expect(snapshot.currentTemplate.source === 'custom' ? snapshot.currentTemplate.name : '').toBe('新名')
    expect(readState().customTemplates[0]?.name).toBe('新名')
    expect(renameTemplate(created.id, '   ', 'zh')).toEqual({ ok: false, reason: 'invalid-name' })
  })

  it('系统模板别名改名后重置配色仍保留名称，系统模板不可删除', () => {
    start('light')
    expect(renameTemplate(DEFAULT_TEMPLATE_ID, '改名', 'zh')).toEqual({ ok: true, id: DEFAULT_TEMPLATE_ID })
    expect(readState().aliases[DEFAULT_TEMPLATE_ID]).toBe('改名')
    expect(deleteTemplate(DEFAULT_TEMPLATE_ID)).toEqual({ ok: false, reason: 'system-template' })
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_ID })
    expect(readState().aliases[DEFAULT_TEMPLATE_ID]).toBe('改名')
  })

  it('删除当前启用的自定义模板会回退默认并更新页面，删除另一主题引用只替换该位置', () => {
    start('light')
    const current = createTemplate({ name: '当前模板', theme: 'light' }, 'zh')
    if (!current.ok) {
      throw new Error('模板应创建成功')
    }
    setColor('heading', '#123456')
    applyDraft()
    rootWrites.length = 0
    expect(deleteTemplate(current.id)).toEqual({ ok: true, id: current.id })
    expect(getStateSnapshot().selection.light).toBe(DEFAULT_TEMPLATE_ID)
    expect(getStateSnapshot().colors.heading).toBe(defaultTemplateColors().light.heading)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
    expect(readState().customTemplates).toEqual([])

    const dark = createTemplate({ name: '深色模板', theme: 'dark' }, 'zh')
    if (!dark.ok) {
      throw new Error('模板应创建成功')
    }
    syncResolvedScheme('dark')
    expect(selectTemplate(dark.id)).toBe('applied')
    syncResolvedScheme('light')
    const lightBefore = getStateSnapshot().selection.light
    rootWrites.length = 0
    expect(deleteTemplate(dark.id)).toEqual({ ok: true, id: dark.id })
    const after = getStateSnapshot()
    expect(after.selection).toEqual({ light: lightBefore, dark: DEFAULT_TEMPLATE_ID })
    expect(rootWrites).toHaveLength(0)
  })

  it('还原与使用原色只改草稿，不写存储与根元素；应用后才能清除原色覆盖', () => {
    start('light')
    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    useNativeColor('heading')
    expect(getStateSnapshot().colors.heading).toBeNull()
    expect(rootWrites).toHaveLength(0)
    expect(readState().systemOverrides).toEqual({})
    revertColor('heading')
    expect(getStateSnapshot().colors.heading).toBe(defaultTemplateColors().light.heading)
    expect(getStateSnapshot().dirty).toBe(false)

    setColor('heading', '#654321')
    setColor('edit', '#abcdef')
    revertAllDraft()
    expect(getColors()).toEqual(getStateSnapshot().appliedColors)
    expect(getStateSnapshot().dirty).toBe(false)
    expect(rootWrites).toHaveLength(0)
    expect(readState().systemOverrides).toEqual({})

    setColor('heading', '#222222')
    applyDraft()
    rootWrites.length = 0
    useNativeColor('heading')
    expect(getStateSnapshot().dirty).toBe(true)
    applyDraft()
    expect(readState().systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toEqual({ heading: null })
    expect(getStateSnapshot().appliedColors.heading).toBeNull()
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
  })

  it('预览底色切换不改变 DSH 主题、根元素、选择或存储', () => {
    start('light')
    rootWrites.length = 0
    const before = getStateSnapshot()
    setPreviewScheme('dark')
    const after = getStateSnapshot()
    expect(after.previewScheme).toBe('dark')
    expect(after.activeScheme).toBe('light')
    expect(after.selection).toEqual(before.selection)
    expect(after.colors).toEqual(before.colors)
    expect(rootWrites).toHaveLength(0)
    expect(readState().selection).toEqual(before.selection)
  })

  it('最终主题切换批量写差异键，不影响草稿干净时的当前模板；来源标记变化不写根元素', () => {
    start('light')
    setColor('heading', '#123456')
    applyDraft()
    rootWrites.length = 0
    syncResolvedScheme('dark')
    const writesByKey = new Map<string, number>()
    for (const write of rootWrites) {
      writesByKey.set(write.name, (writesByKey.get(write.name) ?? 0) + 1)
    }
    expect([...writesByKey.values()].every(count => count === 1)).toBe(true)
    expect(writesByKey.get('--dsh-accent-heading')).toBe(1)
    expect(getStateSnapshot().activeScheme).toBe('dark')
    expect(getStateSnapshot().colors.heading).toBe(defaultTemplateColors().dark.heading)
    expect(getStateSnapshot().selection.light).toBe(DEFAULT_TEMPLATE_ID)

    rootWrites.length = 0
    syncResolvedScheme('dark', true)
    expect(rootWrites).toHaveLength(0)
    expect(getStateSnapshot().themeFollowsSystem).toBe(true)
    syncResolvedScheme('dark', false)
    expect(getStateSnapshot().themeFollowsSystem).toBe(false)
  })

  it('绘制主题变化时有未应用草稿则保留来源，之后应用只写回原模板色板', () => {
    start('light')
    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    syncResolvedScheme('dark')
    let snapshot = getStateSnapshot()
    expect(snapshot.draftOrigin.scheme).toBe('light')
    expect(snapshot.colors.heading).toBe('#123456')
    expect(snapshot.editingOtherTarget).toBe(true)
    expect(snapshot.currentTemplateId).toBe(DEFAULT_TEMPLATE_ID)
    expect(readState().systemOverrides).toEqual({})
    expect(getStateSnapshot().appliedColors.heading).toBe(defaultTemplateColors().light.heading)

    rootWrites.length = 0
    expect(applyDraft()).toEqual(['heading'])
    const state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toBeUndefined()
    snapshot = getStateSnapshot()
    expect(snapshot.editingOtherTarget).toBe(false)
    expect(snapshot.draftOrigin.scheme).toBe('dark')
    expect(snapshot.colors.heading).toBe(defaultTemplateColors().dark.heading)
    expect(rootWrites).toHaveLength(0)
  })
})
