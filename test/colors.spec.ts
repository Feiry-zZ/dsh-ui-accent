// @vitest-environment node
import { describe, expect, it } from 'vitest'

import {
  ACCENT_KEYS,
  cssVarName,
  pickColorMap,
  readFullColorMap,
  sanitizeColor,
} from '../src/client/colors.ts'
import { mergePalette } from '../src/client/template-domain.ts'
import type { ColorMap } from '../src/client/types.ts'

const fullPalette: ColorMap = {
  heading: '#111111',
  strong: '#222222',
  inlineCode: null,
  think: null,
  question: '#333333',
  contextInjection: '#444444',
  bash: '#555555',
  edit: '#666666',
  write: '#777777',
  read: '#888888',
  search: '#999999',
  code: '#aaaaaa',
  todo: '#bbbbbb',
  skill: '#cccccc',
  plugin: '#dddddd',
  other: '#eeeeee',
  cuaHeader: '#123456',
  cuaPointer: '#234567',
  cuaKeyboard: '#345678',
  cuaCapture: '#456789',
}

describe('配色基础校验', () => {
  it('分类固定为 20 项且 CSS 变量名映射稳定', () => {
    expect(ACCENT_KEYS).toHaveLength(20)
    expect(ACCENT_KEYS).not.toContain('cuaSource')
    expect(ACCENT_KEYS).toContain('cuaCapture')
    expect(cssVarName('inlineCode')).toBe('--dsh-accent-inline-code')
    expect(cssVarName('cuaHeader')).toBe('--dsh-accent-cua-header')
  })

  it('三位十六进制归一化为六位小写，非法输入返回 null', () => {
    expect(sanitizeColor('#ABC')).toBe('#aabbcc')
    expect(sanitizeColor(' #AbCdEf ')).toBe('#abcdef')
    expect(sanitizeColor('red')).toBeNull()
    expect(sanitizeColor(42)).toBeNull()
  })

  it('差异表区分缺失与显式 null，并忽略未知与非法分类', () => {
    const picked = pickColorMap({
      heading: null,
      strong: '#fff',
      bash: 'red',
      cuaSource: '#123456',
      computer: '#abcdef',
      other: '#ABCDEF',
    })
    expect(picked).toEqual({ heading: null, strong: '#ffffff', other: '#abcdef' })
    expect('bash' in picked).toBe(false)
    expect('cuaSource' in picked).toBe(false)
    const merged = mergePalette(fullPalette, picked)
    expect(merged.heading).toBeNull()
    expect(merged.other).toBe('#abcdef')
    expect(merged.strong).toBe('#ffffff')
  })

  it('完整色板必须包含全部 20 项，颜色归一化', () => {
    const normalized = readFullColorMap({ ...fullPalette, heading: '#ABC', think: null })
    expect(normalized?.heading).toBe('#aabbcc')
    expect(normalized?.think).toBeNull()
    expect(readFullColorMap({ ...fullPalette, heading: 'bad' })).toBeNull()
    const missing: Record<string, unknown> = { ...fullPalette }
    delete missing['code']
    expect(readFullColorMap(missing)).toBeNull()
  })
})
