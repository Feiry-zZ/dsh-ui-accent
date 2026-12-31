// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const originalDescriptors = new Map<string, PropertyDescriptor | undefined>()

function overrideGlobal(name: string, descriptor: PropertyDescriptor): void {
  if (!originalDescriptors.has(name)) {
    originalDescriptors.set(name, Reflect.getOwnPropertyDescriptor(globalThis, name))
  }
  Object.defineProperty(globalThis, name, { configurable: true, ...descriptor })
}

describe('状态模块导入副作用', () => {
  beforeEach(() => {
    originalDescriptors.clear()
  })

  afterEach(() => {
    for (const [name, descriptor] of originalDescriptors) {
      if (descriptor === undefined) {
        Reflect.deleteProperty(globalThis, name)
      } else {
        Object.defineProperty(globalThis, name, descriptor)
      }
    }
    vi.resetModules()
  })

  it('导入工厂不会读取浏览器存储、DOM 或启动定时器', async () => {
    const forbidden = vi.fn(() => {
      throw new Error('模块导入不应访问浏览器环境')
    })
    overrideGlobal('localStorage', { get: forbidden })
    overrideGlobal('document', { get: forbidden })
    overrideGlobal('window', { get: forbidden })
    vi.resetModules()

    await expect(import('../src/client/store/create-accent-store.ts'))
      .resolves.toHaveProperty('createAccentStore')
    expect(forbidden).not.toHaveBeenCalled()
  })
})
