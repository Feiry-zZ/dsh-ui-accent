import type { LoadedTemplateStorage } from '../template-storage.ts'
import type { ThemeSource } from '../theme-source.ts'
import type {
  AccentKey,
  ColorMap,
  ColorValue,
  DraftOrigin,
  ResolvedScheme,
  SystemTemplate,
  TemplateSelection,
  TemplateStorageEnvelopeV5,
  TemplateView,
} from '../types.ts'

/** 面板作用域仅需要 CSS 变量的读写能力，便于测试注入轻量替身。 */
export interface PreviewScopeStyle {
  setProperty(property: string, value: string): void
  removeProperty(property: string): void
}

/** 预览作用域元素（或测试替身）需要满足的最小结构。 */
export interface PreviewScope {
  readonly style: PreviewScopeStyle
}

/** 模板持久化端口：浏览器实现和内存实现可以互换。 */
export interface TemplateStoragePort {
  load(systemTemplates: readonly SystemTemplate[]): LoadedTemplateStorage
  save(state: TemplateStorageEnvelopeV5): boolean
}

/** 页面根元素端口：写入配色差异，并在释放时撤销本实例写入的内容。 */
export interface RootSurface {
  apply(colors: ColorMap, force?: boolean): void
  dispose(): void
}

/** 浏览器侧视觉副作用端口：面板作用域写入与可取消的调度。 */
export interface VisualEffects {
  applyScope(scope: PreviewScope, colors: ColorMap, keys: readonly AccentKey[]): void
  requestFrame(callback: () => void): () => void
  requestTimeout(callback: () => void, delayMs: number): () => void
}

/** 面板状态快照：组件只读这一份视图，不直接接触存储与主题 DOM。 */
export interface AccentStateSnapshot {
  readonly activeScheme: ResolvedScheme
  readonly selection: TemplateSelection
  readonly templates: readonly TemplateView[]
  readonly currentTemplateId: string
  readonly currentTemplate: TemplateView
  readonly draftOrigin: DraftOrigin
  readonly draftTemplate: TemplateView
  readonly colors: ColorMap
  readonly appliedColors: ColorMap
  readonly dirtyKeys: readonly AccentKey[]
  readonly dirty: boolean
}

/** 新建模板输入：名称与唯一归属主题。 */
export interface NewTemplateInput {
  readonly name: string
  readonly theme: 'light' | 'dark'
}

/** 模板切换结果：立即应用、需三选一保护或不可用。 */
export type TemplateSwitchOutcome = 'applied' | 'confirm-required' | 'unavailable'

/** 模板名称/来源操作失败原因。 */
export type TemplateErrorReason =
  | 'invalid-name'
  | 'duplicate-name'
  | 'unavailable'
  | 'system-template'

/** 模板级操作结果。 */
export type TemplateActionResult =
  | { readonly ok: true; readonly id: string }
  | { readonly ok: false; readonly reason: TemplateErrorReason }

/** 状态订阅者。 */
export type AccentStateListener = (snapshot: AccentStateSnapshot) => void

/** 订阅预览定位的监听器。 */
export type AccentPreviewListener = (id: AccentKey) => void

/** 每次插件激活独占的状态实例。 */
export interface AccentStore {
  readonly getSnapshot: () => AccentStateSnapshot
  readonly subscribe: (listener: AccentStateListener) => () => void
  readonly subscribePreview: (listener: AccentPreviewListener) => () => void
  readonly getColors: () => ColorMap
  readonly getAppliedColors: () => ColorMap
  readonly dirtyKeys: () => AccentKey[]
  readonly hasPending: (colors: ColorMap) => boolean
  readonly previewColor: (id: AccentKey) => string
  readonly setColor: (id: AccentKey, value: ColorValue) => void
  readonly revertColor: (id: AccentKey) => void
  readonly revertAllDraft: () => void
  readonly beginDraft: () => void
  readonly discardDraft: () => void
  readonly applyDraft: () => AccentKey[]
  readonly setPreviewScope: (scope: PreviewScope | null) => void
  readonly cancelPreviewReveal: () => void
  readonly syncResolvedScheme: (scheme: ResolvedScheme) => void
  readonly selectTemplate: (id: string) => TemplateSwitchOutcome
  readonly resolveTemplateSwitch: (id: string, choice: 'apply' | 'discard') => boolean
  readonly createTemplate: (input: NewTemplateInput, locale?: string) => TemplateActionResult
  readonly renameTemplate: (id: string, rawName: string, locale?: string) => TemplateActionResult
  readonly deleteTemplate: (id: string) => TemplateActionResult
  readonly resetCurrentSystemTemplate: () => TemplateActionResult
  readonly dispose: () => void
}

/** 创建状态实例所需的全部外部能力。 */
export interface AccentStoreOptions {
  readonly templates: readonly SystemTemplate[]
  readonly storage: TemplateStoragePort
  readonly theme: ThemeSource
  readonly root: RootSurface
  readonly visual: VisualEffects
}
