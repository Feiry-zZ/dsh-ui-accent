// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { sanitizeColor } from '../src/client/colors.ts'
import {
  applyDraft,
  beginDraft,
  cancelPreviewReveal,
  discardDraft,
  dirtyKeys,
  getColors,
  hasPending,
  previewColor,
  setColor,
  setPreviewScope,
} from '../src/client/state.ts'
import type { PreviewScope } from '../src/client/state.ts'

/**
 * 应用自测：模拟浏览器环境，验证拖动取色只写面板作用域、不写根元素与存储；
 * 用户点「应用」时才一次性写差异键并落盘；关闭面板丢弃未应用的 draft。
 */

interface StyleWrite {
  readonly name: string
  readonly value: string | null
}

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

describe('调度与暂存行为', () => {
  const rootWrites: StyleWrite[] = []
  const scopeWrites: StyleWrite[] = []
  let pendingFrame: FrameRequestCallback | null = null
  let frameCount = 0

  const scope: PreviewScope = {
    style: {
      setProperty(name, value) {
        scopeWrites.push({ name, value })
      },
      removeProperty(name) {
        scopeWrites.push({ name, value: null })
      },
    },
  }

  beforeEach(() => {
    localStorage.clear()
    rootWrites.length = 0
    scopeWrites.length = 0
    pendingFrame = null
    frameCount = 0

    vi.spyOn(document.documentElement.style, 'setProperty').mockImplementation((name, value) => {
      rootWrites.push({ name, value: value ?? null })
    })
    vi.spyOn(document.documentElement.style, 'removeProperty').mockImplementation((name) => {
      rootWrites.push({ name, value: null })
      return ''
    })

    const requestAnimationFrameStub = (callback: FrameRequestCallback): number => {
      frameCount += 1
      pendingFrame = callback
      return frameCount
    }
    const cancelAnimationFrameStub = (): void => {
      pendingFrame = null
    }
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: requestAnimationFrameStub,
    })
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      writable: true,
      value: cancelAnimationFrameStub,
    })
  })

  it('拖动只写面板作用域，应用一次写差异键并落盘，关闭丢弃 draft', () => {
    // 模块加载不应写根元素；根只由 apply() 或 applyDraft() 写入。
    expect(rootWrites).toHaveLength(0)

    // 面板挂载：从已应用配色开始编辑，并把 draft 变量限定在面板作用域。
    beginDraft()
    setPreviewScope(scope)
    rootWrites.length = 0
    scopeWrites.length = 0

    // 一次拖动内的连续取色：不写根、不落盘、不排第二个帧。
    setColor('bash', '#111111')
    setColor('bash', '#222222')
    setColor('bash', '#333333')
    expect(rootWrites).toHaveLength(0)
    expect(scopeWrites).toHaveLength(0)
    expect(frameCount).toBe(1)
    expect(localStorage.getItem('dsh-accent.colors.v3')).toBeNull()

    // 执行这一帧：面板作用域只写一次，值是最后一次取色。
    expect(pendingFrame).not.toBeNull()
    if (pendingFrame === null) {
      throw new Error('未排期动画帧')
    }
    pendingFrame(16)
    pendingFrame = null
    expect(rootWrites).toHaveLength(0)
    const bashScopeWrites = scopeWrites.filter(write => write.name === '--dsh-accent-bash')
    expect(bashScopeWrites).toHaveLength(1)
    expect(bashScopeWrites[0]?.value).toBe('#333333')
    expect(localStorage.getItem('dsh-accent.colors.v3')).toBeNull()

    // 差异键：只有 bash 未应用。
    expect(dirtyKeys()).toEqual(['bash'])
    expect(hasPending(getColors())).toBe(true)

    // 点「应用」：只写差异键一次，并落盘 delta-only。
    const appliedKeys = applyDraft()
    expect(appliedKeys).toEqual(['bash'])
    const rootBashWrites = rootWrites.filter(write => write.name === '--dsh-accent-bash')
    expect(rootBashWrites).toHaveLength(1)
    expect(rootBashWrites[0]?.value).toBe('#333333')

    const stored = localStorage.getItem('dsh-accent.colors.v3')
    expect(stored).not.toBeNull()
    const envelope: unknown = JSON.parse(stored ?? '')
    if (!isRecord(envelope) || !isRecord(envelope['colors'])) {
      throw new Error('v3 存储信封结构不正确')
    }
    expect(envelope['version']).toBe(3)
    expect(envelope['colors']['bash']).toBe('#333333')
    expect(envelope['colors']['other']).toBeUndefined()
    expect(dirtyKeys()).toHaveLength(0)
    expect(hasPending(getColors())).toBe(false)

    // 关闭面板：丢弃未应用的 draft，回到已应用配色。
    setColor('heading', '#123456')
    expect(dirtyKeys()).toHaveLength(1)
    discardDraft()
    expect(getColors().heading).toBe('#c084fc')
    expect(dirtyKeys()).toHaveLength(0)

    // 三位十六进制归一化为六位，色块与 draft 都不再见到 #abc。
    expect(sanitizeColor('#ABC')).toBe('#aabbcc')
    setColor('heading', '#ABC')
    expect(getColors().heading).toBe('#aabbcc')

    // 多项差异：应用时每个差异键最多写一次，且一次应用动作完成。
    beginDraft()
    rootWrites.length = 0
    setColor('heading', '#123456')
    setColor('edit', '#abcdef')
    const multiKeys = applyDraft()
    expect(multiKeys).toHaveLength(2)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-edit')).toHaveLength(1)

    // 非法颜色被忽略。
    const beforeInvalid = getColors().heading
    setColor('heading', 'red')
    expect(getColors().heading).toBe(beforeInvalid)

    expect(previewColor('think')).toBe('var(--dsh-accent-think, #adb2b8)')
    setPreviewScope(null)
    cancelPreviewReveal()
  })
})
