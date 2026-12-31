/** 插件标识：与 package.json 的 name 保持一致，同时用于 style 标签归属与诊断。 */
export const PLUGIN_ID = '@feiry-zz/dsh-ui-accent'

/** 本地化命名空间：设置页文案随 DSH 通用设置的中英文切换。 */
export const SETTINGS_NS = 'settings.uiAccent'

/** 浏览器本地存储键：模板库、主题选择与系统模板覆盖按版本号隔离。 */
export const STORAGE_KEY = 'dsh-accent.templates.v5'

/** 上一版存储键：只作为 v4 → v5 迁移输入与只读回滚备份。 */
export const LEGACY_V4_STORAGE_KEY = 'dsh-accent.templates.v4'

/** 旧版配色表键（新→旧）：只在首次迁移时读取；v3 保留为只读回滚备份。 */
export const LEGACY_STORAGE_KEYS = [
  'dsh-accent.colors.v3',
  'dsh-accent.colors.v2',
  'dsh-accent.colors.v1',
] as const

/** 当前存储信封版本：v5 保存单主题模板选择、自定义快照与系统差异覆盖。 */
export const STORAGE_VERSION = 5 as const

/** CSS 变量前缀：样式表与取色面板共用同一套变量名。 */
export const VAR_PREFIX = '--dsh-accent-'

/** 合法颜色格式：三位或六位十六进制。 */
export const COLOR_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i

/** 预览定位延迟：略大于数帧，取色停顿后才滚动预览。 */
export const REVEAL_DELAY_MS = 160

/** 预览滚动定位时给样例行留出的上边距（px）。 */
export const PREVIEW_SCROLL_MARGIN_PX = 6
