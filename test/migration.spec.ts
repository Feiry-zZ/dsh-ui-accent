// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest'

import { loadColors } from '../src/client/colors.ts'

/**
 * 迁移自测：模拟用户已有一份 v1 扁平配色（含旧默认值），
 * 验证加载后旧默认被丢弃、用户自定义保留、并以 v3 信封重新落盘。
 */

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

describe('v1 → v3 配色迁移', () => {
  beforeEach(() => {
    localStorage.clear()
  })

  it('保留自定义颜色、丢弃旧默认并写回 v3', () => {
    localStorage.setItem(
      'dsh-accent.colors.v1',
      JSON.stringify({
        heading: '#123456',
        think: '#fb923c',
        skill: '#2dd4bf',
        other: '#c084fc',
      }),
    )

    const colors = loadColors()
    expect(colors.heading).toBe('#123456')
    expect(colors.think).toBeNull()
    expect(colors.skill).toBe('#fb923c')
    expect(colors.other).toBe('#ded7e5')

    const saved = localStorage.getItem('dsh-accent.colors.v3')
    expect(saved).not.toBeNull()
    const envelope: unknown = JSON.parse(saved ?? '')
    if (!isRecord(envelope) || !isRecord(envelope['colors'])) {
      throw new Error('v3 存储信封结构不正确')
    }
    expect(envelope['version']).toBe(3)
    expect(envelope['colors']['heading']).toBe('#123456')
    expect('skill' in envelope['colors']).toBe(false)
    expect('other' in envelope['colors']).toBe(false)
    expect(localStorage.getItem('dsh-accent.colors.v1')).toBeNull()
  })
})
