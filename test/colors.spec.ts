// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { STORAGE_KEY } from '../src/client/constants.ts'
import { ACCENT_KEYS, DEFAULTS, cssVarName, loadColors, saveColors } from '../src/client/colors.ts'

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 读取 v3 存储中的差异配色表。
 * @returns 已落盘的配色对象。
 */
function readSavedColors(): Record<string, unknown> {
  const saved = localStorage.getItem(STORAGE_KEY)
  if (saved === null) {
    throw new Error('没有 v3 存储')
  }
  const envelope: unknown = JSON.parse(saved)
  if (!isRecord(envelope) || !isRecord(envelope['colors'])) {
    throw new Error('v3 存储信封结构不正确')
  }
  expect(envelope['version']).toBe(3)
  return envelope['colors']
}

describe('新增分类默认色与存储兼容', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('上下文注入与四个 CUA 分类拥有约定的默认色和变量名', () => {
    expect(DEFAULTS.contextInjection).toBe('#fdba74')
    expect(DEFAULTS.cuaHeader).toBe('#d6b3f2')
    expect(DEFAULTS.cuaPointer).toBe('#ff9e80')
    expect(DEFAULTS.cuaKeyboard).toBe('#ffd479')
    expect(DEFAULTS.cuaCapture).toBe('#f59ad2')
    expect(DEFAULTS.code).toBe('#a3e635')
    expect(ACCENT_KEYS).toHaveLength(20)
    expect(ACCENT_KEYS).not.toContain('cuaSource')
    expect(Object.keys(DEFAULTS)).not.toContain('cuaSource')
    expect(cssVarName('contextInjection')).toBe('--dsh-accent-context-injection')
    expect(cssVarName('cuaHeader')).toBe('--dsh-accent-cua-header')
    expect(cssVarName('cuaPointer')).toBe('--dsh-accent-cua-pointer')
    expect(cssVarName('cuaKeyboard')).toBe('--dsh-accent-cua-keyboard')
    expect(cssVarName('cuaCapture')).toBe('--dsh-accent-cua-capture')
    expect(cssVarName('code')).toBe('--dsh-accent-code')
  })

  it('旧 v3 存储缺少新键时回落到新默认色，未发布的 computer 与已移除的 cuaSource 键被忽略', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 3,
        colors: { bash: '#16457e', computer: '#5eead4', cuaSource: '#a8c7fa' },
      }),
    )

    const colors = loadColors()
    expect(colors.bash).toBe('#16457e')
    expect(colors.contextInjection).toBe('#fdba74')
    expect(colors.cuaHeader).toBe('#d6b3f2')
    expect(colors.code).toBe('#a3e635')
    expect(colors.cuaPointer).toBe('#ff9e80')
    expect(colors.cuaKeyboard).toBe('#ffd479')
    expect(colors.cuaCapture).toBe('#f59ad2')
    expect('computer' in colors).toBe(false)
    expect('cuaSource' in colors).toBe(false)
  })

  it('旧 v3 存储中的 cuaSource 自定义色被忽略，code 自定义继续生效且重写后不再落盘 cuaSource', () => {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: 3, colors: { code: '#112233', cuaSource: '#445566' } }),
    )

    const colors = loadColors()
    expect(colors.code).toBe('#112233')
    expect('cuaSource' in colors).toBe(false)

    saveColors(colors)
    const saved = readSavedColors()
    expect(saved['code']).toBe('#112233')
    expect('cuaSource' in saved).toBe(false)
  })

  it('只把改动过的新分类写入差异键', () => {
    saveColors({ ...loadColors(), cuaPointer: '#123456' })

    const saved = readSavedColors()
    expect(saved['cuaPointer']).toBe('#123456')
    expect('cuaKeyboard' in saved).toBe(false)
    expect('contextInjection' in saved).toBe(false)
  })

  it('全部保持默认时不写入任何差异键', () => {
    saveColors(loadColors())

    expect(readSavedColors()).toEqual({})
  })
})
