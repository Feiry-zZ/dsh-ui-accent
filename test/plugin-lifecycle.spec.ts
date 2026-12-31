// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ACCENT_KEYS, cssVarName } from '../src/client/colors.ts'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { applyClientPlugin } from '../src/client/plugin.tsx'
import type { AccentClientContext } from '../src/client/plugin.tsx'
import { createThemeSource } from '../src/client/theme-source.ts'
import type { ThemeHost, ThemeStateLike } from '../src/client/theme-source.ts'

interface PluginContextFixture {
  readonly ctx: AccentClientContext
  dispose(): void
}

const pendingCleanups: Array<() => void> = []
let originalRaf: PropertyDescriptor | undefined
let originalCancelRaf: PropertyDescriptor | undefined

function fakeClientContext(): PluginContextFixture {
  const disposers: Array<() => void> = []
  const fixture: PluginContextFixture = {
    ctx: {
      effect(execute) {
        disposers.push(execute())
        return undefined
      },
      locale: {
        register() {
          return () => {}
        },
        bind() {
          return key => key
        },
      },
      slots: {
        inject(_key, callback) {
          callback()
          return () => {}
        },
        register() {
          return () => {}
        },
      },
    },
    dispose() {
      for (const dispose of disposers.splice(0).reverse()) {
        dispose()
      }
    },
  }
  pendingCleanups.push(() => {
    fixture.dispose()
  })
  return fixture
}

function fakeThemeHost(): {
  readonly host: ThemeHost
  externalSet(scheme: 'light' | 'dark'): void
} {
  let snapshot: ThemeStateLike = { active: { colorScheme: 'light' }, preference: 'system' }
  const listeners = new Set<(snapshot: ThemeStateLike) => void>()
  return {
    host: {
      theme: {
        getTheme: () => snapshot,
        setTheme(id) {
          snapshot = { active: { colorScheme: id === 'dark' ? 'dark' : 'light' }, preference: id }
          for (const listener of [...listeners]) {
            listener(snapshot)
          }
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
    externalSet(scheme) {
      snapshot = { active: { colorScheme: scheme }, preference: 'system' }
      for (const listener of [...listeners]) {
        listener(snapshot)
      }
    },
  }
}

function cleanRoot(): void {
  const root = document.documentElement
  for (const key of ACCENT_KEYS) {
    root.style.removeProperty(cssVarName(key))
  }
  root.removeAttribute('data-dsh-accent')
  root.removeAttribute('data-dsh-accent-think')
  for (const style of document.head.querySelectorAll('style[data-plugin]')) {
    style.remove()
  }
}

describe('客户端插件生命周期', () => {
  beforeEach(() => {
    localStorage.clear()
    cleanRoot()
    pendingCleanups.length = 0
    originalRaf = Reflect.getOwnPropertyDescriptor(window, 'requestAnimationFrame')
    originalCancelRaf = Reflect.getOwnPropertyDescriptor(window, 'cancelAnimationFrame')
  })

  afterEach(() => {
    for (const cleanup of pendingCleanups.splice(0).reverse()) {
      cleanup()
    }
    vi.useRealTimers()
    if (originalRaf === undefined) {
      Reflect.deleteProperty(window, 'requestAnimationFrame')
    } else {
      Object.defineProperty(window, 'requestAnimationFrame', originalRaf)
    }
    if (originalCancelRaf === undefined) {
      Reflect.deleteProperty(window, 'cancelAnimationFrame')
    } else {
      Object.defineProperty(window, 'cancelAnimationFrame', originalCancelRaf)
    }
    cleanRoot()
  })

  it('停用后移除样式、根配色与状态属性，并保留持久化模板数据', () => {
    const context = fakeClientContext()
    const theme = fakeThemeHost()
    const store = applyClientPlugin(context.ctx, createThemeSource(theme.host))
    store.setColor('heading', '#123456')
    store.applyDraft()
    const saved = localStorage.getItem(STORAGE_KEY)
    expect(saved).not.toBeNull()
    expect(document.documentElement.getAttribute('data-dsh-accent')).toBe('on')
    expect(document.head.querySelectorAll('style[data-plugin]')).toHaveLength(1)

    context.dispose()
    expect(document.head.querySelectorAll('style[data-plugin]')).toHaveLength(0)
    expect(document.documentElement.hasAttribute('data-dsh-accent')).toBe(false)
    expect(document.documentElement.hasAttribute('data-dsh-accent-think')).toBe(false)
    for (const key of ACCENT_KEYS) {
      expect(document.documentElement.style.getPropertyValue(cssVarName(key))).toBe('')
    }
    expect(localStorage.getItem(STORAGE_KEY)).toBe(saved)
  })

  it('停用后取消挂起的预览定位与动画帧，并解除主题订阅', () => {
    vi.useFakeTimers()
    const queuedFrames = new Map<number, FrameRequestCallback>()
    let nextFrame = 1
    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: (callback: FrameRequestCallback): number => {
        const id = nextFrame++
        queuedFrames.set(id, callback)
        return id
      },
    })
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      writable: true,
      value: (id: number): void => {
        queuedFrames.delete(id)
      },
    })

    const context = fakeClientContext()
    const theme = fakeThemeHost()
    const store = applyClientPlugin(context.ctx, createThemeSource(theme.host))
    const notifications: unknown[] = []
    const previews: string[] = []
    store.subscribe((snapshot) => {
      notifications.push(snapshot)
    })
    store.subscribePreview((id) => {
      previews.push(id)
    })
    store.setColor('heading', '#123456')
    expect(queuedFrames.size).toBe(1)
    expect(vi.getTimerCount()).toBeGreaterThan(0)

    context.dispose()
    expect(queuedFrames.size).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    for (const callback of queuedFrames.values()) {
      callback(0)
    }
    vi.advanceTimersByTime(1000)
    store.setColor('edit', '#abcdef')
    theme.externalSet('dark')
    expect(notifications).toHaveLength(0)
    expect(previews).toHaveLength(0)
    expect(store.getSnapshot().activeScheme).toBe('light')
    expect(document.documentElement.hasAttribute('data-dsh-accent')).toBe(false)
  })

  it('再次激活从持久化状态恢复已应用配色，不继承上一次草稿', () => {
    const firstContext = fakeClientContext()
    const firstTheme = fakeThemeHost()
    const firstStore = applyClientPlugin(firstContext.ctx, createThemeSource(firstTheme.host))
    firstStore.setColor('heading', '#123456')
    firstStore.applyDraft()
    firstStore.setColor('edit', '#abcdef')
    expect(firstStore.getSnapshot().dirty).toBe(true)
    firstContext.dispose()

    const secondContext = fakeClientContext()
    const secondTheme = fakeThemeHost()
    const secondStore = applyClientPlugin(secondContext.ctx, createThemeSource(secondTheme.host))
    expect(secondStore.getSnapshot().activeScheme).toBe('light')
    expect(secondStore.getSnapshot().dirty).toBe(false)
    expect(secondStore.getSnapshot().colors.heading).toBe('#123456')
    expect(secondStore.getSnapshot().colors.edit).not.toBe('#abcdef')
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    expect(document.head.querySelectorAll('style[data-plugin]')).toHaveLength(1)

    secondContext.dispose()
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading')).toBe('')
  })
})
