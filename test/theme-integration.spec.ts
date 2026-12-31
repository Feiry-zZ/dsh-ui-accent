// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'

import generatedCatalog from '../src/client/generated/system-templates.json'
import { applyClientPlugin } from '../src/client/plugin.tsx'
import type { AccentClientContext } from '../src/client/plugin.tsx'
import { loadSystemCatalog } from '../src/client/template-config.ts'
import { DEFAULT_TEMPLATE_IDS } from '../src/client/template-domain.ts'
import { loadTemplateStorage } from '../src/client/template-storage.ts'
import { createThemeSource } from '../src/client/theme-source.ts'
import type { ThemeHost, ThemeStateLike } from '../src/client/theme-source.ts'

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

function fakeClientContext(targetDisposers: Array<() => void> = disposers): AccentClientContext {
  return {
    effect(execute) {
      targetDisposers.push(execute())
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
  })

  afterEach(() => {
    for (const dispose of disposers.splice(0)) {
      dispose()
    }
  })

  it('选择另一主题模板会经 DSH 主题服务切换，同主题不改偏好，DSH 外部切换丢弃草稿', () => {
    const fake = fakeThemeHost()
    const store = applyClientPlugin(fakeClientContext(), createThemeSource(fake.host))
    expect(store.getSnapshot().activeScheme).toBe('light')

    const dark = store.createTemplate({ name: '夜间', theme: 'dark' }, 'zh')
    if (!dark.ok) {
      throw new Error('深色模板应创建成功')
    }
    expect(store.getSnapshot().activeScheme).toBe('light')
    expect(store.getSnapshot().selection).toEqual({
      light: DEFAULT_TEMPLATE_IDS.light,
      dark: DEFAULT_TEMPLATE_IDS.dark,
    })

    store.setColor('heading', '#123456')
    expect(store.getSnapshot().dirty).toBe(true)
    expect(store.selectTemplate(dark.id)).toBe('confirm-required')
    expect(fake.requested).toEqual([])
    expect(store.resolveTemplateSwitch(dark.id, 'discard')).toBe(true)
    expect(fake.requested).toEqual(['dark'])
    expect(store.getSnapshot().activeScheme).toBe('dark')
    expect(store.getSnapshot().currentTemplateId).toBe(dark.id)
    expect(store.getSnapshot().selection.dark).toBe(dark.id)
    expect(store.getSnapshot().dirty).toBe(false)
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-heading'))
      .toBe(store.getSnapshot().appliedColors.heading)
    expect(loadTemplateStorage(templates).state.selection.dark).toBe(dark.id)

    expect(store.selectTemplate(DEFAULT_TEMPLATE_IDS.dark)).toBe('applied')
    expect(fake.requested).toEqual(['dark'])
    expect(store.getSnapshot().activeScheme).toBe('dark')

    store.setColor('edit', '#abcdef')
    expect(store.getSnapshot().dirty).toBe(true)
    fake.externalSet('light', 'light')
    expect(fake.requested).toEqual(['dark'])
    expect(store.getSnapshot().activeScheme).toBe('light')
    expect(store.getSnapshot().dirty).toBe(false)
    expect(store.getSnapshot().colors.edit).toBe(store.getSnapshot().appliedColors.edit)
    expect(store.getSnapshot().appliedColors.edit).not.toBe('#abcdef')
    expect(loadTemplateStorage(templates).state.systemOverrides).toEqual({})
    expect(document.documentElement.style.getPropertyValue('--dsh-accent-edit'))
      .toBe(store.getSnapshot().appliedColors.edit)
  })

  it('先后激活的上下文拥有独立的实例、草稿与主题回调', () => {
    const firstFake = fakeThemeHost()
    const firstDisposers: Array<() => void> = []
    const firstStore = applyClientPlugin(fakeClientContext(firstDisposers), createThemeSource(firstFake.host))
    firstStore.setColor('heading', '#123456')
    expect(firstStore.getSnapshot().dirty).toBe(true)

    for (const dispose of firstDisposers.splice(0)) {
      dispose()
    }
    const lightDefault = templates.find(template => template.id === DEFAULT_TEMPLATE_IDS.light)
    const secondFake = fakeThemeHost()
    const secondStore = applyClientPlugin(fakeClientContext(), createThemeSource(secondFake.host))
    expect(secondStore).not.toBe(firstStore)
    expect(secondStore.getSnapshot().activeScheme).toBe('light')
    expect(secondStore.getSnapshot().dirty).toBe(false)
    expect(secondStore.getSnapshot().colors.heading).toBe(lightDefault?.colors.heading)

    firstStore.setColor('edit', '#abcdef')
    expect(secondStore.getSnapshot().colors.edit).not.toBe('#abcdef')
    secondStore.setColor('heading', '#654321')
    expect(firstStore.getSnapshot().colors.heading).toBe('#123456')
    firstFake.externalSet('dark', 'dark')
    expect(firstStore.getSnapshot().activeScheme).toBe('light')
    expect(secondStore.getSnapshot().activeScheme).toBe('light')
  })
})
