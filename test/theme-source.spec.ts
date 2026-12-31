// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { createStaticThemeSource, createThemeSource } from '../src/client/theme-source.ts'
import type { ThemeHost, ThemeStateLike, ThemeView } from '../src/client/theme-source.ts'

function themeHost(initial: ThemeStateLike): {
  readonly host: ThemeHost
  set(snapshot: ThemeStateLike): void
  listenerCount(): number
} {
  let snapshot = initial
  const listeners = new Set<(snapshot: ThemeStateLike) => void>()
  return {
    host: {
      theme: {
        getTheme: () => snapshot,
      },
      on(event, listener) {
        expect(event).toBe('theme/change')
        listeners.add(listener)
        return () => {
          listeners.delete(listener)
        }
      },
    },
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
  it('只读取 active.colorScheme，并附带是否跟随系统标记', () => {
    const mock = themeHost({ active: { colorScheme: 'dark' }, preference: 'system' })
    const source = createThemeSource(mock.host)
    expect(source.getView()).toEqual({ scheme: 'dark', followsSystem: true })
    mock.set({ active: { colorScheme: 'light' }, preference: 'light' })
    expect(source.getView()).toEqual({ scheme: 'light', followsSystem: false })
  })

  it('只在最终主题视图变化时通知，重复事件不触发', () => {
    const mock = themeHost({ active: { colorScheme: 'light' }, preference: 'light' })
    const source = createThemeSource(mock.host)
    const seen: ThemeView[] = []
    const unsubscribe = source.subscribe((view) => { seen.push(view) })
    mock.set({ active: { colorScheme: 'light' }, preference: 'light' })
    expect(seen).toEqual([])
    mock.set({ active: { colorScheme: 'dark' }, preference: 'dark' })
    mock.set({ active: { colorScheme: 'dark' }, preference: 'dark' })
    expect(seen).toEqual([{ scheme: 'dark', followsSystem: false }])
    // 方案不变但来源从固定变为跟随系统，需要通知界面更新来源提示。
    mock.set({ active: { colorScheme: 'dark' }, preference: 'system' })
    expect(seen[1]).toEqual({ scheme: 'dark', followsSystem: true })
    unsubscribe()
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

  it('静态来源保持固定视图且订阅不产生副作用', () => {
    const source = createStaticThemeSource('dark', true)
    expect(source.getView()).toEqual({ scheme: 'dark', followsSystem: true })
    const off = source.subscribe(() => undefined)
    off()
    expect(source.getView().scheme).toBe('dark')
  })
})
