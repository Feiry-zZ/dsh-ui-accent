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

/** 模板来源：配置内置或用户创建。 */
export type TemplateSource = 'system' | 'custom'

/** 模板主题适用范围：跟随主题使用两套色板，其余使用一份色板。 */
export type TemplateTheme = 'follow' | 'light' | 'dark' | 'any'

/** 自定义模板可选择的主题适用范围。 */
export type CustomTemplateTheme = Exclude<TemplateTheme, 'follow'>

/** 一份色板在模板内的稳定键：跟随主题区分浅深，单色板统一为 single。 */
export type PaletteKey = 'light' | 'dark' | 'single'

/** 浅色、深色两套独立色板。 */
export interface PairedPalettes {
  readonly light: ColorMap
  readonly dark: ColorMap
}

/** 单色板模板主体。 */
export interface SingleTemplateBody {
  readonly theme: CustomTemplateTheme
  readonly colors: ColorMap
}

/** 模板的主体：要么两套色板，要么一份色板与适用范围。 */
export type TemplateBody =
  | { readonly theme: 'follow'; readonly palettes: PairedPalettes }
  | SingleTemplateBody

/** 系统模板配置：独立 JSON 文件中的原始数据，也是系统模板重置的基准。 */
export type SystemTemplateConfig =
  | {
    readonly schemaVersion: 1
    readonly id: string
    readonly source: 'system'
    readonly names: Readonly<Record<string, string>>
    readonly theme: 'follow'
    readonly palettes: PairedPalettes
  }
  | {
    readonly schemaVersion: 1
    readonly id: string
    readonly source: 'system'
    readonly names: Readonly<Record<string, string>>
    readonly theme: CustomTemplateTheme
    readonly colors: ColorMap
  }

/** 校验并归一化后的系统模板目录条目。 */
export interface SystemTemplate {
  readonly id: string
  readonly names: Readonly<Record<string, string>>
  readonly body: TemplateBody
}

/** 自定义模板的持久化记录：完整色板快照。 */
export interface CustomTemplateRecord {
  readonly id: string
  readonly name: string
  readonly theme: CustomTemplateTheme
  readonly colors: ColorMap
}

/** 当前模板在界面和状态层的统一视图。 */
export type TemplateView =
  | {
    readonly id: string
    readonly source: 'system'
    readonly names: Readonly<Record<string, string>>
    readonly body: TemplateBody
    readonly alias: string | null
  }
  | {
    readonly id: string
    readonly source: 'custom'
    readonly name: string
    readonly body: TemplateBody
  }

/** 浅色与深色各自记住的模板 ID。 */
export type TemplateSelection = Readonly<Record<ResolvedScheme, string>>

/** 系统模板按模板 ID、色板键保存的差异覆盖；null 是有效覆盖值。 */
export type SystemOverrides = Readonly<
  Record<string, Readonly<Partial<Record<PaletteKey, PartialColorMap>>>>
>

/** 本地改名：系统模板保存在别名表，自定义模板直接更新记录名称。 */
export type TemplateAliases = Readonly<Record<string, string>>

/** v4 本地存储信封。 */
export interface TemplateStorageEnvelopeV4 {
  readonly version: 4
  readonly selection: TemplateSelection
  readonly customTemplates: readonly CustomTemplateRecord[]
  readonly systemOverrides: SystemOverrides
  readonly aliases: TemplateAliases
}

/** 草稿的编辑来源，用于在主题切换后仍把修改写回原模板的原始色板。 */
export interface DraftOrigin {
  readonly templateId: string
  readonly paletteKey: PaletteKey
  readonly scheme: ResolvedScheme
}

/** 订阅配色变化的监听器。 */
export type ColorListener = (colors: ColorMap) => void

/** 订阅预览定位的监听器。 */
export type PreviewListener = (id: AccentKey) => void
