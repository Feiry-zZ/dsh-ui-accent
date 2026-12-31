import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import * as React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

import { AccentSection } from '../src/client/components/AccentSection.tsx'
import { AccentStoreProvider } from '../src/client/components/AccentStoreContext.tsx'
import { dictionaryTranslate } from '../src/client/i18n/index.ts'
import type { TFunction } from '../src/client/i18n/index.ts'
import { createAccentStore } from '../src/client/store/create-accent-store.ts'
import { createDefaultTemplateStorageState } from '../src/client/template-storage.ts'
import { createStaticThemeSource } from '../src/client/theme-source.ts'
import { SYSTEM_TEMPLATES } from '../src/client/system-templates.ts'

/**
 * 文档截图生成器：用真实 React 服务端渲染设置面板组件，以内存端口构造状态实例，
 * 生成中英文静态 HTML；打包格式与 DSH 模块加载由独立的 bundle 测试验证。
 */

// tsx 直接执行源码时按经典 JSX 转换 TSX；为文档工具提供真实 React 运行时，不进入插件 bundle。
const globalWithJsx = globalThis as typeof globalThis & { React?: typeof React }
globalWithJsx.React = React

/** preview 目录。 */
const previewDir = dirname(fileURLToPath(import.meta.url))

/** 预览生成的语言。 */
const PREVIEW_LOCALES = ['zh', 'en'] as const

type PreviewLocale = (typeof PREVIEW_LOCALES)[number]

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
 * 用固定浅色最终主题与完整默认模板目录创建仅用于服务端渲染的状态实例。
 * @returns 内存端口驱动的状态实例。
 */
function createPreviewStore() {
  const state = createDefaultTemplateStorageState()
  return createAccentStore({
    templates: SYSTEM_TEMPLATES,
    storage: {
      load: () => ({ state, origin: 'v5' }),
      save: () => true,
    },
    theme: createStaticThemeSource('light'),
    root: {
      apply() {
        // 截图只需要组件结构，不写入真实页面根元素。
      },
      dispose() {
        // 预览实例没有需要清理的根元素写入。
      },
    },
    visual: {
      applyScope() {
        // 无交互预览不写面板作用域样式。
      },
      requestFrame: () => () => {
        // 服务端渲染没有待执行的动画帧。
      },
      requestTimeout: () => () => {
        // 服务端渲染没有待执行的延迟定位。
      },
    },
  })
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

const store = createPreviewStore()
for (const lang of PREVIEW_LOCALES) {
  const t: TFunction = dictionaryTranslate(lang)
  const component = renderToStaticMarkup(
    React.createElement(AccentStoreProvider, {
      store,
      children: React.createElement(AccentSection, { t, locale: lang }),
    }),
  )
  const file = join(previewDir, lang === 'en' ? 'panel-en.html' : 'panel.html')
  writeFileSync(file, page(lang, component), 'utf8')
  console.log(`preview: 已生成 ${file}（${component.length} 字符）`)
}
store.dispose()
