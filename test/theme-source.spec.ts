// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { createStaticThemeSource, createThemeSource } from '../src/client/theme-source.ts'
import type { ThemeHost, ThemeStateLike } from '../src/client/theme-source.ts'
import type { ResolvedScheme } from '../src/client/types.ts'

function themeHost(initial: ThemeStateLike): {
  readonly host: ThemeHost
  readonly requested: string[]
  set(snapshot: ThemeStateLike): void
  listenerCount(): number
} {
  let snapshot = initial
  const requested: string[] = []
  const listeners = new Set<(snapshot: ThemeStateLike) => void>()
  return {
    host: {
      theme: {
        getTheme: () => snapshot,
        setTheme(id) {
          requested.push(id)
        },
      },
      on(event, listener) {
        expect(event).toBe('theme/change')
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
    requested,
    set(next) {
      snapshot = next
      for (const listener of [...listeners]) {
        listener(snapshot)
      }
    },
    listenerCount: () => listeners.size,
  }
}

describe('DSH 最终主题来源适配', () => {
  it('只读取 active.colorScheme，不把偏好当作最终主题', () => {
    const mock = themeHost({ active: { colorScheme: 'dark' }, preference: 'system' })
    const source = createThemeSource(mock.host)
    expect(source.getScheme()).toBe('dark')
    mock.set({ active: { colorScheme: 'light' }, preference: 'light' })
    expect(source.getScheme()).toBe('light')
  })

  it('只在最终色彩方案变化时通知，重复事件不触发', () => {
    const mock = themeHost({ active: { colorScheme: 'light' }, preference: 'light' })
    const source = createThemeSource(mock.host)
    const seen: ResolvedScheme[] = []
    const unsubscribe = source.subscribe((scheme) => { seen.push(scheme) })
    mock.set({ active: { colorScheme: 'light' }, preference: 'dark' })
    expect(seen).toEqual([])
    mock.set({ active: { colorScheme: 'dark' }, preference: 'dark' })
    mock.set({ active: { colorScheme: 'dark' }, preference: 'system' })
    expect(seen).toEqual(['dark'])
    mock.set({ active: { colorScheme: 'light' }, preference: 'system' })
    expect(seen).toEqual(['dark', 'light'])
    unsubscribe()
  })

  it('setScheme 只通过 DSH 主题服务写入内置 light/dark 偏好', () => {
    const mock = themeHost({ active: { colorScheme: 'light' }, preference: 'system' })
    const source = createThemeSource(mock.host)
    source.setScheme('dark')
    source.setScheme('light')
    expect(mock.requested).toEqual(['dark', 'light'])
  })

  it('订阅与取消订阅同步到宿主事件监听，最后一个订阅取消后释放', () => {
    const mock = themeHost({ active: { colorScheme: 'light' }, preference: 'light' })
    const source = createThemeSource(mock.host)
    const first = source.subscribe(() => undefined)
    const second = source.subscribe(() => undefined)
    expect(mock.listenerCount()).toBe(1)
    first()
    expect(mock.listenerCount()).toBe(1)
    second()
    expect(mock.listenerCount()).toBe(0)
  })

  it('静态来源保持固定方案、不通知且切换为空操作', () => {
    const source = createStaticThemeSource('dark')
    expect(source.getScheme()).toBe('dark')
    source.setScheme('light')
    expect(source.getScheme()).toBe('dark')
    const off = source.subscribe(() => undefined)
    off()
    expect(source.getScheme()).toBe('dark')
  })
})
