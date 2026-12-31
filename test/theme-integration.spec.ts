// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { applyClientPlugin } from '../src/client/index.tsx'
import type { AccentClientContext } from '../src/client/index.tsx'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'
import { createThemeSource } from '../src/client/theme-source.ts'
import type { ThemeHost, ThemeStateLike } from '../src/client/theme-source.ts'
import {
  createTemplate,
  getStateSnapshot,
  resetStateForTesting,
  resolveTemplateSwitch,
  selectTemplate,
  setColor,
} from '../src/client/state.ts'

const templates = loadSystemCatalog(generatedCatalog)
const disposers: Array<() => void> = []

interface FakeThemeHost {
  readonly host: ThemeHost
  readonly requested: string[]
  externalSet(id: 'light' | 'dark' | 'system', scheme: 'light' | 'dark'): void
}

function fakeThemeHost(): FakeThemeHost {
  let snapshot: ThemeStateLike = { active: { colorScheme: 'light' }, preference: 'system' }
  const listeners = new Set<(snapshot: ThemeStateLike) => void>()
  const requested: string[] = []
  const emit = (next: ThemeStateLike): void => {
    snapshot = next
    for (const listener of [...listeners]) {
      listener(snapshot)
    }
  }
  return {
    host: {
      theme: {
        getTheme: () => snapshot,
        setTheme(id) {
          requested.push(id)
          emit({
            active: { colorScheme: id === 'dark' ? 'dark' : 'light' },
            preference: id,
          })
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
    externalSet(id, scheme) {
      emit({ active: { colorScheme: scheme }, preference: id })
    },
  }
}

function fakeClientContext(): AccentClientContext {
  return {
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
  }
}

describe('主题服务与插件状态集成', () => {
  beforeEach(() => {
    localStorage.clear()
    resetStateForTesting('light')
  })

  afterEach(() => {
    for (const dispose of disposers.splice(0)) {
      dispose()
    }
  })

  it('选择另一主题模板会经 DSH 主题服务切换，同主题不改偏好，DSH 外部切换丢弃草稿', () => {
    const fake = fakeThemeHost()
    applyClientPlugin(fakeClientContext(), createThemeSource(fake.host))
    expect(getStateSnapshot().activeScheme).toBe('light')

    const dark = createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    if (!dark.ok) {
      throw new Error('深色模板应创建成功')
    }
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().selection).toEqual({
      light: DEFAULT_TEMPLATE_IDS.light,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })

    setColor('heading', '#123456')
    expect(getStateSnapshot().dirty).toBe(true)
    expect(selectTemplate(dark.id)).toBe('confirm-required')
    expect(fake.requested).toEqual([])
    expect(resolveTemplateSwitch(dark.id, 'discard')).toBe(true)
    expect(fake.requested).toEqual(['dark'])
    expect(getStateSnapshot().activeScheme).toBe('dark')
    expect(getStateSnapshot().currentTemplateId).toBe(dark.id)
    expect(getStateSnapshot().selection.dark).toBe(dark.id)
    expect(getStateSnapshot().dirty).toBe(false)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading'))
      .toBe(getStateSnapshot().appliedColors.heading)
    expect(loadTemplateStorage(templates).state.selection.dark).toBe(dark.id)

    expect(selectTemplate(DEFAULT_TEMPLATE_IDS.dark)).toBe('applied')
    expect(fake.requested).toEqual(['dark'])
    expect(getStateSnapshot().activeScheme).toBe('dark')

    setColor('edit', '#abcdef')
    expect(getStateSnapshot().dirty).toBe(true)
    fake.externalSet('light', 'light')
    expect(fake.requested).toEqual(['dark'])
    expect(getStateSnapshot().activeScheme).toBe('light')
    expect(getStateSnapshot().dirty).toBe(false)
    expect(getStateSnapshot().colors.edit).toBe(getStateSnapshot().appliedColors.edit)
    expect(getStateSnapshot().appliedColors.edit).not.toBe('#abcdef')
    expect(loadTemplateStorage(templates).state.systemOverrides).toEqual({})
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-edit'))
      .toBe(getStateSnapshot().appliedColors.edit)
  })
})
