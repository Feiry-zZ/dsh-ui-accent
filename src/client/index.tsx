import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'

import themeCss from '../theme.css?inline'
import { AccentPreview } from './components/AccentPreview.tsx'
import { AccentSection } from './components/AccentSection.tsx'
import { PLUGIN_ID, SETTINGS_NS } from './constants.ts'
import { DICTS, SUPPORTED_LOCALES, fallbackTranslate } from './i18n/index.ts'
import type { MessageKey } from './i18n/index.ts'
import { setInitialScheme, syncResolvedScheme } from './state.ts'
import { createStaticThemeSource, createThemeSource } from './theme-source.ts'
import type { ThemeSource } from './theme-source.ts'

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
    register(options: SettingsSectionOptions, component: typeof AccentSection): () => void
  }
}

/** 当前翻译函数：apply 后绑定到 locale 服务，未绑定时使用中文字典兜底。 */
let translate: (key: MessageKey) => string = fallbackTranslate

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
 * 注册全部语言字典并把模块翻译函数绑定到 locale 服务。
 * 语言切换时槽位按 locale 修订重渲染，面板文案随之更新。
 * @param ctx - 客户端 Cordis 上下文。
 */
function installLocale(ctx: AccentClientContext): void {
  ctx.effect(() => {
    // 官方签名是 register(ns, { zh, en, ... })，zh 与 en 为必填基础语言。
    const offDictionaries = ctx.locale.register(SETTINGS_NS, DICTS)
    return () => {
      offDictionaries()
    }
  }, 'ui-accent: settings dictionaries')
  const bound = ctx.locale.bind(SETTINGS_NS)
  translate = key => bound(key)
}

/**
 * 客户端插件实现：使用窄接口便于测试；DSH 入口 `apply` 会把官方 Context 传入此处。
 * @param ctx - 客户端 Cordis 上下文能力。
 * @param themeSource - DSH 最终主题来源；省略时使用静态浅色源供独立渲染/测试。
 */
export function applyClientPlugin(
  ctx: AccentClientContext,
  themeSource: ThemeSource = createStaticThemeSource('light'),
): void {
  const initialTheme = themeSource.getView()
  setInitialScheme(initialTheme.scheme, initialTheme.followsSystem)
  // 主题服务变化时只切换已应用状态；未应用草稿由状态层绑定来源并保留。
  ctx.effect(
    () => themeSource.subscribe((view) => {
      syncResolvedScheme(view.scheme, view.followsSystem)
    }),
    'ui-accent: resolved theme sync',
  )
  installStyles(ctx)
  installLocale(ctx)
  ctx.slots.inject('settings.section', () =>
    ctx.slots.register(
      {
        name: 'settings.section',
        id: 'accent',
        order: 60,
        label: () => translate('nav'),
        locale: SETTINGS_NS,
      },
      AccentSection,
    ),
  )
}

/**
 * DSH 客户端插件入口：以 DSH 最终主题恢复模板配色、注入样式、注册字典与设置面板。
 * @param ctx - DSH 官方客户端 Cordis 上下文。
 */
export function apply(ctx: Context): void {
  applyClientPlugin(ctx, createThemeSource(ctx))
}

/** 插件声明的客户端服务依赖。 */
export const inject = ['slots', 'locale', 'theme']

export { AccentPreview, AccentSection, DICTS, SUPPORTED_LOCALES, SETTINGS_NS }
export { sanitizeColor } from './colors.ts'
export {
  applyDraft,
  beginDraft,
  createTemplate,
  deleteTemplate,
  dirtyKeys,
  discardDraft,
  getAppliedColors,
  getColors,
  getStateSnapshot,
  hasPending,
  renameTemplate,
  resetCurrentSystemTemplate,
  resolveTemplateSwitch,
  revertAllDraft,
  revertColor,
  selectTemplate,
  setColor,
  setPreviewScheme,
  setPreviewScope,
  subscribeColors,
  subscribeState,
  syncResolvedScheme,
  useNativeColor,
} from './state.ts'
export { createStaticThemeSource, createThemeSource } from './theme-source.ts'
