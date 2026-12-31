// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import {
  DEFAULT_TEMPLATE_IDS,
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
  setThemeSwitcher,
  syncResolvedScheme,
} from './helpers/state-test-store.ts'
import type { ColorMap, ResolvedScheme, SystemTemplate } from '../src/client/types.ts'

const baseTemplates: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)

interface StyleWrite {
  readonly name: string
  readonly value: string | null
}

const rootWrites: StyleWrite[] = []
let pendingFrame: FrameRequestCallback | null = null

function defaultPalette(scheme: ResolvedScheme): ColorMap {
  const template = baseTemplates.find(item => item.id === DEFAULT_TEMPLATE_IDS[scheme])
  if (template === undefined) {
    throw new Error(`缺少默认${scheme}模板`)
  }
  return template.colors
}

function readState(templates: readonly SystemTemplate[] = baseTemplates) {
  return loadTemplateStorage(templates).state
}

function start(scheme: ResolvedScheme = 'light', templates: readonly SystemTemplate[] = baseTemplates): void {
  resetStateForTesting(scheme, templates)
  setInitialScheme(scheme)
  beginDraft()
  rootWrites.length = 0
}

function installSyncSwitcher(): ResolvedScheme[] {
  const requests: ResolvedScheme[] = []
  setThemeSwitcher((scheme) => {
    requests.push(scheme)
    syncResolvedScheme(scheme)
  })
  return requests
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

  it('模板按主题位置保存；选择同主题模板不切换 DSH，选择另一主题模板会请求切换', () => {
    start('light')
    const requests = installSyncSwitcher()
    const light = createTemplate({ name: '晨雾', theme: 'light' }, 'zh')
    expect(light.ok).toBe(true)
    if (!light.ok) throw new Error('浅色模板应创建成功')
    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    expect(dark.ok).toBe(true)
    if (!dark.ok) throw new Error('深色模板应创建成功')
    let snapshot = getStateSnapshot()
    expect(snapshot.selection).toEqual({
      light: light.id,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })
    expect(snapshot.currentTemplateId).toBe(light.id)
    expect(requests).toEqual([])

    expect(selectTemplate(dark.id)).toBe('applied')
    expect(requests).toEqual(['dark'])
    snapshot = getStateSnapshot()
    expect(snapshot.activeScheme).toBe('dark')
    expect(snapshot.currentTemplateId).toBe(dark.id)
    expect(snapshot.selection).toEqual({ light: light.id, dark: dark.id })
    expect(readState().selection).toEqual({ light: light.id, dark: dark.id })

    expect(selectTemplate(DEFAULT_TEMPLATE_IDS.dark)).toBe('applied')
    expect(requests).toEqual(['dark'])
    expect(getStateSnapshot().currentTemplateId).toBe(DEFAULT_TEMPLATE_IDS.dark)
    expect(getStateSnapshot().selection.light).toBe(light.id)

    expect(selectTemplate(light.id)).toBe('applied')
    expect(requests).toEqual(['dark', 'light'])
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().currentTemplateId).toBe(light.id)
  })

  it('跨主题切换请求失败时恢复选择、主题与存储', () => {
    start('light')
    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    if (!dark.ok) throw new Error('深色模板应创建成功')
    const before = readState()
    setThemeSwitcher(() => {
      throw new Error('dsh theme service failed')
    })
    expect(selectTemplate(dark.id)).toBe('unavailable')
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().selection).toEqual(before.selection)
    expect(readState().selection).toEqual(before.selection)
  })

  it('不存在的模板不可选，主题不匹配的位置由迁移/解析回退默认', () => {
    start('light')
    expect(selectTemplate('custom.missing')).toBe('unavailable')
    expect(getStateSnapshot().currentTemplateId).toBe(DEFAULT_TEMPLATE_IDS.light)
  })

  it('选中即应用，有未应用修改时返回确认并支持取消、丢弃与先应用再切换', () => {
    start('light')
    const first = createTemplate({ name: '模板甲', theme: 'light' }, 'zh')
    if (!first.ok) throw new Error('模板甲应创建成功')
    const second = createTemplate({ name: '模板乙', theme: 'light' }, 'zh')
    if (!second.ok) throw new Error('模板乙应创建成功')
    expect(selectTemplate(first.id)).toBe('applied')
    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    expect(selectTemplate(second.id)).toBe('confirm-required')
    const before = getStateSnapshot()
    expect(before.currentTemplateId).toBe(first.id)
    expect(before.colors.heading).toBe('#123456')
    expect(readState().selection.light).toBe(first.id)
    expect(resolveTemplateSwitch(second.id, 'discard')).toBe(true)
    let after = getStateSnapshot()
    expect(after.currentTemplateId).toBe(second.id)
    expect(after.dirty).toBe(false)
    expect(after.draftOrigin.templateId).toBe(second.id)
    expect(readState().customTemplates.find(template => template.id === first.id)?.colors.heading)
      .toBe(defaultPalette('light').heading)

    expect(selectTemplate(first.id)).toBe('applied')
    setColor('heading', '#654321')
    expect(resolveTemplateSwitch(second.id, 'apply')).toBe(true)
    after = getStateSnapshot()
    expect(after.currentTemplateId).toBe(second.id)
    expect(after.dirty).toBe(false)
    const state = readState()
    expect(state.customTemplates.find(template => template.id === first.id)?.colors.heading).toBe('#654321')
    expect(state.customTemplates.find(template => template.id === second.id)?.colors.heading)
      .toBe(defaultPalette('light').heading)
  })

  it('跨主题主动切换会先按确认处理草稿，再请求 DSH 切换主题', () => {
    start('light')
    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    if (!dark.ok) throw new Error('深色模板应创建成功')
    const requests = installSyncSwitcher()
    setColor('heading', '#123456')
    expect(selectTemplate(dark.id)).toBe('confirm-required')
    expect(requests).toEqual([])
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(resolveTemplateSwitch(dark.id, 'apply')).toBe(true)
    expect(requests).toEqual(['dark'])
    const snapshot = getStateSnapshot()
    expect(snapshot.activeScheme).toBe('dark')
    expect(snapshot.currentTemplateId).toBe(dark.id)
    expect(snapshot.dirty).toBe(false)
    expect(readState().systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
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
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ bash: '#333333' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toBeUndefined()
    expect(dirtyKeys()).toEqual([])
    expect(getAppliedColors().bash).toBe('#333333')
  })

  it('修改默认浅色与深色模板分别保存差异，未覆盖项继续取配置', () => {
    start('light')
    setColor('heading', '#123456')
    applyDraft()
    let state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toBeUndefined()
    expect(state.customTemplates).toEqual([])

    syncResolvedScheme('dark')
    expect(getStateSnapshot().activeScheme).toBe('dark')
    setColor('think', '#abcdef')
    applyDraft()
    state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ think: '#abcdef' })
    expect(state.customTemplates).toEqual([])
  })

  it('只重置当前系统模板，保留另一主题模板，默认模板始终显示默认名称', () => {
    start('light')
    setColor('heading', '#123456')
    applyDraft()
    syncResolvedScheme('dark')
    setColor('heading', '#654321')
    applyDraft()
    syncResolvedScheme('light')
    rootWrites.length = 0

    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_IDS.light })
    let state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toBeUndefined()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ heading: '#654321' })
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('light').heading)
    expect(state.aliases).toEqual({})
    const view = getStateSnapshot().templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.light)
    expect(view === undefined ? '' : templateDisplayName(view, 'zh')).toBe('默认')

    syncResolvedScheme('dark')
    expect(getStateSnapshot().colors.heading).toBe('#654321')
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_IDS.dark })
    state = readState()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toBeUndefined()
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toBeUndefined()
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('dark').heading)
  })

  it('任意单主题系统模板只重置自己的一份色板', () => {
    const extra: SystemTemplate = {
      id: 'system.extra-light',
      names: { zh: '额外浅色', en: 'Extra light' },
      theme: 'light',
      colors: { ...defaultPalette('light') },
    }
    const catalog = [...baseTemplates, extra]
    start('light', catalog)
    expect(selectTemplate(extra.id)).toBe('applied')
    expect(renameTemplate(extra.id, '额外改名', 'zh')).toEqual({ ok: true, id: extra.id })
    const view = getStateSnapshot().templates.find(template => template.id === extra.id)
    expect(view === undefined ? '' : templateDisplayName(view, 'zh')).toBe('额外改名')
    setColor('heading', '#123456')
    applyDraft()
    expect(readState(catalog).systemOverrides[extra.id]).toEqual({ heading: '#123456' })
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: extra.id })
    expect(readState(catalog).systemOverrides[extra.id]).toBeUndefined()
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('light').heading)
  })

  it('自定义模板只能由显式新建产生，复制草稿配色且原模板不变', () => {
    start('light')
    setColor('heading', '#123456')
    const created = createTemplate({ name: '晨雾', theme: 'light' }, 'zh')
    expect(created.ok).toBe(true)
    if (!created.ok) throw new Error('模板应创建成功')
    const snapshot = getStateSnapshot()
    expect(snapshot.currentTemplateId).toBe(created.id)
    expect(snapshot.selection.light).toBe(created.id)
    expect(snapshot.dirty).toBe(false)
    const state = readState()
    expect(state.customTemplates.find(template => template.id === created.id)?.colors.heading).toBe('#123456')
    expect(state.systemOverrides).toEqual({})
    expect(resetCurrentSystemTemplate()).toEqual({ ok: false, reason: 'unavailable' })
  })

  it('应用自定义模板覆盖其完整色板，另一主题模板不受影响', () => {
    start('light')
    const created = createTemplate({ name: '晨雾', theme: 'light' }, 'zh')
    if (!created.ok) throw new Error('模板应创建成功')
    setColor('heading', '#112233')
    applyDraft()
    expect(readState().customTemplates.find(template => template.id === created.id)?.colors.heading).toBe('#112233')
    expect(readState().customTemplates).toHaveLength(1)
    syncResolvedScheme('dark')
    expect(getStateSnapshot().currentTemplateId).toBe(DEFAULT_TEMPLATE_IDS.dark)
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('dark').heading)
  })

  it('新建校验按同一主题查重，另一主题允许同名；归属另一主题只保存', () => {
    start('light')
    expect(createTemplate({ name: '   ', theme: 'light' }, 'zh')).toEqual({ ok: false, reason: 'invalid-name' })
    expect(createTemplate({ name: 'x'.repeat(33), theme: 'light' }, 'zh'))
      .toEqual({ ok: false, reason: 'invalid-name' })
    expect(createTemplate({ name: '默认', theme: 'light' }, 'zh'))
      .toEqual({ ok: false, reason: 'duplicate-name' })
    expect(createTemplate({ name: '晨雾', theme: 'light' }, 'zh').ok).toBe(true)
    expect(createTemplate({ name: '晨雾', theme: 'light' }, 'zh'))
      .toEqual({ ok: false, reason: 'duplicate-name' })
    const before = getStateSnapshot()
    const dark = createTemplate({ name: '晨雾', theme: 'dark' }, 'zh')
    expect(dark.ok).toBe(true)
    if (!dark.ok) throw new Error('应保存另一主题的同名模板')
    const after = getStateSnapshot()
    expect(after.currentTemplateId).toBe(before.currentTemplateId)
    expect(after.selection).toEqual(before.selection)
    expect(after.colors).toEqual(before.colors)
    expect(after.templates.some(template => template.id === dark.id && template.theme === 'dark')).toBe(true)
  })

  it('改名立即保存且不改变草稿、选择或颜色；跨主题同名允许、同主题重名拒绝', () => {
    start('light')
    const created = createTemplate({ name: '旧名', theme: 'light' }, 'zh')
    if (!created.ok) throw new Error('模板应创建成功')
    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    if (!dark.ok) throw new Error('深色模板应创建成功')
    setColor('heading', '#445566')
    expect(renameTemplate(created.id, '夜间', 'zh')).toEqual({ ok: true, id: created.id })
    let snapshot = getStateSnapshot()
    expect(snapshot.colors.heading).toBe('#445566')
    expect(snapshot.currentTemplateId).toBe(created.id)
    expect(snapshot.selection.light).toBe(created.id)
    expect(snapshot.dirty).toBe(true)
    expect(snapshot.currentTemplate.source === 'custom' ? snapshot.currentTemplate.name : '').toBe('夜间')
    expect(readState().customTemplates[0]?.name).toBe('夜间')
    expect(renameTemplate(created.id, '   ', 'zh')).toEqual({ ok: false, reason: 'invalid-name' })

    const lightOther = createTemplate({ name: '另一浅色', theme: 'light' }, 'zh')
    if (!lightOther.ok) throw new Error('模板应创建成功')
    expect(renameTemplate(lightOther.id, '夜间', 'zh')).toEqual({ ok: false, reason: 'duplicate-name' })
    expect(renameTemplate(dark.id, '夜间', 'zh')).toEqual({ ok: true, id: dark.id })
    snapshot = getStateSnapshot()
    expect(snapshot.templates.filter(template => template.source === 'custom').map(template => (
      template.source === 'custom' ? template.name : ''
    ))).toEqual(['夜间', '夜间', '另一浅色'])
  })

  it('默认模板不可改名与删除，重置配色后仍显示默认名称', () => {
    start('light')
    expect(renameTemplate(DEFAULT_TEMPLATE_IDS.light, '改名', 'zh'))
      .toEqual({ ok: false, reason: 'system-template' })
    expect(readState().aliases).toEqual({})
    expect(deleteTemplate(DEFAULT_TEMPLATE_IDS.light)).toEqual({ ok: false, reason: 'system-template' })
    expect(resetCurrentSystemTemplate()).toEqual({ ok: true, id: DEFAULT_TEMPLATE_IDS.light })
    const view = getStateSnapshot().templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.light)
    expect(view === undefined ? '' : templateDisplayName(view, 'zh')).toBe('默认')
  })

  it('删除当前启用的自定义模板回退默认，删除另一主题引用的模板只替换该位置', () => {
    start('light')
    const current = createTemplate({ name: '当前模板', theme: 'light' }, 'zh')
    if (!current.ok) throw new Error('模板应创建成功')
    setColor('heading', '#123456')
    applyDraft()
    rootWrites.length = 0
    expect(deleteTemplate(current.id)).toEqual({ ok: true, id: current.id })
    expect(getStateSnapshot().selection.light).toBe(DEFAULT_TEMPLATE_IDS.light)
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('light').heading)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
    expect(readState().customTemplates).toEqual([])

    const dark = createTemplate({ name: '深色模板', theme: 'dark' }, 'zh')
    if (!dark.ok) throw new Error('模板应创建成功')
    syncResolvedScheme('dark')
    expect(selectTemplate(dark.id)).toBe('applied')
    syncResolvedScheme('light')
    const lightBefore = getStateSnapshot().selection.light
    rootWrites.length = 0
    expect(deleteTemplate(dark.id)).toEqual({ ok: true, id: dark.id })
    const after = getStateSnapshot()
    expect(after.selection).toEqual({ light: lightBefore, dark: DEFAULT_TEMPLATE_IDS.dark })
    expect(rootWrites).toHaveLength(0)
  })

  it('还原与设置原色只改草稿，不写存储与根元素；应用后才能清除原色覆盖', () => {
    start('light')
    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    setColor('heading', null)
    expect(getStateSnapshot().colors.heading).toBeNull()
    expect(rootWrites).toHaveLength(0)
    expect(readState().systemOverrides).toEqual({})
    revertColor('heading')
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('light').heading)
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
    setColor('heading', null)
    expect(getStateSnapshot().dirty).toBe(true)
    applyDraft()
    expect(readState().systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: null })
    expect(getStateSnapshot().appliedColors.heading).toBeNull()
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
  })

  it('最终主题切换批量写差异键，且无条件丢弃未应用草稿、不写回原模板', () => {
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
    expect(getStateSnapshot().colors.heading).toBe(defaultPalette('dark').heading)
    expect(getStateSnapshot().selection.light).toBe(DEFAULT_TEMPLATE_IDS.light)

    rootWrites.length = 0
    syncResolvedScheme('dark')
    expect(rootWrites).toHaveLength(0)

    syncResolvedScheme('light')
    setColor('heading', '#abcdef')
    expect(getStateSnapshot().dirty).toBe(true)
    syncResolvedScheme('dark')
    const snapshot = getStateSnapshot()
    expect(snapshot.activeScheme).toBe('dark')
    expect(snapshot.currentTemplateId).toBe(DEFAULT_TEMPLATE_IDS.dark)
    expect(snapshot.draftOrigin.templateId).toBe(DEFAULT_TEMPLATE_IDS.dark)
    expect(snapshot.colors.heading).toBe(defaultPalette('dark').heading)
    expect(snapshot.dirty).toBe(false)
    expect(readState().systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
    expect(applyDraft()).toEqual([])
    expect(getAppliedColors().heading).toBe(defaultPalette('dark').heading)
  })
})
