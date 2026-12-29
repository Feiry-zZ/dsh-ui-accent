// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { DICTS, SUPPORTED_LOCALES, dictionaryTranslate, fallbackTranslate } from '../src/client/i18n/index.ts'
import { zh } from '../src/client/i18n/zh.ts'

describe('国际化字典', () => {
  it('八种语言的键集与 zh 完全一致，且无空文案与零宽字符', () => {
    const zhKeys = Object.keys(zh).sort()
    expect([...SUPPORTED_LOCALES]).toEqual(['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt'])
    expect(Object.keys(DICTS).sort()).toEqual([...SUPPORTED_LOCALES].sort())

    for (const locale of SUPPORTED_LOCALES) {
      expect(Object.keys(DICTS[locale]).sort()).toEqual(zhKeys)
      const values = Object.values(DICTS[locale])
      expect(values).toHaveLength(zhKeys.length)
      for (const value of values) {
        expect(typeof value).toBe('string')
        expect(value.trim()).not.toBe('')
        expect(/[\u200B\uFEFF]/.test(value)).toBe(false)
      }
    }
  })

  it('按语言返回文案并保留兜底翻译', () => {
    expect(dictionaryTranslate('zh')('nav')).toBe('界面配色')
    expect(dictionaryTranslate('en')('nav')).toBe('Accent colors')
    expect(dictionaryTranslate('ja')('button.apply')).toBe('適用')
    expect(fallbackTranslate('title')).toBe('界面配色')
  })
})
