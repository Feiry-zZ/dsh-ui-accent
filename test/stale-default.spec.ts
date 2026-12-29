// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { loadColors } from '../src/client/colors.ts'

/**
 * 默认色升级自测：模拟用户已有 v2 存储（整张表落盘，含旧默认的其他工具紫），
 * 验证“没改过的分类跟随新默认、真正改过的分类原样保留”，并落到 v3 存储。
 */

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

describe('默认色升级（v2 → v3）', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('保留自定义颜色并让未改动分类跟随新默认', () => {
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

    const colors = loadColors()
    expect(colors.other).toBe('#ded7e5')
    expect(colors.bash).toBe('#16457e')
    expect(colors.think).toBeNull()
    expect(colors.inlineCode).toBeNull()

    const saved = localStorage.getItem('dsh-accent.colors.v3')
    expect(saved).not.toBeNull()
    const envelope: unknown = JSON.parse(saved ?? '')
    if (!isRecord(envelope) || !isRecord(envelope['colors'])) {
      throw new Error('v3 存储信封结构不正确')
    }
    expect(envelope['version']).toBe(3)
    expect(envelope['colors']['bash']).toBe('#16457e')
    expect('other' in envelope['colors']).toBe(false)
    expect('heading' in envelope['colors']).toBe(false)
    expect(localStorage.getItem('dsh-accent.colors.v2')).toBeNull()
  })
})
