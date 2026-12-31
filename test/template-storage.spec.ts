// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import {
  DEFAULT_TEMPLATE_IDS,
  mergePalette,
} from '../src/client/template-domain.ts'
import {
  loadTemplateStorage,
  parseTemplateStorage,
  saveTemplateStorage,
} from '../src/client/template-storage.ts'
import type {
  ColorMap,
  CustomTemplateRecord,
  SystemTemplate,
  TemplateStorageEnvelopeV5,
} from '../src/client/types.ts'

const templates: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)
const lightTemplate = templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.light)
const darkTemplate = templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.dark)

function defaultLight(): ColorMap {
  if (lightTemplate === undefined) {
    throw new Error('测试目录缺少默认浅色模板')
  }
  return lightTemplate.colors
}

function customTemplate(
  id: string,
  name: string,
  theme: CustomTemplateRecord['theme'],
): CustomTemplateRecord {
  return {
    id,
    name,
    theme,
    colors: { ...defaultLight(), heading: '#123456', think: null },
  }
}

function validState(): TemplateStorageEnvelopeV5 {
  return {
    version: 5,
    selection: { light: 'custom.one', dark: DEFAULT_TEMPLATE_IDS.dark },
    customTemplates: [customTemplate('custom.one', '晨雾', 'light')],
    systemOverrides: {
      [DEFAULT_TEMPLATE_IDS.dark]: { heading: '#000000', think: null },
    },
    aliases: {},
  }
}

describe('v5 模板存储', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('合法信封可读、可写并保持显式 null 覆盖', () => {
    const state = validState()
    expect(parseTemplateStorage(JSON.parse(JSON.stringify(state)), templates)).toEqual(state)
    expect(saveTemplateStorage(state)).toBe(true)
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('v5')
    expect(loaded.state).toEqual(state)
    expect(Object.prototype.hasOwnProperty.call(
      loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark] ?? {},
      'think',
    )).toBe(true)
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]?.think).toBeNull()
  })

  it('损坏条目被忽略，其余合法模板与有效选择保留，默认模板别名被丢弃', () => {
    const base = validState()
    const raw = {
      ...base,
      selection: { light: 'custom.missing', dark: 'custom.dark' },
      customTemplates: [
        customTemplate('custom.dark', '深色方案', 'dark'),
        { ...customTemplate('custom.dark', '重复编号', 'dark'), name: '重复编号' },
        { ...customTemplate('custom.bad', '坏颜色', 'light'), colors: { ...defaultLight(), heading: 'red' } },
        customTemplate('custom.same-name-other-theme', '深色方案', 'light'),
        customTemplate('custom.dupname', '深色方案', 'dark'),
        { ...customTemplate('custom.any', '通用方案', 'light'), theme: 'any' },
      ],
      aliases: {
        [DEFAULT_TEMPLATE_IDS.light]: '默认改名',
        [DEFAULT_TEMPLATE_IDS.dark]: '默认改名',
        'custom.dark': '自定义别名应被忽略',
        'system.unknown': '不存在',
      },
      systemOverrides: {
        [DEFAULT_TEMPLATE_IDS.light]: { heading: null, bogus: '#ffffff' },
        [DEFAULT_TEMPLATE_IDS.dark]: { other: '#123456' },
        'system.unknown': { heading: '#000000' },
      },
    }
    const parsed = parseTemplateStorage(raw, templates)
    expect(parsed).not.toBeNull()
    if (parsed === null) {
      throw new Error('应解析出有效状态')
    }
    expect(parsed.selection).toEqual({
      light: DEFAULT_TEMPLATE_IDS.light,
      dark: 'custom.dark',
    })
    expect(parsed.customTemplates.map(template => template.id)).toEqual([
      'custom.dark',
      'custom.same-name-other-theme',
    ])
    expect(parsed.aliases).toEqual({})
    expect(parsed.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: null })
    expect(parsed.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ other: '#123456' })
    expect(parsed.systemOverrides['system.unknown']).toBeUndefined()
  })

  it('默认模板别名被忽略，其他系统模板的别名仍按同主题查重', () => {
    const extra: SystemTemplate = {
      id: 'system.extra-light',
      names: { zh: '额外浅色' },
      theme: 'light',
      colors: { ...defaultLight() },
    }
    const catalog = [...templates, extra]
    const raw = {
      ...validState(),
      selection: { light: DEFAULT_TEMPLATE_IDS.light, dark: DEFAULT_TEMPLATE_IDS.dark },
      aliases: {
        [DEFAULT_TEMPLATE_IDS.light]: '晨雾',
        [DEFAULT_TEMPLATE_IDS.dark]: '晨雾',
        [extra.id]: '专属名',
      },
    }
    const parsed = parseTemplateStorage(raw, catalog)
    expect(parsed?.aliases).toEqual({ [extra.id]: '专属名' })

    const conflict = parseTemplateStorage({
      ...raw,
      aliases: { [extra.id]: '晨雾' },
    }, catalog)
    expect(conflict?.aliases).toEqual({})
  })

  it('选择引用了主题不匹配或不存在的模板时回落到对应主题默认值', () => {
    const raw = {
      ...validState(),
      selection: { light: DEFAULT_TEMPLATE_IDS.dark, dark: 'missing' },
    }
    const parsed = parseTemplateStorage(raw, templates)
    expect(parsed?.selection).toEqual({
      light: DEFAULT_TEMPLATE_IDS.light,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })
  })

  it('存储读取与写入失败时安全降级', () => {
    saveTemplateStorage(validState())
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota')
    })
    expect(saveTemplateStorage(validState())).toBe(false)
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('disabled')
    })
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('default')
    expect(loaded.state.selection).toEqual(DEFAULT_TEMPLATE_IDS)
  })

  it('解析错误版本或损坏 v5 时不产生半初始化状态', () => {
    expect(parseTemplateStorage({ version: 4, colors: {} }, templates)).toBeNull()
    expect(parseTemplateStorage(null, templates)).toBeNull()
    localStorage.setItem(STORAGE_KEY, '{bad json')
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('invalid-v5')
    expect(loaded.state.customTemplates).toEqual([])
  })

  it('系统差异覆盖对未覆盖项沿用配置、显式 null 继续生效', () => {
    if (darkTemplate === undefined) {
      throw new Error('测试目录缺少默认深色模板')
    }
    const state = validState()
    const merged = mergePalette(
      darkTemplate.colors,
      state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark],
    )
    expect(merged.heading).toBe('#000000')
    expect(merged.think).toBeNull()
    expect(merged.strong).toBe(darkTemplate.colors.strong)
  })
})
