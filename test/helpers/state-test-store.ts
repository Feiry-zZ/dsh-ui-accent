import { createBrowserRootSurface } from '../../src/client/adapters/browser-root.ts'
import { createBrowserTemplateStorage } from '../../src/client/adapters/browser-storage.ts'
import { createBrowserVisualEffects } from '../../src/client/adapters/browser-visual.ts'
import { createAccentStore } from '../../src/client/store/create-accent-store.ts'
import type {
  AccentStore,
  NewTemplateInput,
  PreviewScope,
  TemplateActionResult,
  TemplateSwitchOutcome,
} from '../../src/client/store/types.ts'
import { SYSTEM_TEMPLATES } from '../../src/client/system-templates.ts'
import type { ThemeSource } from '../../src/client/theme-source.ts'
import type { ColorMap, ColorValue, ResolvedScheme, SystemTemplate } from '../../src/client/types.ts'

let currentStore: AccentStore | null = null
let currentScheme: ResolvedScheme = 'light'
let themeHandler: (scheme: ResolvedScheme) => void = () => {
  // 默认不切换宿主题，与旧的空主题切换回调一致。
}

function current(): AccentStore {
  if (currentStore === null) {
    throw new Error('必须先调用 resetStateForTesting 创建测试状态实例')
  }
  return currentStore
}

function createThemeSourceForTest(): ThemeSource {
  return {
    getScheme: () => currentScheme,
    setScheme(scheme) {
      themeHandler(scheme)
    },
    subscribe: () => () => {
      // 旧测试通过显式 syncResolvedScheme 驱动最终主题变化。
    },
  }
}

/**
 * 为现有行为测试创建新的浏览器状态实例；生产代码不使用这个测试门面。
 * @param scheme - 初始主题。
 * @param templates - 系统模板目录。
 * @returns 新建的状态实例。
 */
export function resetStateForTesting(
  scheme: ResolvedScheme = 'light',
  templates: readonly SystemTemplate[] = SYSTEM_TEMPLATES,
): AccentStore {
  currentStore?.dispose()
  currentScheme = scheme
  themeHandler = () => {
    // 每次重建都恢复空主题切换回调。
  }
  currentStore = createAccentStore({
    templates,
    storage: createBrowserTemplateStorage(),
    theme: createThemeSourceForTest(),
    root: createBrowserRootSurface(),
    visual: createBrowserVisualEffects(),
  })
  return currentStore
}

/**
 * 返回当前测试状态实例，供组件提供者或测试直接构造场景。
 * @returns 当前状态实例。
 */
export function getTestStore(): AccentStore {
  return current()
}

/**
 * 驱动当前测试实例重新以指定主题初始化；同主题调用保持初始写入结果。
 * @param scheme - 初始主题。
 */
export function setInitialScheme(scheme: ResolvedScheme): void {
  if (scheme === currentScheme) {
    return
  }
  currentScheme = scheme
  current().syncResolvedScheme(scheme)
}

/**
 * 设置当前测试实例的主题切换回调，模拟 DSH 主题服务同步或失败。
 * @param switcher - 切换回调；null 恢复空操作。
 */
export function setThemeSwitcher(switcher: ((scheme: ResolvedScheme) => void) | null): void {
  themeHandler = switcher ?? (() => {
    // 清除后保持空操作。
  })
}

/** 读取当前快照。 */
export function getStateSnapshot() {
  return current().getSnapshot()
}

/** 读取当前草稿颜色。 */
export function getColors(): ColorMap {
  return current().getColors()
}

/** 读取当前已应用颜色。 */
export function getAppliedColors(): ColorMap {
  return current().getAppliedColors()
}

/** 读取当前差异分类。 */
export function dirtyKeys() {
  return current().dirtyKeys()
}

/** 判断配色是否存在未应用修改。 */
export function hasPending(colors: ColorMap): boolean {
  return current().hasPending(colors)
}

/** 读取预览样式表达式。 */
export function previewColor(id: Parameters<AccentStore['previewColor']>[0]): string {
  return current().previewColor(id)
}

/** 修改草稿颜色。 */
export function setColor(id: Parameters<AccentStore['setColor']>[0], value: ColorValue): void {
  current().setColor(id, value)
}

/** 还原单个草稿分类。 */
export function revertColor(id: Parameters<AccentStore['revertColor']>[0]): void {
  current().revertColor(id)
}

/** 还原全部草稿。 */
export function revertAllDraft(): void {
  current().revertAllDraft()
}

/** 从当前模板已应用色板开始编辑。 */
export function beginDraft(): void {
  current().beginDraft()
}

/** 丢弃未应用草稿。 */
export function discardDraft(): void {
  current().discardDraft()
}

/** 应用当前草稿。 */
export function applyDraft() {
  return current().applyDraft()
}

/** 绑定或释放预览作用域。 */
export function setPreviewScope(scope: PreviewScope | null): void {
  current().setPreviewScope(scope)
}

/** 取消挂起的预览定位。 */
export function cancelPreviewReveal(): void {
  current().cancelPreviewReveal()
}

/** 同步 DSH 最终主题。 */
export function syncResolvedScheme(scheme: ResolvedScheme): void {
  current().syncResolvedScheme(scheme)
}

/** 选择模板。 */
export function selectTemplate(id: string): TemplateSwitchOutcome {
  return current().selectTemplate(id)
}

/** 处理有未应用草稿时的模板切换。 */
export function resolveTemplateSwitch(id: string, choice: 'apply' | 'discard'): boolean {
  return current().resolveTemplateSwitch(id, choice)
}

/** 新建自定义模板。 */
export function createTemplate(input: NewTemplateInput, locale?: string): TemplateActionResult {
  return current().createTemplate(input, locale)
}

/** 重命名模板。 */
export function renameTemplate(id: string, rawName: string, locale?: string): TemplateActionResult {
  return current().renameTemplate(id, rawName, locale)
}

/** 删除自定义模板。 */
export function deleteTemplate(id: string): TemplateActionResult {
  return current().deleteTemplate(id)
}

/** 重置当前系统模板。 */
export function resetCurrentSystemTemplate(): TemplateActionResult {
  return current().resetCurrentSystemTemplate()
}
