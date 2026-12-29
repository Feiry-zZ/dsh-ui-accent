// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import { act, fireEvent, render, screen } from '@testing-library/react'

import { GROUPS } from '../src/client/catalog.ts'
import { ACCENT_KEYS, cssVarName } from '../src/client/colors.ts'
import { AccentSection } from '../src/client/components/AccentSection.tsx'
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
      '全部恢复默认',
      '应用',
    ]) {
      expect(screen.getAllByText(label).length).toBeGreaterThan(0)
    }
    expect(screen.getAllByText('原色').length).toBeGreaterThan(0)
    expect(screen.getAllByText('链接蓝').length).toBeGreaterThan(0)
    expect(screen.getByText('效果预览（全部设置）')).toBeTruthy()
    expect(container.querySelectorAll('.dsh-accent-row')).toHaveLength(15)
    expect(container.querySelectorAll('.dsh-accent-pv-row')).toHaveLength(12)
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
    expect(getColors().skill).toBe('#fb923c')
    expect(getColors().bash).toBe('#b0cef2')
    expect(getColors().other).toBe('#ded7e5')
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
      "[data-tool='todo_write']",
      "[data-tool='skill']",
      "[data-tool^='cordis_']",
    ]) {
      expect(css).toContain(selector)
    }
    for (const fragment of [
      '.dsh-accent-apply',
      '.dsh-accent-apply:disabled',
      '.dsh-accent-preview-actions',
      '.dsh-accent-sr-only',
      'max-height: 220px',
      'position: sticky',
    ]) {
      expect(css).toContain(fragment)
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
