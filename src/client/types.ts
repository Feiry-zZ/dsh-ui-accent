/** 配色分类键：顺序与默认值、分组和预览行保持一致。 */
export type AccentKey =
  | 'heading'
  | 'strong'
  | 'inlineCode'
  | 'think'
  | 'question'
  | 'contextInjection'
  | 'bash'
  | 'edit'
  | 'write'
  | 'read'
  | 'search'
  | 'code'
  | 'todo'
  | 'skill'
  | 'plugin'
  | 'other'
  | 'cuaHeader'
  | 'cuaPointer'
  | 'cuaKeyboard'
  | 'cuaCapture'

/** 颜色值：小写六位十六进制字符串，或 null 表示不覆盖 DSH 原色。 */
export type ColorValue = string | null

/** 完整配色表。 */
export type ColorMap = Record<AccentKey, ColorValue>

/** 存储中允许省略未修改分类的配色表。 */
export type PartialColorMap = Partial<Record<AccentKey, ColorValue>>

/** DSH 最终解析出的色彩方案；不含“跟随系统”偏好。 */
export type ResolvedScheme = 'light' | 'dark'

/** 模板唯一主题：每个模板只负责浅色或深色。 */
export type TemplateScheme = ResolvedScheme

/** 模板来源：配置内置或用户创建，只用于决定可用操作，不直接展示。 */
export type TemplateSource = 'system' | 'custom'

/** 系统模板：声明式配置校验后的单主题完整色板。 */
export interface SystemTemplate {
  readonly id: string
  readonly names: Readonly<Record<string, string>>
  readonly theme: TemplateScheme
  readonly colors: ColorMap
}

/** 系统模板配置：独立 JSON 文件中的原始数据，也是系统模板重置的基准。 */
export interface SystemTemplateConfig {
  readonly schemaVersion: 2
  readonly id: string
  readonly source: 'system'
  readonly names: Readonly<Record<string, string>>
  readonly theme: TemplateScheme
  readonly colors: ColorMap
}

/** 自定义模板的持久化记录：单主题完整色板快照。 */
export interface CustomTemplateRecord {
  readonly id: string
  readonly name: string
  readonly theme: TemplateScheme
  readonly colors: ColorMap
}

/** 当前模板在界面和状态层的统一视图。 */
export type TemplateView =
  | {
    readonly id: string
    readonly source: 'system'
    readonly names: Readonly<Record<string, string>>
    readonly theme: TemplateScheme
    readonly colors: ColorMap
    readonly alias: string | null
  }
  | {
    readonly id: string
    readonly source: 'custom'
    readonly name: string
    readonly theme: TemplateScheme
    readonly colors: ColorMap
  }

/** 浅色与深色各自记住的模板 ID；位置必须引用主题匹配的模板。 */
export type TemplateSelection = Readonly<Record<ResolvedScheme, string>>

/** 系统模板按模板 ID 保存的差异覆盖；null 是有效覆盖值。 */
export type SystemOverrides = Readonly<Record<string, PartialColorMap>>

/** 本地改名：系统模板保存在别名表，自定义模板直接更新记录名称。 */
export type TemplateAliases = Readonly<Record<string, string>>

/** v5 本地存储信封。 */
export interface TemplateStorageEnvelopeV5 {
  readonly version: 5
  readonly selection: TemplateSelection
  readonly customTemplates: readonly CustomTemplateRecord[]
  readonly systemOverrides: SystemOverrides
  readonly aliases: TemplateAliases
}

/** 草稿的编辑来源；未应用修改只属于这份单主题模板。 */
export interface DraftOrigin {
  readonly templateId: string
}

/** 订阅配色变化的监听器。 */
export type ColorListener = (colors: ColorMap) => void

/** 订阅预览定位的监听器。 */
export type PreviewListener = (id: AccentKey) => void
