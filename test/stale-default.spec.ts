// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'

const templates = loadSystemCatalog(generatedCatalog)

/**
 * 默认色升级自测：模拟旧 v2 整表落盘，未改动分类跟随新配置，
 * 旧“其他工具”紫色不被当成用户自定义。
 */
describe('默认色升级（v2 → v5 迁移）', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('保留真正自定义，丢弃旧默认，差异进入默认深色模板', () => {
    localStorage.setItem(
      'dsh-accent.colors.v2',
      JSON.stringify({
        version: 2,
        colors: {
          heading: '#c084fc',
          strong: '#f472b6',
          inlineCode: null,
          think: null,
          question: '#f87171',
          bash: '#16457e',
          edit: '#fbbf24',
          write: '#34d399',
          read: '#a5b4fc',
          search: '#38bdf8',
          code: '#a3e635',
          todo: '#e879f9',
          skill: '#fb923c',
          plugin: '#818cf8',
          other: '#c084fc',
        },
      }),
    )

    const loaded = loadTemplateStorage(templates)
    expect(loaded.origin).toBe('migrated-legacy')
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toEqual({ bash: '#16457e' })
    expect(loaded.state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toBeUndefined()
    expect(localStorage.getItem(STORAGE_KEY)).not.toBeNull()
    expect(localStorage.getItem('dsh-accent.colors.v2')).not.toBeNull()
  })
})
