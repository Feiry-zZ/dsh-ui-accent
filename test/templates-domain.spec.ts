// @vitest-environment node
import { describe, expect, it } from 'vitest'

import defaultDarkJson from '../templates/system/default-dark.json'
import defaultLightJson from '../templates/system/default-light.json'
import {
  DEFAULT_TEMPLATE_IDS,
  defaultTemplateId,
  isDefaultTemplateId,
  localizedSystemName,
  mergePalette,
  normalizeTemplateName,
  paletteDiff,
  resolvedTemplateColors,
  templateDisplayName,
} from '../src/client/template-domain.ts'
import { normalizeSystemTemplateConfig } from '../src/client/template-config.ts'
import type { ColorMap, TemplateView } from '../src/client/types.ts'

const lightConfig = normalizeSystemTemplateConfig(defaultLightJson)
const darkConfig = normalizeSystemTemplateConfig(defaultDarkJson)

function colorsOf(base: ColorMap): ColorMap {
  return { ...base }
}

describe('模板领域纯函数', () => {
  it('默认模板按主题拆分为两个单主题模板', () => {
    expect(DEFAULT_TEMPLATE_IDS).toEqual({
      light: 'system.default.light',
      dark: 'system.default.dark',
    })
    expect(defaultTemplateId('light')).toBe('system.default.light')
    expect(defaultTemplateId('dark')).toBe('system.default.dark')
    expect(lightConfig.id).toBe('system.default.light')
    expect(lightConfig.theme).toBe('light')
    expect(darkConfig.id).toBe('system.default.dark')
    expect(darkConfig.theme).toBe('dark')
    expect(lightConfig.colors.heading).toBe('#7c3aed')
    expect(darkConfig.colors.heading).toBe('#c084fc')
  })

  it('合并覆盖时保留显式 null，缺失项继续取原始值，差异只包含不同项', () => {
    const base = { ...colorsOf(lightConfig.colors), think: '#111111' as const }
    const merged = mergePalette(base, { heading: '#123456', think: null })
    expect(merged.heading).toBe('#123456')
    expect(merged.think).toBeNull()
    expect(merged.other).toBe(base.other)
    expect(paletteDiff(base, merged)).toEqual({ heading: '#123456', think: null })
    expect(paletteDiff(base, base)).toEqual({})
  })

  it('系统模板合并本地覆盖，自定义模板只使用自身色板', () => {
    const systemView: TemplateView = {
      id: lightConfig.id,
      source: 'system',
      names: lightConfig.names,
      theme: 'light',
      colors: lightConfig.colors,
      alias: null,
    }
    const customView: TemplateView = {
      id: 'custom.test',
      source: 'custom',
      name: '测试模板',
      theme: 'dark',
      colors: colorsOf(darkConfig.colors),
    }
    const systemColors = resolvedTemplateColors(systemView, {
      [lightConfig.id]: { heading: '#010203', inlineCode: '#abcdef' },
    })
    expect(systemColors.heading).toBe('#010203')
    expect(systemColors.inlineCode).toBe('#abcdef')
    expect(systemColors.strong).toBe(lightConfig.colors.strong)
    expect(resolvedTemplateColors(customView, { [lightConfig.id]: { heading: '#010203' } }).heading)
      .toBe(darkConfig.colors.heading)
    expect(isDefaultTemplateId(lightConfig.id)).toBe(true)
    expect(isDefaultTemplateId('custom.test')).toBe(false)
    expect(templateDisplayName({ ...systemView, alias: '旧名称' }, 'zh')).toBe('默认')
  })

  it('名称去空白并限制长度，系统名称支持多语言回退', () => {
    expect(normalizeTemplateName('  晨雾  ')).toBe('晨雾')
    expect(normalizeTemplateName('   ')).toBeNull()
    expect(normalizeTemplateName('x'.repeat(33))).toBeNull()
    expect(normalizeTemplateName(42)).toBeNull()
    expect(localizedSystemName(lightConfig.names, 'en', lightConfig.id)).toBe('Default')
    expect(localizedSystemName(lightConfig.names, 'fr-CA', lightConfig.id)).toBe('Par défaut')
    expect(localizedSystemName({ zh: '默认' }, 'ja', 'system.test')).toBe('默认')
  })
})
