// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import {
  DEFAULT_TEMPLATE_ID,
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
  TemplateStorageEnvelopeV4,
} from '../src/client/types.ts'

const templates: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)
const defaultTemplate = templates.find(template => template.id === DEFAULT_TEMPLATE_ID)

function defaultLight(): ColorMap {
  if (defaultTemplate === undefined || defaultTemplate.body.theme !== 'follow') {
    throw new Error('测试目录缺少默认模板')
  }
  return defaultTemplate.body.palettes.light
}

function customTemplate(id: string, name: string, theme: CustomTemplateRecord['theme']): CustomTemplateRecord {
  return {
    id,
    name,
    theme,
    colors: { ...defaultLight(), heading: '#123456', think: null },
  }
}

function validState(): TemplateStorageEnvelopeV4 {
  return {
    version: 4,
    selection: { light: 'custom.one', dark: DEFAULT_TEMPLATE_ID },
    customTemplates: [customTemplate('custom.one', '晨雾', 'light')],
    systemOverrides: {
      [DEFAULT_TEMPLATE_ID]: {
        dark: { heading: '#000000', think: null },
      },
    },
    aliases: { [DEFAULT_TEMPLATE_ID]: '我的默认模板' },
  }
}

describe('v4 模板存储', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('合法信封可读、可写并保持显式 null 覆盖', () => {
    const state = validState()
    expect(parseTemplateStorage(JSON.parse(JSON.stringify(state)), templates)).toEqual(state)
    expect(saveTemplateStorage(state)).toBe(true)
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('v4')
    expect(loaded.state).toEqual(state)
    expect(Object.prototype.hasOwnProperty.call(
      loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark ?? {},
      'think',
    )).toBe(true)
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark?.think).toBeNull()
  })

  it('损坏条目被忽略，其余合法模板、有效选择与别名保留', () => {
    const base = validState()
    const raw = {
      ...base,
      selection: { light: 'custom.missing', dark: 'custom.dark' },
      customTemplates: [
        customTemplate('custom.dark', '深色方案', 'dark'),
        { ...customTemplate('custom.dark', '重复编号', 'dark'), name: '重复编号' },
        { ...customTemplate('custom.bad', '坏颜色', 'any'), colors: { ...defaultLight(), heading: 'red' } },
        { ...customTemplate('custom.dupname', '深色方案', 'any') },
        customTemplate('custom.any', '通用方案', 'any'),
      ],
      aliases: {
        [DEFAULT_TEMPLATE_ID]: '默认改名',
        'custom.dark': '自定义别名应被忽略',
        'system.unknown': '不存在',
      },
      systemOverrides: {
        ...base.systemOverrides,
        [DEFAULT_TEMPLATE_ID]: {
          light: { heading: null, bogus: '#ffffff' },
          dark: { other: '#123456' },
          single: { code: '#000000' },
        },
        'system.unknown': { single: { heading: '#000000' } },
      },
    }
    const parsed = parseTemplateStorage(raw, templates)
    expect(parsed).not.toBeNull()
    if (parsed === null) {
      throw new Error('应解析出有效状态')
    }
    expect(parsed.selection).toEqual({ light: DEFAULT_TEMPLATE_ID, dark: 'custom.dark' })
    expect(parsed.customTemplates.map(template => template.id)).toEqual(['custom.dark', 'custom.any'])
    expect(parsed.aliases).toEqual({ [DEFAULT_TEMPLATE_ID]: '默认改名' })
    expect(parsed.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toEqual({ heading: null })
    expect(parsed.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toEqual({ other: '#123456' })
    expect(parsed.systemOverrides[DEFAULT_TEMPLATE_ID]?.single).toBeUndefined()
    expect(parsed.systemOverrides['system.unknown']).toBeUndefined()
  })

  it('选择引用的模板不存在时不适用位置回落默认值', () => {
    const raw = { ...validState(), selection: { light: 'missing', dark: '#bad' } }
    const parsed = parseTemplateStorage(raw, templates)
    expect(parsed?.selection).toEqual({ light: DEFAULT_TEMPLATE_ID, dark: DEFAULT_TEMPLATE_ID })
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
    expect(loaded.state.selection).toEqual({ light: DEFAULT_TEMPLATE_ID, dark: DEFAULT_TEMPLATE_ID })
  })

  it('解析错误版本或空 v4 时不产生半初始化状态', () => {
    expect(parseTemplateStorage({ version: 3, colors: {} }, templates)).toBeNull()
    expect(parseTemplateStorage(null, templates)).toBeNull()
    localStorage.setItem(STORAGE_KEY, '{bad json')
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('invalid-v4')
    expect(loaded.state.customTemplates).toEqual([])
  })

  it('系统差异覆盖对未覆盖项沿用配置、显式 null 继续生效', () => {
    if (defaultTemplate === undefined || defaultTemplate.body.theme !== 'follow') {
      throw new Error('测试目录缺少默认模板')
    }
    const state = validState()
    const merged = mergePalette(
      defaultTemplate.body.palettes.dark,
      state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark,
    )
    expect(merged.heading).toBe('#000000')
    expect(merged.think).toBeNull()
    expect(merged.strong).toBe(defaultTemplate.body.palettes.dark.strong)
  })
})
