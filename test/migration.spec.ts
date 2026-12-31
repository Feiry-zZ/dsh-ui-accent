// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { LEGACY_V4_STORAGE_KEY, STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'

const templates = loadSystemCatalog(generatedCatalog)
const lightTemplate = templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.light)
const darkTemplate = templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.dark)

function templateColors(id: 'light' | 'dark'): Record<string, string | null> {
  const template = id === 'light' ? lightTemplate : darkTemplate
  if (template === undefined) {
    throw new Error(`缺少默认${id}模板`)
  }
  return { ...template.colors }
}

function v4Envelope(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    version: 4,
    selection: { light: 'system.default', dark: 'system.default' },
    customTemplates: [],
    systemOverrides: {},
    aliases: {},
    ...overrides,
  }
}

/**
 * 迁移自测：旧 v1/v2/v3 颜色只进入默认深色模板的差异，不自动生成自定义模板；
 * v4 的默认模板与通用自定义模板被无损拆分；旧数据保留为只读备份。
 */
describe('旧版存储迁移到 v5 模板', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('v1 扁平配色中的旧默认被剔除，自定义保留为默认深色模板差异', () => {
    const legacy = JSON.stringify({
      heading: '#123456',
      think: '#fb923c',
      skill: '#2dd4bf',
      other: '#c084fc',
    })
    localStorage.setItem('dsh-accent.colors.v1', legacy)

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated-legacy')
    expect(loaded.state.customTemplates).toEqual([])
    expect(loaded.state.selection).toEqual(DEFAULT_TEMPLATE_IDS)
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ heading: '#123456' })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    expect(localStorage.getItem('dsh-accent.colors.v1')).toBe(legacy)
  })

  it('v3 深色自定义成为默认深色模板覆盖，v3 作为回滚备份保留', () => {
    const backup = JSON.stringify({
      version: 3,
      colors: { heading: '#123456', other: '#ded7e5' },
    })
    localStorage.setItem('dsh-accent.colors.v3', backup)

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated-legacy')
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ heading: '#123456' })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toBeUndefined()
    expect(loaded.state.customTemplates).toEqual([])
    expect(localStorage.getItem('dsh-accent.colors.v3')).toBe(backup)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('旧 v3 没有自定义差异时不写入默认值快照', () => {
    localStorage.setItem('dsh-accent.colors.v3', JSON.stringify({ version: 3, colors: {} }))
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('default')
    expect(loaded.state.systemOverrides).toEqual({})
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
  })

  it('损坏的 v5 不会回退重新迁移 v4 或旧 v3', () => {
    localStorage.setItem(STORAGE_KEY, '{not-json')
    localStorage.setItem(LEGACY_V4_STORAGE_KEY, JSON.stringify(v4Envelope()))
    localStorage.setItem(
      'dsh-accent.colors.v3',
      JSON.stringify({ version: 3, colors: { heading: '#123456' } }),
    )
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('invalid-v5')
    expect(loaded.state.systemOverrides).toEqual({})
    expect(localStorage.getItem('dsh-accent.colors.v3')).not.toBeNull()
  })

  it('损坏的 v4 不回退迁移旧颜色', () => {
    localStorage.setItem(LEGACY_V4_STORAGE_KEY, '{not-json')
    localStorage.setItem(
      'dsh-accent.colors.v3',
      JSON.stringify({ version: 3, colors: { heading: '#123456' } }),
    )
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('invalid-v4')
    expect(loaded.state.systemOverrides).toEqual({})
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()
    expect(localStorage.getItem('dsh-accent.colors.v3')).not.toBeNull()
  })

  it('旧 cuaSource 被忽略，code 自定义仍迁入默认深色模板覆盖', () => {
    localStorage.setItem(
      'dsh-accent.colors.v3',
      JSON.stringify({ version: 3, colors: { code: '#112233', cuaSource: '#445566' } }),
    )
    const loaded = loadTemplateStorage(templates)
    const dark = loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark] ?? {}
    expect(dark.code).toBe('#112233')
    expect('cuaSource' in dark).toBe(false)
  })

  it('v4 默认模板拆为两个默认模板并映射覆盖，旧默认别名被丢弃，旧 v4 保留', () => {
    const v4 = v4Envelope({
      systemOverrides: {
        'system.default': {
          light: { heading: '#111111', inlineCode: null },
          dark: { other: '#222222' },
          single: { code: '#333333' },
        },
        'system.unknown': { single: { heading: '#444444' } },
      },
      aliases: { 'system.default': '我的默认模板', 'system.unknown': '不应保留' },
    })
    const backup = JSON.stringify(v4)
    localStorage.setItem(LEGACY_V4_STORAGE_KEY, backup)

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated-v4')
    expect(loaded.state.version).toBe(5)
    expect(loaded.state.selection).toEqual(DEFAULT_TEMPLATE_IDS)
    expect(loaded.state.systemOverrides).toEqual({
      [DEFAULT_TEMPLATE_IDS.light]: { heading: '#111111', inlineCode: null },
      [DEFAULT_TEMPLATE_IDS.dark]: { other: '#222222' },
    })
    expect(loaded.state.aliases).toEqual({})
    expect(localStorage.getItem(LEGACY_V4_STORAGE_KEY)).toBe(backup)
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
  })

  it('v4 通用自定义模板复制成浅深两个独立模板并映射选择，派生 ID 避开已有模板', () => {
    const v4 = v4Envelope({
      selection: { light: 'custom.any', dark: 'custom.any' },
      customTemplates: [
        {
          id: 'custom.any',
          name: '通用方案',
          theme: 'any',
          colors: templateColors('dark'),
        },
        {
          id: 'custom.any-dark',
          name: '已有深色模板',
          theme: 'dark',
          colors: templateColors('dark'),
        },
        {
          id: 'custom.light-only',
          name: '浅色模板',
          theme: 'light',
          colors: templateColors('light'),
        },
      ],
      systemOverrides: {
        'system.default': {
          dark: { heading: '#000000' },
        },
      },
    })
    localStorage.setItem(LEGACY_V4_STORAGE_KEY, JSON.stringify(v4))

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated-v4')
    const byId = new Map(loaded.state.customTemplates.map(template => [template.id, template]))
    expect(byId.get('custom.any-light')).toMatchObject({ name: '通用方案', theme: 'light' })
    expect(byId.get('custom.any-dark-2')).toMatchObject({ name: '通用方案', theme: 'dark' })
    expect(byId.get('custom.any-dark')?.name).toBe('已有深色模板')
    expect(byId.get('custom.light-only')?.theme).toBe('light')
    expect(byId.get('custom.any-light')?.colors).toEqual(templateColors('dark'))
    expect(byId.get('custom.any-dark-2')?.colors).toEqual(templateColors('dark'))
    expect(loaded.state.selection).toEqual({
      light: 'custom.any-light',
      dark: 'custom.any-dark-2',
    })
    expect(loaded.state.systemOverrides).toEqual({
      [DEFAULT_TEMPLATE_IDS.dark]: { heading: '#000000' },
    })
  })

  it('v4 迁移忽略损坏的自定义模板并回退失效选择', () => {
    const v4 = v4Envelope({
      selection: { light: 'custom.any', dark: 'custom.missing' },
      customTemplates: [
        { id: 'custom.bad', name: '坏颜色', theme: 'any', colors: { heading: 'red' } },
        {
          id: 'custom.any',
          name: '可用通用模板',
          theme: 'any',
          colors: templateColors('light'),
        },
      ],
    })
    localStorage.setItem(LEGACY_V4_STORAGE_KEY, JSON.stringify(v4))
    const loaded = loadTemplateStorage(templates)
    expect(loaded.state.customTemplates.map(template => template.id)).toEqual([
      'custom.any-light',
      'custom.any-dark',
    ])
    expect(loaded.state.selection).toEqual({
      light: 'custom.any-light',
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })
  })
})
