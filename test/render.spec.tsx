// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { GROUPS } from '../src/client/catalog.ts'
import { ACCENT_KEYS, cssVarName } from '../src/client/colors.ts'
import { AccentSection } from '../src/client/components/AccentSection.tsx'
import { PREVIEW_SCROLL_MARGIN_PX, REVEAL_DELAY_MS, STORAGE_KEY } from '../src/client/constants.ts'
import { DICTS, dictionaryTranslate } from '../src/client/i18n/index.ts'
import type { SupportedLocale } from '../src/client/i18n/index.ts'
import * as client from '../src/client/index.tsx'
import type { AccentClientContext } from '../src/client/index.tsx'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'
import {
  cancelPreviewReveal,
  dirtyKeys,
  getAppliedColors,
  getColors,
  getStateSnapshot,
  resetStateForTesting,
  setInitialScheme,
  setPreviewScope,
  setThemeSwitcher,
  syncResolvedScheme,
} from '../src/client/state.ts'

const templates = loadSystemCatalog(generatedCatalog)

const LOCALE_TITLES: ReadonlyArray<{ readonly locale: SupportedLocale; readonly title: string }> = [
  { locale: 'zh', title: '界面配色' },
  { locale: 'en', title: 'Accent colors' },
  { locale: 'ja', title: 'アクセントカラー' },
  { locale: 'es', title: 'Colores de acento' },
  { locale: 'fr', title: 'Couleurs d’accent' },
  { locale: 'de', title: 'Akzentfarben' },
  { locale: 'ru', title: 'Акцентные цвета' },
  { locale: 'pt', title: 'Cores de destaque' },
]

let frames: FrameRequestCallback[] = []

/** 安装可手动刷新的动画帧队列，测试拖动/输入时的调度。 */
function installFrameQueue(): void {
  frames = []
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    writable: true,
    value: (callback: FrameRequestCallback): number => {
      frames.push(callback)
      return frames.length
    },
  })
  Object.defineProperty(window, 'cancelAnimationFrame', {
    configurable: true,
    writable: true,
    value: (): void => {
      // 排队回调由下一次 flush 统一执行；取消后状态层不再依赖其副作用。
    },
  })
}

/** 刷新当前排队的全部动画帧。 */
function flushFrame(): void {
  const queued = frames
  frames = []
  for (const callback of queued) {
    callback(0)
  }
}

/** 重置模块级状态、根元素与本地存储，保证每个用例从浅色默认模板开始。 */
function resetClientState(): void {
  localStorage.clear()
  resetStateForTesting('light')
  cancelPreviewReveal()
  setPreviewScope(null)
  const root = document.documentElement
  for (const key of ACCENT_KEYS) {
    root.style.removeProperty(cssVarName(key))
  }
  root.removeAttribute('data-dsh-accent')
  root.removeAttribute('data-dsh-accent-think')
  setInitialScheme('light')
}

/** 修改单个颜色控件并刷新一帧，让受控组件显示最新草稿。 */
function changeColor(label: string, value: string): void {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
  act(() => {
    flushFrame()
  })
}

/** 打开新建模板对话框，填写名称并选择归属主题后提交。 */
function createTemplateViaUi(name: string, themeLabel: '浅色' | '深色' = '浅色'): void {
  fireEvent.click(screen.getByRole('button', { name: '新建模板' }))
  fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: name } })
  if (themeLabel === '深色') {
    fireEvent.click(screen.getByRole('radio', { name: '深色' }))
  }
  fireEvent.click(screen.getByRole('button', { name: '创建模板' }))
}

/** 从当前模板下拉框中取指定显示名称对应的选项值。 */
function optionValue(name: string): string {
  const select = screen.getByRole('combobox', { name: '主题模板' })
  const option = Array.from(select.querySelectorAll<HTMLOptionElement>('option'))
    .find(item => (item.textContent ?? '').startsWith(name))
  if (option === undefined) {
    throw new Error(`找不到模板选项 ${name}`)
  }
  return option.value
}

