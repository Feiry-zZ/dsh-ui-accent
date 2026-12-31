// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_ID } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'

const templates = loadSystemCatalog(generatedCatalog)

/**
 * 迁移自测：旧 v1/v2/v3 颜色只进入默认系统模板的深色差异，不自动生成自定义模板，
 * 且 v3 保留为只读回滚备份；损坏的 v4 不回退再次迁移旧颜色。
 */
describe('旧颜色存储迁移到 v4 模板', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('v1 扁平配色中的旧默认被剔除，自定义保留为深色差异', () => {
    const legacy = JSON.stringify({
      heading: '#123456',
      think: '#fb923c',
      skill: '#2dd4bf',
      other: '#c084fc',
    })
    localStorage.setItem('dsh-accent.colors.v1', legacy)

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated')
    expect(loaded.state.customTemplates).toEqual([])
    expect(loaded.state.selection).toEqual({ light: DEFAULT_TEMPLATE_ID, dark: DEFAULT_TEMPLATE_ID })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toEqual({ heading: '#123456' })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    expect(localStorage.getItem('dsh-accent.colors.v1')).toBe(legacy)
  })

  it('v3 深色自定义成为默认模板深色覆盖，v3 作为回滚备份保留', () => {
    const backup = JSON.stringify({
      version: 3,
      colors: { heading: '#123456', other: '#ded7e5' },
    })
    localStorage.setItem('dsh-accent.colors.v3', backup)

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated')
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark).toEqual({ heading: '#123456' })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.light).toBeUndefined()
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

  it('损坏的 v4 不会回退重新迁移旧 v3', () => {
    localStorage.setItem(STORAGE_KEY, '{not-json')
    localStorage.setItem(
      'dsh-accent.colors.v3',
      JSON.stringify({ version: 3, colors: { heading: '#123456' } }),
    )
    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('invalid-v4')
    expect(loaded.state.systemOverrides).toEqual({})
    expect(localStorage.getItem('dsh-accent.colors.v3')).not.toBeNull()
  })

  it('旧 cuaSource 被忽略，code 自定义仍迁入深色覆盖', () => {
    localStorage.setItem(
      'dsh-accent.colors.v3',
      JSON.stringify({ version: 3, colors: { code: '#112233', cuaSource: '#445566' } }),
    )
    const loaded = loadTemplateStorage(templates)
    const dark = loaded.state.systemOverrides[DEFAULT_TEMPLATE_ID]?.dark ?? {}
    expect(dark.code).toBe('#112233')
    expect('cuaSource' in dark).toBe(false)
  })
})
