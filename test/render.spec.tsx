// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, fireEvent, render, screen, within } from '@testing-library/react'

import { GROUPS } from '../src/client/catalog.ts'
import { ACCENT_KEYS, cssVarName } from '../src/client/colors.ts'
import { AccentSection } from '../src/client/components/AccentSection.tsx'
import { PREVIEW_SCROLL_MARGIN_PX, REVEAL_DELAY_MS } from '../src/client/constants.ts'
import { DICTS, dictionaryTranslate } from '../src/client/i18n/index.ts'
import type { SupportedLocale } from '../src/client/i18n/index.ts'
import * as client from '../src/client/index.tsx'
import type { AccentClientContext } from '../src/client/index.tsx'
import {
  applyDraft,
  cancelPreviewReveal,
  dirtyKeys,
  getAppliedColors,
  getColors,
  resetColors,
  setColor,
  setPreviewScope,
  subscribeColors,
} from '../src/client/state.ts'
import type { ColorMap } from '../src/client/types.ts'

/**
 * 面板交互测试：使用真实 React、@testing-library/react 与 jsdom，验证组件结构、
 * 暂存与应用、预览作用域、持久化、无障碍播报、语言切换与 CSS 回归。
 */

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

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 构造预览滚动测试用的矩形。
 * @param top - 矩形上边缘。
 * @param bottom - 矩形下边缘。
 * @returns 固定宽 600 的矩形对象。
 */
function makeRect(top: number, bottom: number): DOMRect {
  return {
    x: 0,
    y: top,
    width: 600,
    height: bottom - top,
    top,
    right: 600,
    bottom,
    left: 0,
    toJSON(): Record<string, number> {
      return { x: 0, y: top, width: 600, height: bottom - top, top, right: 600, bottom, left: 0 }
    },
  }
}

/** 让取色后的视觉刷新在测试中同步落盘，避免依赖 jsdom 的动画帧实现。 */
function installImmediateFrame(): void {
  Object.defineProperty(window, 'requestAnimationFrame', {
    configurable: true,
    writable: true,
    value: (callback: FrameRequestCallback): number => {
      callback(0)
      return 1
    },
  })
  Object.defineProperty(window, 'cancelAnimationFrame', {
    configurable: true,
    writable: true,
    value: (): void => {},
  })
}

/** 重置模块级配色状态与根元素，保证每个测试从默认配色开始。 */
function resetClientState(): void {
  resetColors()
  applyDraft()
  setPreviewScope(null)
  cancelPreviewReveal()
  localStorage.clear()
  const root = document.documentElement
  for (const key of ACCENT_KEYS) {
    root.style.removeProperty(cssVarName(key))
  }
  root.removeAttribute('data-dsh-accent')
  root.removeAttribute('data-dsh-accent-think')
}