describe('界面配色设置面板', () => {
  beforeEach(() => {
    installFrameQueue()
    resetClientState()
  })

  it('渲染模板工具栏、完整分类与默认浅色模板', () => {
    const { container } = render(<AccentSection />)
    const t = dictionaryTranslate('zh')
    for (const label of [
      '界面配色',
      '主题模板',
      '结果与强调文字',
      '结果标题',
      '加粗文字',
      '行内代码',
      '思考',
      '提问',
      '上下文注入',
      '运行命令',
      '编辑',
      '写入',
      '读取',
      '搜索',
      '代码',
      '任务',
      '技能',
      '插件',
      '其他工具',
      '操作电脑（cua）',
      '应用',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getByRole('button', { name: '应用配色' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: '还原全部更改' })).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: '新建模板' })).toHaveProperty('title', '新建模板')
    expect(screen.queryByRole('button', { name: '重命名' })).toBeNull()
    expect(screen.getByRole('button', { name: '重置原始配色' })).toHaveProperty('title', '重置原始配色')
    expect(screen.queryByRole('button', { name: '删除' })).toBeNull()
    expect(screen.queryByRole('button', { name: '使用原色' })).toBeNull()
    expect(screen.queryByRole('button', { name: '浅色' })).toBeNull()
    expect(screen.queryByRole('button', { name: '深色' })).toBeNull()
    expect(container.querySelectorAll('.dsh-accent-row')).toHaveLength(20)
    expect(container.querySelectorAll('.dsh-accent-pv-row')).toHaveLength(17)
    for (const group of GROUPS) {
      expect(screen.getAllByText(t(group.titleKey)).length).toBeGreaterThan(0)
      for (const item of group.items) {
        expect(screen.getAllByText(t(item.labelKey)).length).toBeGreaterThan(0)
      }
    }

    const select = screen.getByRole('combobox', { name: '主题模板' }) as HTMLSelectElement
    expect(select.value).toBe(DEFAULT_TEMPLATE_IDS.light)
    const optionTexts = Array.from(select.options).map(option => option.textContent ?? '')
    expect(optionTexts).toHaveLength(2)
    expect(optionTexts.every(text => /^默认 · (浅色|深色)$/.test(text))).toBe(true)
    expect(optionTexts.join(' ')).not.toContain('系统')
    expect(optionTexts.join(' ')).not.toContain('跟随主题')
    const toolbar = container.querySelector('.dsh-accent-template-panel')
    expect(toolbar?.textContent).not.toContain('当前 DSH 最终主题')
    expect(toolbar?.textContent).not.toContain('跟随系统')
    expect(toolbar?.textContent).not.toContain('浅色使用：')
    expect(toolbar?.textContent).not.toContain('将保存到')
    expect(container.querySelector('.dsh-accent-scheme-toggle')).toBeNull()
    expect(container.querySelector('.dsh-accent-preview')?.getAttribute('data-preview-scheme')).toBe('light')
    expect(screen.getByText('Markdown 一至六级标题').getAttribute('title')).toBe('Markdown 一至六级标题')
    expect(screen.getByText(t('group.tools.desc')).getAttribute('title')).toBe(t('group.tools.desc'))

    expect(screen.getByLabelText('结果标题 颜色')).toHaveProperty('value', '#7c3aed')
    expect(screen.getByLabelText('上下文注入 颜色')).toHaveProperty('value', '#b83d0d')
    expect(screen.getByLabelText('思考 原色')).toHaveProperty('value', '#808080')
    expect(screen.getByLabelText('行内代码 原色')).toHaveProperty('value', '#808080')
    expect(getColors().heading).toBe('#7c3aed')
    expect(getColors().think).toBeNull()
    expect(getColors().cuaCapture).toBe('#9d174d')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('修改默认系统模板后应用只保存当前主题色板，不新建模板', () => {
    const { container } = render(<AccentSection />)
    const applyButton = screen.getByRole('button', { name: '应用配色' })
    const root = document.documentElement
    const section = container.querySelector<HTMLElement>('.dsh-accent-section')
    if (section === null) {
      throw new Error('缺少面板节点')
    }

    changeColor('结果标题 颜色', '#123456')
    expect(applyButton).toHaveProperty('disabled', false)
    expect(screen.getByText('有未应用的配色更改')).toBeTruthy()
    expect(getColors().heading).toBe('#123456')
    expect(getAppliedColors().heading).toBe('#7c3aed')
    expect(section.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    expect(root.style.getPropertyValue('--dsh-accent-heading')).toBe('#7c3aed')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    fireEvent.click(applyButton)
    expect(root.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    expect(applyButton).toHaveProperty('disabled', true)
    expect(screen.queryByText('有未应用的配色更改')).toBeNull()
    expect(dirtyKeys()).toHaveLength(0)
    const state = loadTemplateStorage(templates).state
    expect(state.customTemplates).toEqual([])
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toBeUndefined()
    expect(screen.getAllByRole('option')).toHaveLength(2)
    expect(container.querySelector('.dsh-accent-template-target')).toBeNull()
  })

  it('英文长描述保留完整 title 供悬停查看', () => {
    const t = dictionaryTranslate('en')
    render(<AccentSection t={t} locale="en" />)
    const hint = screen.getByText(t('item.cuaPointer.hint'))
    expect(hint.getAttribute('title')).toBe(t('item.cuaPointer.hint'))
    const groupDesc = screen.getByText(t('group.cua.desc'))
    expect(groupDesc.getAttribute('title')).toBe(t('group.cua.desc'))
    expect(screen.getByRole('heading', { name: t('template.title'), level: 3 })).toBeTruthy()
  })

  it('单项还原与清空十六进制输入设为原色只改草稿，应用后移除覆盖变量', () => {
    const { container } = render(<AccentSection />)
    const applyButton = screen.getByRole('button', { name: '应用配色' })
    changeColor('结果标题 颜色', '#123456')
    const input = screen.getByLabelText('结果标题 颜色')
    const row = input.closest<HTMLElement>('.dsh-accent-row')
    if (row === null) {
      throw new Error('缺少结果标题取色行')
    }
    fireEvent.click(within(row).getByRole('button', { name: '还原' }))
    expect(getColors().heading).toBe('#7c3aed')
    expect(applyButton).toHaveProperty('disabled', true)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#7c3aed')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    changeColor('结果标题 颜色', '#123456')
    expect(within(row).queryByRole('button', { name: '使用原色' })).toBeNull()
    const hex = within(row).getByLabelText('十六进制颜色')
    fireEvent.change(hex, { target: { value: '' } })
    fireEvent.blur(hex)
    act(() => {
      flushFrame()
    })
    expect(getColors().heading).toBeNull()
    expect(getColors().other).toBe('#5b5870')
    expect(applyButton).toHaveProperty('disabled', false)
    expect(screen.getByLabelText('结果标题 原色')).toHaveProperty('value', '#808080')
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#7c3aed')
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    fireEvent.click(applyButton)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('')
    expect(loadTemplateStorage(templates).state.systemOverrides[DEFAULT_TEMPLATE_IDS.light])
      .toEqual({ heading: null })
    expect(container.querySelector('.dsh-accent-preview')).not.toBeNull()
  })

  it('新建当前主题与另一主题模板，另一主题只保存并可稍后选择以切换 DSH 主题', () => {
    const requests: Array<'light' | 'dark'> = []
    setThemeSwitcher((scheme) => {
      requests.push(scheme)
      syncResolvedScheme(scheme)
    })
    const { container } = render(<AccentSection />)
    createTemplateViaUi('晨雾')
    const select = screen.getByRole('combobox', { name: '主题模板' }) as HTMLSelectElement
    expect(optionValue('晨雾')).toBe(select.value)
    const firstId = select.value

    fireEvent.click(screen.getByRole('button', { name: '新建模板' }))
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '夜深' } })
    fireEvent.click(screen.getByRole('radio', { name: '深色' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.querySelectorAll('.dsh-accent-preview-body')).toHaveLength(1)
    expect(dialog.querySelector('.dsh-accent-preview-body')?.getAttribute('data-preview-scheme')).toBe('dark')
    expect(dialog.textContent).toContain('所选主题不是当前主题')
    fireEvent.click(screen.getByRole('button', { name: '创建模板' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    const darkId = optionValue('夜深')
    expect(getStateSnapshot().selection).toEqual({
      light: firstId,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })
    const darkOption = Array.from(select.options).find(option => option.value === darkId)
    expect(darkOption?.disabled).toBe(false)

    fireEvent.change(select, { target: { value: darkId } })
    expect(requests).toEqual(['dark'])
    expect(getStateSnapshot().activeScheme).toBe('dark')
    expect(getStateSnapshot().currentTemplateId).toBe(darkId)
    expect(getStateSnapshot().selection).toEqual({ light: firstId, dark: darkId })
    expect(container.querySelector('.dsh-accent-preview')?.getAttribute('data-preview-scheme')).toBe('dark')

    fireEvent.change(select, { target: { value: firstId } })
    expect(requests).toEqual(['dark', 'light'])
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().currentTemplateId).toBe(firstId)
  })

  it('新建校验名称与归属主题，仅另一主题模板保存但不切当前', () => {
    const { container } = render(<AccentSection />)
    fireEvent.click(screen.getByRole('button', { name: '新建模板' }))
    fireEvent.click(screen.getByRole('button', { name: '创建模板' }))
    expect(screen.getByRole('alert').textContent).toContain('名称不能为空')
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '默认' } })
    fireEvent.click(screen.getByRole('button', { name: '创建模板' }))
    expect(screen.getByRole('alert').textContent).toContain('同一主题内已有同名模板')
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '夜间' } })
    fireEvent.click(screen.getByRole('radio', { name: '深色' }))
    expect(screen.getByRole('dialog').textContent).toContain('所选主题不是当前主题')
    fireEvent.click(screen.getByRole('button', { name: '创建模板' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('combobox', { name: '主题模板' })).toHaveProperty('value', DEFAULT_TEMPLATE_IDS.light)
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().selection).toEqual(DEFAULT_TEMPLATE_IDS)
    expect(loadTemplateStorage(templates).state.customTemplates[0]?.name).toBe('夜间')
    const select = screen.getByRole('combobox', { name: '主题模板' })
    const option = Array.from(select.querySelectorAll<HTMLOptionElement>('option'))
      .find(item => (item.textContent ?? '').startsWith('夜间'))
    expect(option?.disabled).toBe(false)
    expect(option?.textContent ?? '').toContain('深色')
    expect(container.querySelector('.dsh-accent-template-target')).toBeNull()
  })

  it('有未应用修改时切换模板必须经过三选一确认', () => {
    render(<AccentSection />)
    createTemplateViaUi('晨雾')
    const firstId = optionValue('晨雾')
    createTemplateViaUi('第二批')
    const secondId = optionValue('第二批')
    const select = screen.getByRole('combobox', { name: '主题模板' }) as HTMLSelectElement
    fireEvent.change(select, { target: { value: firstId } })
    expect(select.value).toBe(firstId)
    changeColor('结果标题 颜色', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)

    fireEvent.change(select, { target: { value: secondId } })
    expect(screen.getByRole('dialog').textContent).toContain('「第二批」还有未应用的颜色修改')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(getStateSnapshot().currentTemplateId).toBe(firstId)
    expect(getColors().heading).toBe('#123456')
    expect(loadTemplateStorage(templates).state.customTemplates
      .find(template => template.id === firstId)?.colors.heading).toBe('#7c3aed')

    fireEvent.change(select, { target: { value: secondId } })
    fireEvent.click(screen.getByRole('button', { name: '丢弃修改并切换' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(getStateSnapshot().currentTemplateId).toBe(secondId)
    expect(getStateSnapshot().dirty).toBe(false)
    expect(getColors().heading).toBe('#7c3aed')
    expect(loadTemplateStorage(templates).state.customTemplates
      .find(template => template.id === firstId)?.colors.heading).toBe('#7c3aed')
  })

  it('自定义模板可重命名，保存名称不改配色草稿与应用状态', () => {
    const { container } = render(<AccentSection />)
    createTemplateViaUi('晨雾')
    changeColor('结果标题 颜色', '#123456')
    fireEvent.click(screen.getByRole('button', { name: '重命名' }))
    expect(screen.getByRole('textbox', { name: '名称' })).toHaveProperty('value', '晨雾')
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '   ' } })
    fireEvent.click(screen.getByRole('button', { name: '保存名称' }))
    expect(screen.getByRole('alert').textContent).toContain('名称不能为空')
    fireEvent.change(screen.getByRole('textbox', { name: '名称' }), { target: { value: '我的模板' } })
    fireEvent.click(screen.getByRole('button', { name: '保存名称' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(container.querySelector('.dsh-accent-template-panel')?.textContent).toContain('我的模板')
    expect(screen.getByRole('button', { name: '应用配色' })).toHaveProperty('disabled', false)
    expect(getColors().heading).toBe('#123456')
    const state = loadTemplateStorage(templates).state
    expect(state.customTemplates[0]?.name).toBe('我的模板')
    expect(state.customTemplates[0]?.colors.heading).toBe('#7c3aed')
    expect(state.aliases).toEqual({})
  })

  it('默认模板不显示重命名，重置确认后只恢复当前配色且名称保留为默认', () => {
    const { container } = render(<AccentSection />)
    changeColor('结果标题 颜色', '#123456')
    expect(screen.queryByRole('button', { name: '重命名' })).toBeNull()
    expect(screen.getByRole('combobox', { name: '主题模板' })).toHaveProperty('value', DEFAULT_TEMPLATE_IDS.light)
    fireEvent.click(screen.getByRole('button', { name: '重置原始配色' }))
    const dialog = screen.getByRole('dialog')
    expect(dialog.textContent).toContain('将「默认」恢复为系统原始配色。其他模板不受影响。')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(getColors().heading).toBe('#123456')
    expect(screen.getByRole('button', { name: '应用配色' })).toHaveProperty('disabled', false)

    fireEvent.click(screen.getByRole('button', { name: '重置原始配色' }))
    fireEvent.click(screen.getByRole('button', { name: '重置配色' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(getColors().heading).toBe('#7c3aed')
    expect(screen.getByRole('button', { name: '应用配色' })).toHaveProperty('disabled', true)
    const panelText = container.querySelector('.dsh-accent-template-panel')?.textContent ?? ''
    expect(panelText).toContain('默认')
    expect(panelText).not.toContain('默认模板')
    expect(loadTemplateStorage(templates).state.aliases).toEqual({})
  })

  it('删除仅自定义模板，确认后当前模板回退默认，取消不改状态', () => {
    const { container } = render(<AccentSection />)
    createTemplateViaUi('临时')
    expect(screen.getByRole('button', { name: '删除' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    expect(screen.getByRole('dialog').textContent).toContain('「临时」')
    fireEvent.click(screen.getByRole('button', { name: '取消' }))
    expect(screen.getByRole('combobox', { name: '主题模板' })).toHaveProperty(
      'value',
      optionValue('临时'),
    )
    fireEvent.click(screen.getByRole('button', { name: '删除' }))
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: '删除' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(screen.getByRole('combobox', { name: '主题模板' })).toHaveProperty('value', DEFAULT_TEMPLATE_IDS.light)
    expect(loadTemplateStorage(templates).state.customTemplates).toEqual([])
    expect(screen.queryByRole('button', { name: '删除' })).toBeNull()
    expect(container.querySelectorAll('.dsh-accent-row')).toHaveLength(20)
  })

  it('主预览没有底色切换，DSH 主题变化时自动适配并丢弃草稿', () => {
    const { container } = render(<AccentSection />)
    const root = document.documentElement
    expect(container.querySelector('.dsh-accent-scheme-toggle')).toBeNull()
    expect(container.querySelector('.dsh-accent-scheme-button')).toBeNull()
    expect(screen.queryByRole('button', { name: '深色' })).toBeNull()
    expect(container.querySelector('.dsh-accent-preview')?.getAttribute('data-preview-scheme')).toBe('light')
    changeColor('结果标题 颜色', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    act(() => {
      syncResolvedScheme('dark')
    })
    expect(getStateSnapshot().activeScheme).toBe('dark')
    expect(getStateSnapshot().dirty).toBe(false)
    expect(getStateSnapshot().colors.heading).toBe('#c084fc')
    expect(container.querySelector('.dsh-accent-preview')?.getAttribute('data-preview-scheme')).toBe('dark')
    expect(container.querySelector('.dsh-accent-preview-body')?.getAttribute('data-preview-scheme')).toBe('dark')
    const thinkRow = container.querySelector<HTMLElement>('[data-accent-preview="think"]')
    expect(thinkRow?.getAttribute('style')).toContain('var(--dsh-accent-preview-think)')
    expect(root.style.getPropertyValue('--dsh-accent-heading')).toBe('#c084fc')
    expect(loadTemplateStorage(templates).state.systemOverrides).toEqual({})
  })

  it('关闭面板丢弃未应用暂存', () => {
    const { unmount } = render(<AccentSection />)
    changeColor('结果标题 颜色', '#123456')
    expect(getColors().heading).toBe('#123456')
    expect(dirtyKeys()).toHaveLength(1)
    unmount()
    expect(getColors().heading).toBe('#7c3aed')
    expect(dirtyKeys()).toHaveLength(0)
    expect(getAppliedColors().heading).toBe('#7c3aed')
  })

  it('修改分类后停顿会滚动预览到对应样例行', () => {
    vi.useFakeTimers()
    const { container } = render(<AccentSection />)
    const body = container.querySelector<HTMLDivElement>('.dsh-accent-preview-body')
    if (body === null) {
      throw new Error('未找到预览滚动区域')
    }
    const makeRect = (top: number, bottom: number): DOMRect => ({
      x: 0,
      y: top,
      width: 600,
      height: bottom - top,
      top,
      right: 600,
      bottom,
      left: 0,
      toJSON: () => ({ x: 0, y: top, width: 600, height: bottom - top, top, right: 600, bottom, left: 0 }),
    })
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(makeRect(0, 220))
    const targets = [
      { label: '上下文注入 颜色', id: 'contextInjection' },
      { label: '指针动作 颜色', id: 'cuaPointer' },
    ] as const
    for (const { label, id } of targets) {
      const row = container.querySelector<HTMLElement>(`[data-accent-preview="${id}"]`)
      if (row === null) {
        throw new Error(`未找到 ${label} 的预览行`)
      }
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(makeRect(300, 320))
      body.scrollTop = 0
      fireEvent.change(screen.getByLabelText(label), { target: { value: '#123456' } })
      act(() => {
        flushFrame()
        vi.advanceTimersByTime(REVEAL_DELAY_MS)
      })
      expect(body.scrollTop).toBe(300 - PREVIEW_SCROLL_MARGIN_PX)
    }
  })

  it.each(LOCALE_TITLES)('按 $locale 渲染本地化模板操作与按钮', ({ locale, title }) => {
    const t = dictionaryTranslate(locale)
    render(<AccentSection t={t} locale={locale} />)
    expect(screen.getByRole('heading', { name: title, level: 2 })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('apply.aria') })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('template.action.new') })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('template.action.reset') })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('button.revertAll') })).toBeTruthy()
    expect(Object.keys(DICTS[locale]).sort()).toEqual(Object.keys(DICTS.zh).sort())
  })

  it('样式表保留关键选择器、预览令牌并移除旧模板默认色回退', () => {
    const css = readFileSync(resolve('src/theme.css'), 'utf8')
    for (const selector of [
      "[class*='_markdown'] :is(h1",
      "[class*='_markdown'] :is(strong",
      "[class*='_markdown'] :not(pre) > code",
      "html[data-dsh-accent-think] [data-variant='think']",
      "[data-tool='ask_user_question']",
      "[data-tool='bash']",
      "[data-tool='edit']",
      "[data-tool='write']",
      "[data-tool='read']",
      "[data-tool='grep']",
      "[data-tool='run_code']",
      "[data-variant='code']",
      "[data-tool='todo_write']",
      "[data-tool='skill']",
      "[data-tool^='cordis_']",
      "[data-chat-flow-kind='context'] [data-disclosure-header]",
      "[data-tool]:where(:not([data-tool='cua']))",
      "[data-tool='cua']:has([data-icon^='dsw-icon-cursor-outline-'])",
      "[data-tool='cua']:has([data-icon^='dsw-icon-keyboard-outline-'])",
      "[data-tool='cua']:has([data-icon^='dsw-icon-screenshot-outline-'])",
      "[data-program-call='cua_run_code'] > div > [data-disclosure-header]",
      '.dsh-accent-template-panel',
      '.dsh-accent-template-toolbar',
      '.dsh-accent-icon-button',
      '.dsh-accent-modal-backdrop',
      ".dsh-accent-preview[data-preview-scheme='light']",
      ".dsh-accent-preview[data-preview-scheme='dark']",
      '--dsh-accent-preview-label',
      '--dsh-accent-preview-link',
      '--dsh-accent-preview-think',
      'max-height: 220px',
      'position: sticky',
      'text-overflow: ellipsis',
      'flex-wrap: nowrap',
    ]) {
      expect(css).toContain(selector)
    }
    expect(css).not.toContain('.dsh-accent-scheme-toggle')
    expect(css).not.toContain('.dsh-accent-scheme-button')
    expect(css).not.toContain('--dsh-accent-computer')
    expect(css).not.toContain('--dsh-accent-cua-source')
    expect(css).not.toContain('#a8c7fa')
    expect(css).not.toContain("[data-tool='cua_run_code']")
    expect(css).not.toMatch(/var\(--dsh-accent-[\w-]+,\s*#[0-9a-fA-F]{3,6}/)
    for (const oldDefault of [
      '#c084fc',
      '#f472b6',
      '#fdba74',
      '#ded7e5',
      '#ff9e80',
      '#ffd479',
      '#f59ad2',
      '#d6b3f2',
      '#b0cef2',
      '#fbbf24',
      '#34d399',
      '#a5b4fc',
      '#38bdf8',
      '#a3e635',
      '#e879f9',
      '#818cf8',
      '#f87171',
    ]) {
      expect(css).not.toContain(oldDefault)
    }
  })

  it('CUA 动作选择器匹配 DSH 真实图标值，观察与兜底行不命中', () => {
    type ActionKind = 'pointer' | 'keyboard' | 'capture'
    const selectors: ReadonlyArray<{ readonly kind: ActionKind; readonly selector: string }> = [
      {
        kind: 'pointer',
        selector: "[data-tool='cua']:has([data-icon^='dsw-icon-cursor-outline-']) :is([class*='_title'], [class*='_leading'])",
      },
      {
        kind: 'keyboard',
        selector: "[data-tool='cua']:has([data-icon^='dsw-icon-keyboard-outline-']) :is([class*='_title'], [class*='_leading'])",
      },
      {
        kind: 'capture',
        selector: "[data-tool='cua']:has([data-icon^='dsw-icon-screenshot-outline-']) :is([class*='_title'], [class*='_leading'])",
      },
    ]
    const fixtures: ReadonlyArray<{ readonly icon: string; readonly expected: ActionKind | null }> = [
      { icon: 'dsw-icon-cursor-outline-regular', expected: 'pointer' },
      { icon: 'dsw-icon-keyboard-outline-regular', expected: 'keyboard' },
      { icon: 'dsw-icon-screenshot-outline-regular', expected: 'capture' },
      { icon: 'dsw-icon-window-outline-regular', expected: null },
      { icon: 'dsw-icon-sparkle-regular', expected: null },
    ]
    for (const { icon, expected } of fixtures) {
      const root = document.createElement('div')
      root.setAttribute('data-tool', 'cua')
      root.innerHTML = [
        '<div class="WnIAvG_root">',
        '  <div class="WnIAvG_header" data-disclosure-header>',
        '    <div class="WnIAvG_row" data-disclosure-row>',
        `      <span class="WnIAvG_leading"><svg data-icon="${icon}"></svg></span>`,
        '      <span class="WnIAvG_title">动作</span>',
        '    </div>',
        '  </div>',
        '</div>',
      ].join('')
      const title = root.querySelector<HTMLElement>('[class*="_title"]')
      if (title === null) {
        throw new Error('夹具缺少标题节点')
      }
      document.body.append(root)
      for (const { kind, selector } of selectors) {
        expect(title.matches(selector), `${icon} 应${expected === kind ? '' : '不'}命中 ${kind}`)
          .toBe(expected === kind)
      }
      root.remove()
    }
  })

  it('注册样式、8 语言字典与设置页槽位，声明主题依赖并可清理', () => {
    for (const node of document.head.querySelectorAll('style[data-plugin]')) {
      node.remove()
    }
    interface SlotRegistration {
      readonly name: string
      readonly id: string
      readonly order: number
      readonly label: () => string
      readonly locale: string
      readonly component: unknown
    }
    interface LocaleRegistration {
      readonly namespace: string
      readonly dictionaries: typeof client.DICTS
    }
    const disposers: Array<() => void> = []
    const localeRegistrations: LocaleRegistration[] = []
    const slotRegistrations: SlotRegistration[] = []
    const fakeContext: AccentClientContext = {
      effect(execute, _label) {
        disposers.push(execute())
        return undefined
      },
      locale: {
        register(namespace, dictionaries) {
          localeRegistrations.push({ namespace, dictionaries })
          return () => {}
        },
        bind(_namespace) {
          return key => key
        },
      },
      slots: {
        inject(_key, callback) {
          callback()
          return () => {}
        },
        register(options, component) {
          slotRegistrations.push({ ...options, component })
          return () => {}
        },
      },
    }
    client.applyClientPlugin(fakeContext)
    const styleTags = Array.from(document.head.querySelectorAll<HTMLStyleElement>('style[data-plugin]'))
    expect(styleTags).toHaveLength(1)
    expect(styleTags[0]?.textContent).toContain("[data-tool='ask_user_question']")
    expect(styleTags[0]?.textContent).toContain('.dsh-accent-template-panel')
    expect(localeRegistrations).toHaveLength(1)
    expect(localeRegistrations[0]?.namespace).toBe(client.SETTINGS_NS)
    expect(localeRegistrations[0]?.dictionaries).toBe(client.DICTS)
    expect(slotRegistrations).toHaveLength(1)
    expect(slotRegistrations[0]?.component).toBe(client.AccentSection)
    expect(client.inject).toEqual(['slots', 'locale', 'theme'])
    for (const name of [
      'apply',
      'applyClientPlugin',
      'inject',
      'AccentSection',
      'AccentPreview',
      'SETTINGS_NS',
      'DICTS',
      'SUPPORTED_LOCALES',
      'getColors',
      'getAppliedColors',
      'setColor',
      'applyDraft',
      'createTemplate',
      'deleteTemplate',
      'renameTemplate',
      'resolveTemplateSwitch',
      'resetCurrentSystemTemplate',
      'revertAllDraft',
      'revertColor',
      'selectTemplate',
      'getStateSnapshot',
      'subscribeState',
      'subscribeColors',
      'dirtyKeys',
      'hasPending',
      'beginDraft',
      'discardDraft',
      'setPreviewScope',
      'sanitizeColor',
      'syncResolvedScheme',
      'createThemeSource',
      'createStaticThemeSource',
    ]) {
      expect(name in client).toBe(true)
    }
    expect('COLOR_DEFAULTS' in client).toBe(false)
    expect('resetColors' in client).toBe(false)
    expect(disposers).toHaveLength(3)
    for (const dispose of disposers) {
      dispose()
    }
    expect(document.head.querySelectorAll('style[data-plugin]')).toHaveLength(0)
  })
})
