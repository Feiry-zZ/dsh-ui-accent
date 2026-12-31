import type { ComponentType, ReactElement } from 'react'

import { createBrowserRootSurface } from './adapters/browser-root.ts'
import { createBrowserTemplateStorage } from './adapters/browser-storage.ts'
import { createBrowserVisualEffects } from './adapters/browser-visual.ts'
import { AccentSection } from './components/AccentSection.tsx'
import type { AccentSectionProps } from './components/AccentSection.tsx'
import { AccentStoreProvider } from './components/AccentStoreContext.tsx'
import { PLUGIN_ID, SETTINGS_NS } from './constants.ts'
import { DICTS } from './i18n/index.ts'
import type { MessageKey } from './i18n/index.ts'
import { createAccentStore } from './store/create-accent-store.ts'
import type { AccentStore } from './store/types.ts'
import { SYSTEM_TEMPLATES } from './system-templates.ts'
import type { ThemeSource } from './theme-source.ts'
import themeCss from '../theme.css?inline'

/** 设置页 slot 注册参数中插件关心的字段。 */
interface SettingsSectionOptions {
  readonly name: 'settings.section'
  readonly id: string
  readonly order: number
  readonly label: () => string
  readonly locale: typeof SETTINGS_NS
}

/** 插件实际使用的 DSH 客户端上下文能力；测试使用此窄接口构造替身。 */
export interface AccentClientContext {
  effect(execute: () => () => void, label?: string): unknown
  locale: {
    register(namespace: typeof SETTINGS_NS, dictionaries: typeof DICTS): () => void
    bind(namespace: typeof SETTINGS_NS): (key: MessageKey) => string
  }
  slots: {
    inject(key: 'settings.section', callback: () => () => void): unknown
    register(options: SettingsSectionOptions, component: ComponentType<AccentSectionProps>): () => void
  }
}

/**
 * 注入插件自有的样式表；卸载时随 fiber 一起移除。
 * @param ctx - 客户端 Cordis 上下文。
 */
function installStyles(ctx: AccentClientContext): void {
  ctx.effect(() => {
    const tag = document.createElement('style')
    tag.dataset.plugin = PLUGIN_ID
    tag.dataset.pluginCss = PLUGIN_ID + '/theme.css'
    tag.textContent = themeCss
    document.head.appendChild(tag)
    return () => {
      tag.remove()
    }
  }, 'ui-accent: theme stylesheet')
}

/**
 * 注册全部语言字典并在本次激活内绑定翻译函数。
 * @param ctx - 客户端 Cordis 上下文。
 * @returns 当前激活的命名空间翻译函数。
 */
function installLocale(ctx: AccentClientContext): (key: MessageKey) => string {
  ctx.effect(() => {
    // 官方签名是 register(ns, { zh, en, ... })，zh 与 en 为必填基础语言。
    const offDictionaries = ctx.locale.register(SETTINGS_NS, DICTS)
    return () => {
      offDictionaries()
    }
  }, 'ui-accent: settings dictionaries')
  return ctx.locale.bind(SETTINGS_NS)
}

/**
 * 为本次激活创建设置面板组件，闭包捕获该激活独占的状态实例。
 * @param store - 本次激活的状态实例。
 * @returns 已带状态上下文的设置面板组件。
 */
function createSectionComponent(store: AccentStore): ComponentType<AccentSectionProps> {
  return function Section(props: AccentSectionProps): ReactElement {
    return (
      <AccentStoreProvider store={store}>
        <AccentSection {...props} />
      </AccentStoreProvider>
    )
  }
}

/**
 * 客户端插件激活：每次调用创建独立的 store、主题订阅与设置槽位，并返回该实例供内部测试使用。
 * @param ctx - 窄化的客户端上下文。
 * @param themeSource - DSH 最终主题来源。
 * @returns 本次激活创建的状态实例。
 */
export function applyClientPlugin(ctx: AccentClientContext, themeSource: ThemeSource): AccentStore {
  const store = createAccentStore({
    templates: SYSTEM_TEMPLATES,
    storage: createBrowserTemplateStorage(),
    theme: themeSource,
    root: createBrowserRootSurface(),
    visual: createBrowserVisualEffects(),
  })
  ctx.effect(() => {
    const unsubscribe = themeSource.subscribe(store.syncResolvedScheme)
    return () => {
      unsubscribe()
      store.dispose()
    }
  }, 'ui-accent: state lifecycle')
  installStyles(ctx)
  const translate = installLocale(ctx)
  ctx.slots.inject('settings.section', () => ctx.slots.register(
    {
      name: 'settings.section',
      id: 'accent',
      order: 60,
      label: () => translate('nav'),
      locale: SETTINGS_NS,
    },
    createSectionComponent(store),
  ))
  return store
}
