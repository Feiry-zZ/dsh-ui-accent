// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createBrowserRootSurface } from '../src/client/adapters/browser-root.ts'
import { createBrowserVisualEffects } from '../src/client/adapters/browser-visual.ts'
import { ACCENT_KEYS, cssVarName } from '../src/client/colors.ts'
import { defaultPalette } from '../src/client/store/helpers.ts'
import type { PreviewScope } from '../src/client/store/types.ts'
import { SYSTEM_TEMPLATES } from '../src/client/system-templates.ts'

const root = document.documentElement

function clearRoot(): void {
  for (const key of ACCENT_KEYS) {
    root.style.removeProperty(cssVarName(key))
  }
  root.style.removeProperty('--dsh-accent-foreign')
  root.removeAttribute('data-dsh-accent')
  root.removeAttribute('data-dsh-accent-think')
  root.removeAttribute('data-foreign')
}

describe('浏览器副作用适配器', () => {
  beforeEach(clearRoot)

  afterEach(() => {
    clearRoot()
    vi.useRealTimers()
  })

  it('页面根写入器在释放后只撤销本实例写入的变量与状态属性', () => {
    root.style.setProperty('--dsh-accent-foreign', '#010203')
    root.setAttribute('data-foreign', 'keep')
    const base = defaultPalette(SYSTEM_TEMPLATES, 'light')
    const surface = createBrowserRootSurface()

    surface.apply({ ...base, heading: '#123456', think: '#abcdef' }, true)
    expect(root.style.getPropertyValue('--dsh-accent-heading')).toBe('#123456')
    expect(root.style.getPropertyValue('--dsh-accent-inline-code')).toBe('')
    expect(root.getAttribute('data-dsh-accent')).toBe('on')
    expect(root.hasAttribute('data-dsh-accent-think')).toBe(true)

    surface.dispose()
    surface.dispose()
    expect(root.style.getPropertyValue('--dsh-accent-heading')).toBe('')
    expect(root.style.getPropertyValue('--dsh-accent-edit')).toBe('')
    expect(root.hasAttribute('data-dsh-accent')).toBe(false)
    expect(root.hasAttribute('data-dsh-accent-think')).toBe(false)
    expect(root.style.getPropertyValue('--dsh-accent-foreign')).toBe('#010203')
    expect(root.getAttribute('data-foreign')).toBe('keep')
  })

  it('视觉适配器只写传入作用域，并可取消尚未执行的延迟任务', () => {
    vi.useFakeTimers()
    const visual = createBrowserVisualEffects()
    const writes: Array<{ readonly name: string; readonly value: string | null }> = []
    const scope: PreviewScope = {
      style: {
        setProperty(name, value) {
          writes.push({ name, value })
        },
        removeProperty(name) {
          writes.push({ name, value: null })
        },
      },
    }
    const colors = { ...defaultPalette(SYSTEM_TEMPLATES, 'light'), heading: '#123456', inlineCode: null }
    visual.applyScope(scope, colors, ['heading', 'inlineCode'])
    expect(writes).toEqual([
      { name: '--dsh-accent-heading', value: '#123456' },
      { name: '--dsh-accent-inline-code', value: null },
    ])

    const run = vi.fn()
    const cancel = visual.requestTimeout(run, 20)
    cancel()
    vi.advanceTimersByTime(50)
    expect(run).not.toHaveBeenCalled()
  })
})
