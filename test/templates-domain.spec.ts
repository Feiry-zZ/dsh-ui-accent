// @vitest-environment node
import { describe, expect, it } from 'vitest'

import defaultConfigJson from '../templates/system/default.json'
import {
  DEFAULT_TEMPLATE_ID,
  createSingleBody,
  localizedSystemName,
  mergePalette,
  normalizeTemplateName,
  paletteDiff,
  resolveBodyPalette,
  resolvePaletteKey,
  templateSupportsScheme,
} from '../src/client/template-domain.ts'
import { normalizeSystemTemplateConfig } from '../src/client/template-config.ts'
import type { ColorMap, TemplateBody } from '../src/client/types.ts'

const config = normalizeSystemTemplateConfig(defaultConfigJson)
const light = config.theme === 'follow' ? config.palettes.light : config.colors

function colorsOf(base: ColorMap): ColorMap {
  return { ...base }
}

describe('模板领域纯函数', () => {
  it('跟随主题的默认模板按最终主题解析浅色与深色色板', () => {
    const body: TemplateBody = config.theme === 'follow'
      ? { theme: 'follow', palettes: config.palettes }
      : { theme: 'light', colors: config.colors }
    expect(DEFAULT_TEMPLATE_ID).toBe('system.default')
    expect(config.id).toBe(DEFAULT_TEMPLATE_ID)
    if (body.theme !== 'follow') {
      throw new Error('默认配置必须为跟随主题')
    }
    expect(resolveBodyPalette(body, 'light')).toBe(body.palettes.light)
    expect(resolveBodyPalette(body, 'dark')).toBe(body.palettes.dark)
    expect(resolvePaletteKey(body, 'light')).toBe('light')
    expect(resolvePaletteKey(body, 'dark')).toBe('dark')
    expect(templateSupportsScheme('follow', 'light')).toBe(true)
    expect(templateSupportsScheme('follow', 'dark')).toBe(true)
  })

  it('单色板模板只在其主题范围内可用，通用模板两种主题共用一份', () => {
    const body = createSingleBody('any', colorsOf(light))
    expect(resolveBodyPalette(body, 'light')).toBe(body.colors)
    expect(resolveBodyPalette(body, 'dark')).toBe(body.colors)
    expect(resolvePaletteKey(body, 'dark')).toBe('single')
    expect(templateSupportsScheme('any', 'light')).toBe(true)
    expect(templateSupportsScheme('any', 'dark')).toBe(true)

    const lightOnly = createSingleBody('light', colorsOf(light))
    expect(resolveBodyPalette(lightOnly, 'light')).not.toBeNull()
    expect(resolveBodyPalette(lightOnly, 'dark')).toBeNull()
    expect(resolvePaletteKey(lightOnly, 'dark')).toBeNull()
    expect(templateSupportsScheme('dark', 'light')).toBe(false)
  })

  it('合并覆盖时保留显式 null，缺失项继续取原始值，差异只包含不同项', () => {
    const base = { ...colorsOf(light), think: '#111111' as const }
    const merged = mergePalette(base, { heading: '#123456', think: null })
    expect(merged.heading).toBe('#123456')
    expect(merged.think).toBeNull()
    expect(merged.other).toBe(base.other)
    expect(paletteDiff(base, merged)).toEqual({ heading: '#123456', think: null })
    expect(paletteDiff(base, base)).toEqual({})
  })

  it('名称去空白并限制长度，非法组合由模板范围判断拒绝', () => {
    expect(normalizeTemplateName('  晨雾  ')).toBe('晨雾')
    expect(normalizeTemplateName('   ')).toBeNull()
    expect(normalizeTemplateName('x'.repeat(33))).toBeNull()
    expect(normalizeTemplateName(42)).toBeNull()
    expect(localizedSystemName(config.names, 'en', config.id)).toBe('Default template')
    expect(localizedSystemName(config.names, 'fr-CA', config.id)).toBe('Modèle par défaut')
    expect(localizedSystemName({ zh: '默认' }, 'ja', 'system.test')).toBe('默认')
  })
})
