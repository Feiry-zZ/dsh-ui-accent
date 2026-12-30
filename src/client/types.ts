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
  | 'cuaSource'
  | 'cuaPointer'
  | 'cuaKeyboard'
  | 'cuaCapture'

/** 颜色值：小写六位十六进制字符串，或 null 表示不覆盖 DSH 原色。 */
export type ColorValue = string | null

/** 完整配色表。 */
export type ColorMap = Record<AccentKey, ColorValue>

/** 存储中允许省略未修改分类的配色表。 */
export type PartialColorMap = Partial<Record<AccentKey, ColorValue>>

/** v3 本地存储信封。 */
export interface ColorStorageEnvelopeV3 {
  readonly version: 3
  readonly colors: PartialColorMap
}

/** 读取存储后的归一化结果。 */
export interface StoredColors {
  readonly colors: PartialColorMap
  readonly migrated: boolean
}

/** 订阅配色变化的监听器。 */
export type ColorListener = (colors: ColorMap) => void

/** 订阅预览定位的监听器。 */
export type PreviewListener = (id: AccentKey) => void
