// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { sanitizeColor } from '../src/client/colors.ts'
import { STORAGE_KEY } from '../src/client/constants.ts'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'
import {
  applyDraft,
  beginDraft,
  cancelPreviewReveal,
  discardDraft,
  dirtyKeys,
  getColors,
  getStateSnapshot,
  hasPending,
  previewColor,
  resetStateForTesting,
  setColor,
  setInitialScheme,
  setPreviewScope,
  syncResolvedScheme,
} from './helpers/state-test-store.ts'
import type { PreviewScope } from '../src/client/store/types.ts'

interface StyleWrite {
  readonly name: string
  readonly value: string | null
}

const templates = loadSystemCatalog(generatedCatalog)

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

    Object.defineProperty(window, 'requestAnimationFrame', {
      configurable: true,
      writable: true,
      value: (callback: FrameRequestCallback): number => {
        frameCount += 1
        pendingFrame = callback
        return frameCount
      },
    })
    Object.defineProperty(window, 'cancelAnimationFrame', {
      configurable: true,
      writable: true,
      value: (): void => {
        pendingFrame = null
      },
    })
  })

  it('拖动只写面板作用域，应用一次写差异键并写回当前系统模板，关闭丢弃草稿', () => {
    resetStateForTesting('light')
    setInitialScheme('light')
    rootWrites.length = 0
    beginDraft()
    setPreviewScope(scope)
    rootWrites.length = 0
    scopeWrites.length = 0

    setColor('bash', '#111111')
    setColor('bash', '#222222')
    setColor('bash', '#333333')
    expect(rootWrites).toHaveLength(0)
    expect(scopeWrites).toHaveLength(0)
    expect(frameCount).toBe(1)
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    expect(pendingFrame).not.toBeNull()
    if (pendingFrame === null) {
      throw new Error('未排期动画帧')
    }
    pendingFrame(16)
    expect(rootWrites).toHaveLength(0)
    const bashScopeWrites = scopeWrites.filter(write => write.name === '--dsh-accent-bash')
    expect(bashScopeWrites).toEqual([{ name: '--dsh-accent-bash', value: '#333333' }])
    expect(localStorage.getItem(STORAGE_KEY)).toBeNull()

    expect(dirtyKeys()).toEqual(['bash'])
    expect(hasPending(getColors())).toBe(true)
    expect(applyDraft()).toEqual(['bash'])
    expect(rootWrites.filter(write => write.name === '--dsh-accent-bash')).toEqual([
      { name: '--dsh-accent-bash', value: '#333333' },
    ])
    const stored = localStorage.getItem(STORAGE_KEY)
    expect(stored).not.toBeNull()
    const state = loadTemplateStorage(templates).state
    expect(state.customTemplates).toEqual([])
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ bash: '#333333' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.dark]).toBeUndefined()
    expect(dirtyKeys()).toEqual([])
    expect(hasPending(getColors())).toBe(false)

    setColor('heading', '#123456')
    expect(dirtyKeys()).toEqual(['heading'])
    discardDraft()
    expect(getColors().heading).toBe('#7c3aed')
    expect(dirtyKeys()).toEqual([])

    expect(sanitizeColor('#ABC')).toBe('#aabbcc')
    setColor('heading', '#ABC')
    expect(getColors().heading).toBe('#aabbcc')

    rootWrites.length = 0
    beginDraft()
    setColor('heading', '#123456')
    setColor('edit', '#abcdef')
    const multiKeys = applyDraft()
    expect(multiKeys).toHaveLength(2)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-heading')).toHaveLength(1)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-edit')).toHaveLength(1)

    const beforeInvalid = getColors().heading
    setColor('heading', 'red')
    expect(getColors().heading).toBe(beforeInvalid)

    expect(previewColor('think')).toBe('var(--dsh-accent-think, var(--dsh-accent-preview-think))')
    setPreviewScope(null)
    cancelPreviewReveal()
  })

  it('DSH 主题变化会丢弃草稿，并在一次转换中批量写入新主题的已应用配色', () => {
    resetStateForTesting('light')
    setInitialScheme('light')
    beginDraft()
    setPreviewScope(scope)
    rootWrites.length = 0
    setColor('heading', '#123456')
    applyDraft()
    rootWrites.length = 0
    setColor('edit', '#abcdef')
    expect(dirtyKeys()).toEqual(['edit'])

    syncResolvedScheme('dark')

    expect(getStateSnapshot().activeScheme).toBe('dark')
    expect(getStateSnapshot().dirty).toBe(false)
    expect(getStateSnapshot().colors.edit).not.toBe('#abcdef')
    expect(getColors().edit).toBe(getStateSnapshot().appliedColors.edit)
    const state = loadTemplateStorage(templates).state
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]).toEqual({ heading: '#123456' })
    expect(state.systemOverrides[DEFAULT_TEMPLATE_IDS.light]?.edit).toBeUndefined()
    const writesByKey = new Map<string, number>()
    for (const write of rootWrites) {
      writesByKey.set(write.name, (writesByKey.get(write.name) ?? 0) + 1)
    }
    expect([...writesByKey.values()].every(count => count === 1)).toBe(true)
    expect(writesByKey.get('--dsh-accent-heading')).toBe(1)
    expect(writesByKey.get('--dsh-accent-edit')).toBe(1)
    expect(rootWrites.filter(write => write.name === '--dsh-accent-edit')).toEqual([
      { name: '--dsh-accent-edit', value: getStateSnapshot().appliedColors.edit },
    ])
    expect(rootWrites.some(write => write.name === '--dsh-accent-edit' && write.value === '#abcdef')).toBe(false)
    setPreviewScope(null)
    cancelPreviewReveal()
  })
})
