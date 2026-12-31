// @vitest-environment node
import { describe, expect, it } from 'vitest'

import { defaultPalette } from '../src/client/store/helpers.ts'
import type { PreviewScope } from '../src/client/store/types.ts'
import { SYSTEM_TEMPLATES } from '../src/client/system-templates.ts'
import { createMemoryStoreFixture } from './helpers/memory-ports.ts'

const lightPalette = defaultPalette(SYSTEM_TEMPLATES, 'light')

describe('插件作用域状态实例', () => {
  it('两个实例的草稿、订阅与持久化互不串扰', () => {
    const first = createMemoryStoreFixture()
    const second = createMemoryStoreFixture()
    const firstNotifications = first.store.subscribe(() => {
      // 仅用于确认首次实例的变更不会通知第二次实例。
    })
    const secondSnapshots: unknown[] = []
    second.store.subscribe((snapshot) => {
      secondSnapshots.push(snapshot)
    })

    first.store.setColor('heading', '#123456')
    first.visual.flushFrame()
    expect(first.store.getSnapshot().dirty).toBe(true)
    expect(second.store.getSnapshot().dirty).toBe(false)
    expect(second.store.getColors().heading).toBe(lightPalette.heading)
    expect(secondSnapshots).toHaveLength(0)

    expect(first.store.applyDraft()).toEqual(['heading'])
    expect(first.storage.state.systemOverrides).not.toEqual({})
    expect(second.storage.state.systemOverrides).toEqual({})
    expect(second.store.getAppliedColors().heading).toBe(lightPalette.heading)
    firstNotifications()
  })

  it('保存失败时不抛出且保留本次动作的内存结果', () => {
    const fixture = createMemoryStoreFixture()
    fixture.storage.failSaves = true
    fixture.store.setColor('heading', '#123456')
    fixture.visual.flushFrame()

    expect(fixture.store.applyDraft()).toEqual(['heading'])
    expect(fixture.store.getSnapshot().dirty).toBe(false)
    expect(fixture.store.getColors().heading).toBe('#123456')
    expect(fixture.storage.saves).toBe(1)
    expect(fixture.storage.state.systemOverrides).toEqual({})
  })

  it('释放先取消挂起工作、解除订阅并清理根输出，且可重复调用', () => {
    const fixture = createMemoryStoreFixture()
    const stateNotifications: unknown[] = []
    const previewNotifications: string[] = []
    fixture.store.subscribe((snapshot) => {
      stateNotifications.push(snapshot)
    })
    fixture.store.subscribePreview((id) => {
      previewNotifications.push(id)
    })
    const scope: PreviewScope = {
      style: {
        setProperty() {
          // 测试只需要验证视觉端口收到的写入次数，不实际访问 DOM。
        },
        removeProperty() {
          // 测试只需要验证视觉端口收到的写入次数，不实际访问 DOM。
        },
      },
    }
    fixture.store.setPreviewScope(scope)
    fixture.store.setColor('heading', '#123456')
    expect(fixture.visual.pendingFrames).toBe(1)
    expect(fixture.visual.pendingTimeouts).toBe(1)
    const rootWrites = fixture.root.applies.length
    const saves = fixture.storage.saves
    const stored = fixture.storage.state

    fixture.store.dispose()
    fixture.store.dispose()
    expect(fixture.root.disposeCount).toBe(1)
    expect(fixture.visual.pendingFrames).toBe(0)
    expect(fixture.visual.pendingTimeouts).toBe(0)

    fixture.store.setColor('edit', '#abcdef')
    fixture.store.syncResolvedScheme('dark')
    fixture.store.beginDraft()
    expect(fixture.store.applyDraft()).toEqual([])
    expect(fixture.root.applies.length).toBe(rootWrites)
    expect(fixture.storage.saves).toBe(saves)
    expect(fixture.storage.state).toBe(stored)
    expect(stateNotifications).toHaveLength(0)
    expect(previewNotifications).toHaveLength(0)
  })

  it('释放一个实例不影响另一个实例继续工作', () => {
    const first = createMemoryStoreFixture()
    const second = createMemoryStoreFixture()
    first.store.dispose()
    second.store.setColor('heading', '#654321')
    second.visual.flushFrame()

    expect(second.root.disposeCount).toBe(0)
    expect(second.store.getSnapshot().dirty).toBe(true)
    expect(second.store.applyDraft()).toEqual(['heading'])
    expect(second.storage.saves).toBeGreaterThanOrEqual(1)
  })
})
