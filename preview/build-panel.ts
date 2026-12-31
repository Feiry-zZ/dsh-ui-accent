import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runInThisContext } from 'node:vm'
import type { ComponentType } from 'react'
import * as React from 'react'
import * as jsxRuntime from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'

import { dictionaryTranslate } from '../src/client/i18n/index.ts'
import type { TFunction } from '../src/client/i18n/index.ts'

/**
 * 文档截图生成器：加载真实构建产物 lib/client.js，用真实 React 服务端渲染设置面板组件，
 * 生成中英文静态 HTML，供 README 截图使用，保证展示的结构与插件实际渲染一致。
 */

/** preview 目录。 */
const previewDir = dirname(fileURLToPath(import.meta.url))

/** 预览生成的语言。 */
const PREVIEW_LOCALES = ['zh', 'en'] as const

type PreviewLocale = (typeof PREVIEW_LOCALES)[number]

interface PluginRegistration {
  readonly id: string
  readonly factory: (require: (specifier: string) => unknown) => unknown
}

interface PluginLoader {
  load(registration: PluginRegistration): void
}

/** 设计令牌：与 DSH 浅色主题保持一致，只用于文档截图。 */
const TOKENS = `
    :root {
      --dsw-alias-label-primary: #0f1115;
      --dsw-alias-label-secondary: #61666b;
      --dsw-alias-label-tertiary: #81858c;
      --dsw-alias-label-caption: #b7bac0;
      --dsw-alias-label-quaternary: #9aa0a6;
      --dsw-alias-border-l2: rgba(0, 0, 0, 0.1);
      --dsw-alias-bg-base: #ffffff;
      --dsw-alias-bg-layer-1: #ffffff;
      --dsw-alias-markdown-code-block: #f9fafb;
      --dsw-alias-markdown-inline-code: #fafafa;
      --dsw-alias-state-business-primary: #4176e6;
      --dsw-alias-state-error-primary: #dc2626;
      --dsw-alias-interactive-bg-hover: rgba(0, 0, 0, 0.04);
      --ds-font-family-code: Consolas, 'Cascadia Code', monospace;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 24px;
      background: #f2f4f7;
      color: var(--dsw-alias-label-primary);
      font-family: 'Segoe UI', 'Microsoft YaHei', system-ui, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .settings-card {
      width: 720px;
      padding: 18px 22px 22px;
      border: 1px solid var(--dsw-alias-border-l2);
      border-radius: 16px;
      background: var(--dsw-alias-bg-base);
    }
    .settings-card > .dsh-accent-section { padding-bottom: 4px; }
`

/**
 * 判断值是否为对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 判断值是否为接受翻译函数的 React 组件。
 * @param value - 待检查的值。
 * @returns 可作为设置面板组件使用时为 true。
 */
function isAccentSection(value: unknown): value is ComponentType<{
  readonly t?: TFunction
  readonly locale?: string
}> {
  return typeof value === 'function'
}

/**
 * 从构建产物加载设置面板组件并返回其导出对象。
 * @returns AccentSection 组件。
 */
function loadAccentSection(): ComponentType<{
  readonly t?: TFunction
  readonly locale?: string
}> {
  let registration: PluginRegistration | undefined
  const loader: PluginLoader = {
    load(value) {
      registration = value
    },
  }
  // 经典脚本契约只要求 window.__ModuleLoader__；state 模块的存储读取会自行处理缺失的 localStorage。
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    writable: true,
    value: { __ModuleLoader__: loader },
  })
  const code = readFileSync(join(previewDir, '..', 'lib', 'client.js'), 'utf8')
  runInThisContext(code, { filename: 'lib/client.js' })
  if (registration === undefined) {
    throw new Error('preview: 未能加载 client bundle')
  }
  const pluginExports: unknown = registration.factory((specifier: string) => {
    if (specifier === 'react') {
      return React
    }
    if (specifier === 'react/jsx-runtime') {
      return jsxRuntime
    }
    throw new Error('preview: bundle 请求了未声明的模块: ' + specifier)
  })
  if (!isRecord(pluginExports) || !isAccentSection(pluginExports['AccentSection'])) {
    throw new Error('preview: client bundle 缺少 AccentSection 组件')
  }
  return pluginExports['AccentSection']
}

/**
 * 生成单语言的面板页面。
 * @param lang - 语言键（zh / en）。
 * @param component - 渲染好的面板 HTML。
 * @returns 完整 HTML 文档。
 */
function page(lang: PreviewLocale, component: string): string {
  const title = lang === 'en' ? 'Accent colors · settings panel preview' : '界面配色 · 设置面板预览'
  return `<!doctype html>
<html lang="${lang === 'en' ? 'en' : 'zh-CN'}">
  <head>
    <meta charset="utf-8" />
    <title>${title}</title>
    <link rel="stylesheet" href="../src/theme.css" />
    <style>${TOKENS}</style>
  </head>
  <body>
    <div class="settings-card">
${component}
    </div>
  </body>
</html>
`
}

const AccentSection = loadAccentSection()

for (const lang of PREVIEW_LOCALES) {
  const t = dictionaryTranslate(lang)
  const component = renderToStaticMarkup(React.createElement(AccentSection, { t, locale: lang }))
  const file = join(previewDir, lang === 'en' ? 'panel-en.html' : 'panel.html')
  writeFileSync(file, page(lang, component), 'utf8')
  console.log(`preview: 已生成 ${file}（${component.length} 字符）`)
}
