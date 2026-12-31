import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-locale/client'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type {} from '@deepseek-ai/dsh-client-ui-settings/client'
import type {} from '@deepseek-ai/dsh-client-ui-theme/client'

import { applyClientPlugin } from './plugin.tsx'
import { createThemeSource } from './theme-source.ts'

/**
 * DSH 客户端插件入口：以 DSH 最终主题创建本激活的状态实例，并注册样式、语言与设置面板。
 * @param ctx - DSH 官方客户端 Cordis 上下文。
 */
export function apply(ctx: Context): void {
  applyClientPlugin(ctx, createThemeSource(ctx))
}

/** 插件声明的客户端服务依赖。 */
export const inject = ['slots', 'locale', 'theme']