describe('界面配色设置面板', () => {
  beforeEach(() => {
    installImmediateFrame()
    resetClientState()
  })

  it('渲染完整面板结构、中文文案与默认状态', () => {
    const { container } = render(<AccentSection />)
    const t = dictionaryTranslate('zh')
    for (const label of [
      '界面配色',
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
      '操作电脑（调用头）',
      '指针动作',
      '键盘输入',
      '截图',
      '全部恢复默认',
      '应用',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getAllByText('原色').length).toBeGreaterThan(0)
    expect(screen.getAllByText('链接蓝').length).toBeGreaterThan(0)
    expect(screen.getByText('效果预览（全部设置）')).toBeTruthy()
    expect(container.querySelectorAll('.dsh-accent-row')).toHaveLength(20)
    expect(container.querySelectorAll('.dsh-accent-pv-row')).toHaveLength(17)
    for (const group of GROUPS) {
      expect(screen.getAllByText(t(group.titleKey)).length).toBeGreaterThan(0)
      for (const item of group.items) {
        expect(screen.getAllByText(t(item.labelKey)).length).toBeGreaterThan(0)
      }
    }

    const applyButton = screen.getByRole('button', { name: '应用配色' })
    expect(applyButton).toHaveProperty('disabled', true)
    expect(screen.queryByText('有未应用的配色更改')).toBeNull()
    expect(getColors().think).toBeNull()
    expect(getColors().inlineCode).toBeNull()
    expect(getColors().contextInjection).toBe('#fdba74')
    expect(getColors().skill).toBe('#fb923c')
    expect(getColors().bash).toBe('#b0cef2')
    expect(getColors().other).toBe('#ded7e5')
    expect(getColors().cuaHeader).toBe('#d6b3f2')
    expect(getColors().code).toBe('#a3e635')
    expect(getColors().cuaPointer).toBe('#ff9e80')
    expect(getColors().cuaKeyboard).toBe('#ffd479')
    expect(getColors().cuaCapture).toBe('#f59ad2')
  })

  it('新分类按约定分组排序，并带有默认色块与预览样例', () => {
    const { container } = render(<AccentSection />)
    expect(GROUPS.find(group => group.id === 'rows')?.items.map(item => item.id)).toEqual([
      'think',
      'question',
      'contextInjection',
    ])
    expect(GROUPS.find(group => group.id === 'tools')?.items.map(item => item.id)).toEqual([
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
    ])
    expect(GROUPS.find(group => group.id === 'cua')?.items.map(item => item.id)).toEqual([
      'cuaHeader',
      'cuaPointer',
      'cuaKeyboard',
      'cuaCapture',
    ])

    const groups = Array.from(container.querySelectorAll<HTMLElement>('.dsh-accent-group'))
    const groupInputs = (index: number): Array<string | null> => Array.from(
      groups[index]?.querySelectorAll<HTMLInputElement>('.dsh-accent-swatch') ?? [],
      input => input.getAttribute('aria-label'),
    )
    expect(groupInputs(1)).toEqual(['思考 颜色', '提问 颜色', '上下文注入 颜色'])
    expect(groupInputs(2)).toEqual([
      '运行命令 颜色',
      '编辑 颜色',
      '写入 颜色',
      '读取 颜色',
      '搜索 颜色',
      '代码 颜色',
      '任务 颜色',
      '技能 颜色',
      '插件 颜色',
      '其他工具 颜色',
    ])
    expect(groupInputs(3)).toEqual([
      '操作电脑（调用头） 颜色',
      '指针动作 颜色',
      '键盘输入 颜色',
      '截图 颜色',
    ])

    expect(screen.getByLabelText('上下文注入 颜色')).toHaveProperty('value', '#fdba74')
    expect(screen.getByLabelText('操作电脑（调用头） 颜色')).toHaveProperty('value', '#d6b3f2')
    expect(screen.getByLabelText('代码 颜色')).toHaveProperty('value', '#a3e635')
    expect(screen.getByLabelText('指针动作 颜色')).toHaveProperty('value', '#ff9e80')
    expect(screen.getByLabelText('键盘输入 颜色')).toHaveProperty('value', '#ffd479')
    expect(screen.getByLabelText('截图 颜色')).toHaveProperty('value', '#f59ad2')
    expect(screen.getByText('上下文注入 / 回忆等上下文消息行（含工具清单更新）')).toBeTruthy()
    expect(screen.getByText('调用头与三类实际动作；cua_run_code 源代码跟随「代码」颜色；列出窗口、读取内容、检查权限等观察与诊断行保留 DSH 原色。')).toBeTruthy()
    expect(container.querySelector('[data-accent-preview="contextInjection"]')?.textContent).toContain(
      'AGENTS.md 工作区指令',
    )
    expect(container.querySelector('[data-accent-preview="cuaHeader"]')?.textContent).toContain('cua_run_code ×8')
    expect(container.querySelector('[data-accent-preview="cuaSource"]')).toBeNull()
    expect(container.querySelector('[data-accent-preview="cuaPointer"]')?.textContent).toContain('点击「设置」')
    expect(container.querySelector('[data-accent-preview="cuaKeyboard"]')?.textContent).toContain('输入文本「…」')
    expect(container.querySelector('[data-accent-preview="cuaCapture"]')?.textContent).toContain('截取当前窗口')
  })

  it('新分类支持单项取色、恢复默认与一次性应用', () => {
    const frames: FrameRequestCallback[] = []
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
      value: (): void => {},
    })
    const flushFrame = (): void => {
      const callback = frames.shift()
      if (callback !== undefined) {
        callback(0)
      }
    }
    const { container } = render(<AccentSection />)
    const applyButton = screen.getByRole('button', { name: '应用配色' })
    const contextInput = screen.getByLabelText('上下文注入 颜色')
    fireEvent.change(contextInput, { target: { value: '#112233' } })
    act(() => {
      flushFrame()
    })
    expect(getColors().contextInjection).toBe('#112233')
    expect(applyButton).toHaveProperty('disabled', false)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-context-injection')).toBe('')

    const contextRow = contextInput.closest<HTMLElement>('.dsh-accent-row')
    expect(contextRow).not.toBeNull()
    if (contextRow === null) {
      throw new Error('未找到上下文注入取色行')
    }
    fireEvent.click(within(contextRow).getByRole('button', { name: '默认' }))
    act(() => {
      flushFrame()
    })
    expect(getColors().contextInjection).toBe('#fdba74')
    expect(applyButton).toHaveProperty('disabled', true)

    const pointerInput = screen.getByLabelText('指针动作 颜色')
    fireEvent.change(pointerInput, { target: { value: '#445566' } })
    act(() => {
      flushFrame()
    })
    fireEvent.click(applyButton)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-cua-pointer')).toBe('#445566')
    expect(getAppliedColors().cuaPointer).toBe('#445566')
    expect(applyButton).toHaveProperty('disabled', true)

    const pointerRow = pointerInput.closest<HTMLElement>('.dsh-accent-row')
    expect(pointerRow).not.toBeNull()
    if (pointerRow === null) {
      throw new Error('未找到指针动作取色行')
    }
    fireEvent.click(within(pointerRow).getByRole('button', { name: '默认' }))
    act(() => {
      flushFrame()
    })
    fireEvent.click(applyButton)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-cua-pointer')).toBe('#ff9e80')
    expect(getAppliedColors().cuaPointer).toBe('#ff9e80')
    const row = container.querySelector('[data-accent-preview="cuaPointer"]')
    expect(row).not.toBeNull()
  })

  it('修改新分类后停顿会滚动预览到对应样例行', () => {
    vi.useFakeTimers()
    installImmediateFrame()
    const { container } = render(<AccentSection />)
    const body = container.querySelector<HTMLDivElement>('.dsh-accent-preview-body')
    expect(body).not.toBeNull()
    if (body === null) {
      throw new Error('未找到预览滚动区域')
    }
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(makeRect(0, 220))

    const targets = [
      { label: '上下文注入 颜色', id: 'contextInjection' },
      { label: '指针动作 颜色', id: 'cuaPointer' },
    ] as const
    for (const { label, id } of targets) {
      const input = screen.getByLabelText(label)
      const row = container.querySelector<HTMLElement>(`[data-accent-preview="${id}"]`)
      expect(row).not.toBeNull()
      if (row === null) {
        throw new Error(`未找到 ${label} 的预览行`)
      }
      vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(makeRect(300, 320))
      body.scrollTop = 0
      fireEvent.change(input, { target: { value: '#123456' } })
      act(() => {
        vi.advanceTimersByTime(REVEAL_DELAY_MS)
      })
      expect(body.scrollTop).toBe(300 - PREVIEW_SCROLL_MARGIN_PX)
    }
  })

  it.each(LOCALE_TITLES)('按 $locale 渲染本地化标题与按钮', ({ locale, title }) => {
    render(<AccentSection t={dictionaryTranslate(locale)} />)
    const t = dictionaryTranslate(locale)
    expect(screen.getByRole('heading', { name: title, level: 2 })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('apply.aria') })).toBeTruthy()
    expect(screen.getByRole('button', { name: t('button.resetAll') })).toBeTruthy()
    expect(Object.keys(DICTS[locale]).sort()).toEqual(Object.keys(DICTS.zh).sort())
  })

  it('初始禁用、暂存只更新面板作用域、应用后写根并持久化', () => {
    const { container } = render(<AccentSection />)
    const applyButton = screen.getByRole('button', { name: '应用配色' })
    expect(applyButton).toHaveProperty('disabled', true)

    const headingInput = screen.getByLabelText('结果标题 颜色')
    fireEvent.change(headingInput, { target: { value: '#123456' } })
    expect(applyButton).toHaveProperty('disabled', false)
    expect(screen.getByText('有未应用的配色更改')).toBeTruthy()
    expect(getColors().heading).toBe('#123456')
    expect(getAppliedColors().heading).toBe('#c084fc')
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('')
    expect(localStorage.getItem('dsh-accent.colors.v3')).toBeNull()

    const section = container.querySelector<HTMLElement>('.dsh-accent-section')
    expect(section).not.toBeNull()
    if (section !== null) {
      expect(section.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    }

    fireEvent.click(applyButton)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    expect(applyButton).toHaveProperty('disabled', true)
    expect(screen.queryByText('有未应用的配色更改')).toBeNull()
    expect(dirtyKeys()).toHaveLength(0)

    const saved = localStorage.getItem('dsh-accent.colors.v3')
    expect(saved).not.toBeNull()
    const envelope: unknown = JSON.parse(saved ?? '')
    if (!isRecord(envelope) || !isRecord(envelope['colors'])) {
      throw new Error('v3 存储信封结构不正确')
    }
    expect(envelope['version']).toBe(3)
    expect(envelope['colors']['heading']).toBe('#123456')
    expect(envelope['colors']['other']).toBeUndefined()

    // 全部恢复默认也只改 draft；应用后回到默认并清空存储中的自定义项。
    fireEvent.click(screen.getByRole('button', { name: '全部恢复默认' }))
    expect(applyButton).toHaveProperty('disabled', false)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    fireEvent.click(applyButton)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#c084fc')
    const resetEnvelope: unknown = JSON.parse(localStorage.getItem('dsh-accent.colors.v3') ?? '')
    if (!isRecord(resetEnvelope) || !isRecord(resetEnvelope['colors'])) {
      throw new Error('恢复默认后的 v3 存储信封结构不正确')
    }
    expect(resetEnvelope['colors']['heading']).toBeUndefined()

    // 非法颜色被忽略，不影响 draft 与已应用配色。
    act(() => {
      setColor('heading', 'red')
    })
    expect(getColors().heading).toBe('#c084fc')

    // 订阅者收到新对象，保证应用后按钮状态能够立刻复位。
    const seen: ColorMap[] = []
    const unsubscribe = subscribeColors((colors) => {
      seen.push(colors)
    })
    act(() => {
      setColor('strong', '#654321')
      applyDraft()
    })
    expect(seen.length).toBeGreaterThanOrEqual(2)
    expect(seen.at(-1)).not.toBe(seen.at(-2))
    unsubscribe()
  })

  it('默认 null 分类与思考开关在应用后正确写入和清除', () => {
    render(<AccentSection />)
    const root = document.documentElement
    expect(root.style.getPropertyValue('--dsh-accent-inline-code')).toBe('')
    act(() => {
      setColor('inlineCode', '#4176e6')
    })
    expect(root.style.getPropertyValue('--dsh-accent-inline-code')).toBe('')
    act(() => {
      applyDraft()
    })
    expect(root.style.getPropertyValue('--dsh-accent-inline-code')).toBe('#4176e6')
    act(() => {
      setColor('inlineCode', null)
    })
    act(() => {
      applyDraft()
    })
    expect(root.style.getPropertyValue('--dsh-accent-inline-code')).toBe('')

    expect(root.hasAttribute('data-dsh-accent-think')).toBe(false)
    act(() => {
      setColor('think', '#fb923c')
    })
    expect(root.hasAttribute('data-dsh-accent-think')).toBe(false)
    act(() => {
      applyDraft()
    })
    expect(root.style.getPropertyValue('--dsh-accent-think')).toBe('#fb923c')
    expect(root.hasAttribute('data-dsh-accent-think')).toBe(true)
    act(() => {
      setColor('think', null)
    })
    act(() => {
      applyDraft()
    })
    expect(root.style.getPropertyValue('--dsh-accent-think')).toBe('')
    expect(root.hasAttribute('data-dsh-accent-think')).toBe(false)
  })

  it('关闭面板丢弃未应用暂存', () => {
    const { unmount } = render(<AccentSection />)
    fireEvent.change(screen.getByLabelText('结果标题 颜色'), { target: { value: '#123456' } })
    expect(getColors().heading).toBe('#123456')
    expect(dirtyKeys()).toHaveLength(1)

    unmount()
    expect(getColors().heading).toBe('#c084fc')
    expect(dirtyKeys()).toHaveLength(0)
    expect(getAppliedColors().heading).toBe('#c084fc')
  })

  it('样式表保留关键会话选择器与面板规则', () => {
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
    ]) {
      expect(css).toContain(selector)
    }
    expect(css).not.toContain('--dsh-accent-computer')
    expect(css).not.toContain('--dsh-accent-cua-source')
    expect(css).not.toContain('#a8c7fa')
    expect(css).not.toContain("[data-tool='cua_run_code']")
    expect(css).not.toContain("data-icon='cursor-outline'")
    expect(css).not.toContain("data-icon='keyboard-outline'")
    expect(css).not.toContain("data-icon='screenshot-outline'")
    expect(css).not.toContain("data-icon='window-outline'")
    expect(css).not.toContain("data-icon='sparkle'")
    for (const fragment of [
      '.dsh-accent-apply',
      '.dsh-accent-apply:disabled',
      '.dsh-accent-preview-actions',
      '.dsh-accent-sr-only',
      'var(--dsh-accent-context-injection, #fdba74)',
      'var(--dsh-accent-code, #a3e635)',
      'var(--dsh-accent-cua-header, #d6b3f2)',
      'var(--dsh-accent-cua-pointer, #ff9e80)',
      'var(--dsh-accent-cua-keyboard, #ffd479)',
      'var(--dsh-accent-cua-capture, #f59ad2)',
      'max-height: 220px',
      'position: sticky',
    ]) {
      expect(css).toContain(fragment)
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

    /**
     * 构造与 DSH 0.4.0-rc.2 CuaActionRow 输出同形的动作行。
     * @param icon - DSH 图标 SVG 上的真实 data-icon 值。
     * @returns 动作行根节点与标题节点。
     */
    function makeCuaRow(icon: string): { readonly root: HTMLElement; readonly title: HTMLElement } {
      const root = document.createElement('div')
      root.setAttribute('data-tool', 'cua')
      root.setAttribute('data-state', 'ok')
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
      return { root, title }
    }

    for (const { icon, expected } of fixtures) {
      const { root, title } = makeCuaRow(icon)
      document.body.append(root)
      for (const { kind, selector } of selectors) {
        expect(title.matches(selector), `${icon} 应${expected === kind ? '' : '不'}命中 ${kind}`).toBe(expected === kind)
      }
      root.remove()
    }
  })

  it('注册样式、8 语言字典与设置页槽位并可清理', () => {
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

    expect(localeRegistrations).toHaveLength(1)
    const localeRegistration = localeRegistrations[0]
    if (localeRegistration !== undefined) {
      expect(localeRegistration.namespace).toBe(client.SETTINGS_NS)
      expect(localeRegistration.dictionaries).toBe(client.DICTS)
      expect(Object.keys(localeRegistration.dictionaries).sort()).toEqual([...client.SUPPORTED_LOCALES].sort())
    }

    expect(slotRegistrations).toHaveLength(1)
    const slotRegistration = slotRegistrations[0]
    if (slotRegistration !== undefined) {
      expect(slotRegistration.name).toBe('settings.section')
      expect(slotRegistration.id).toBe('accent')
      expect(slotRegistration.order).toBe(60)
      expect(slotRegistration.locale).toBe(client.SETTINGS_NS)
      expect(slotRegistration.component).toBe(client.AccentSection)
      expect(typeof slotRegistration.label).toBe('function')
      expect(typeof slotRegistration.label()).toBe('string')
    }

    expect(client.inject).toEqual(['slots', 'locale'])
    for (const name of [
      'apply',
      'applyClientPlugin',
      'inject',
      'AccentSection',
      'AccentPreview',
      'SETTINGS_NS',
      'DICTS',
      'SUPPORTED_LOCALES',
      'COLOR_DEFAULTS',
      'getColors',
      'getAppliedColors',
      'setColor',
      'applyDraft',
      'resetColors',
      'subscribeColors',
      'dirtyKeys',
      'hasPending',
      'beginDraft',
      'discardDraft',
      'setPreviewScope',
      'sanitizeColor',
    ]) {
      expect(name in client).toBe(true)
    }

    expect(disposers).toHaveLength(2)
    for (const dispose of disposers) {
      dispose()
    }
    expect(document.head.querySelectorAll('style[data-plugin]')).toHaveLength(0)
  })
})
