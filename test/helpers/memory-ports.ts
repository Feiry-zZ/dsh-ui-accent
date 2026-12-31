import { createDefaultTemplateStorageState } from '../../src/client/template-storage.ts'
import type {
  AccentStoreOptions,
  PreviewScope,
  RootSurface,
  TemplateStoragePort,
  VisualEffects,
} from '../../src/client/store/types.ts'
import type { ThemeSource } from '../../src/client/theme-source.ts'
import type {
  ColorMap,
  ResolvedScheme,
  SystemTemplate,
  TemplateStorageEnvelopeV5,
} from '../../src/client/types.ts'
import { SYSTEM_TEMPLATES } from '../../src/client/system-templates.ts'
import { createAccentStore } from '../../src/client/store/create-accent-store.ts'
import type { AccentStore } from '../../src/client/store/types.ts'

/** 可观测的页面根端口替身。 */
export interface FakeRoot extends RootSurface {
  readonly applies: Array<{ readonly colors: ColorMap; readonly force: boolean }>
  disposeCount: number
}

/**
 * 创建可观测的页面根替身。
 * @returns 页面根替身。
 */
export function createFakeRoot(): FakeRoot {
  const applies: Array<{ readonly colors: ColorMap; readonly force: boolean }> = []
  let disposeCount = 0
  return {
    applies,
    get disposeCount() {
      return disposeCount
    },
    apply(colors, force = false) {
      applies.push({ colors: { ...colors }, force })
    },
    dispose() {
      disposeCount += 1
    },
  }
}

/** 可手动推进并观察取消的内存调度器。 */
export interface FakeVisual extends VisualEffects {
  readonly scopeWrites: Array<{ readonly colors: ColorMap; readonly keys: readonly string[] }>
  readonly pendingFrames: number
  readonly pendingTimeouts: number
  readonly timeoutDelays: number[]
  flushFrame(): void
  flushTimeout(): void
}

/**
 * 创建带手动队列的内存视觉适配器。
 * @returns 可推进的视觉端口替身。
 */
export function createFakeVisual(): FakeVisual {
  const scopeWrites: Array<{ readonly colors: ColorMap; readonly keys: readonly string[] }> = []
  const frames = new Map<number, () => void>()
  const timeouts = new Map<number, () => void>()
  const timeoutDelays: number[] = []
  let nextId = 1
  return {
    scopeWrites,
    get pendingFrames() {
      return frames.size
    },
    get pendingTimeouts() {
      return timeouts.size
    },
    get timeoutDelays() {
      return timeoutDelays
    },
    applyScope(_scope: PreviewScope, colors: ColorMap, keys: readonly string[]) {
      scopeWrites.push({ colors: { ...colors }, keys: [...keys] })
    },
    requestFrame(callback) {
      const id = nextId++
      frames.set(id, callback)
      return () => {
        frames.delete(id)
      }
    },
    requestTimeout(callback, delayMs) {
      const id = nextId++
      timeoutDelays.push(delayMs)
      timeouts.set(id, callback)
      return () => {
        timeouts.delete(id)
      }
    },
    flushFrame() {
      const callbacks = [...frames.values()]
      frames.clear()
      for (const callback of callbacks) {
        callback()
      }
    },
    flushTimeout() {
      const callbacks = [...timeouts.values()]
      timeouts.clear()
      for (const callback of callbacks) {
        callback()
      }
    },
  }
}

/** 可共享的内存模板仓库，用于验证多次实例加载与保存。 */
export interface FakeStorage extends TemplateStoragePort {
  state: TemplateStorageEnvelopeV5
  readonly loads: number
  readonly saves: number
  failSaves: boolean
}

/**
 * 创建内存模板存储端口。
 * @param initial - 初始持久化状态。
 * @returns 状态可检查、保存可失败的存储替身。
 */
export function createFakeStorage(initial?: TemplateStorageEnvelopeV5): FakeStorage {
  let loads = 0
  let saves = 0
  let state = initial ?? createDefaultTemplateStorageState()
  let failSaves = false
  return {
    get state() {
      return state
    },
    get loads() {
      return loads
    },
    get saves() {
      return saves
    },
    get failSaves() {
      return failSaves
    },
    set failSaves(value: boolean) {
      failSaves = value
    },
    load() {
      loads += 1
      return { state, origin: 'v5' }
    },
    save(next) {
      saves += 1
      if (failSaves) {
        return false
      }
      state = next
      return true
    },
  }
}

/** 可观察请求的内存主题端口。 */
export interface FakeTheme extends ThemeSource {
  readonly requests: ResolvedScheme[]
  scheme: ResolvedScheme
}

/**
 * 创建手动同步的内存主题端口。
 * @param initialScheme - 初始最终主题。
 * @returns 主题端口替身。
 */
export function createFakeTheme(initialScheme: ResolvedScheme = 'light'): FakeTheme {
  const requests: ResolvedScheme[] = []
  let scheme = initialScheme
  return {
    requests,
    get scheme() {
      return scheme
    },
    set scheme(value: ResolvedScheme) {
      scheme = value
    },
    getScheme() {
      return scheme
    },
    setScheme(scheme) {
      requests.push(scheme)
    },
    subscribe: () => () => {
      // 纯状态测试显式调用 store.syncResolvedScheme。
    },
  }
}

/** 实例测试所需的全部内存端口与 store。 */
export interface MemoryStoreFixture {
  readonly store: AccentStore
  readonly storage: FakeStorage
  readonly theme: FakeTheme
  readonly root: FakeRoot
  readonly visual: FakeVisual
}

/**
 * 创建一个不依赖 DOM 的状态实例及其可观测端口。
 * @param options - 初始主题、模板目录与可共享的存储/视觉替身。
 * @returns 状态实例与端口集合。
 */
export function createMemoryStoreFixture(options: {
  readonly scheme?: ResolvedScheme
  readonly templates?: readonly SystemTemplate[]
  readonly storage?: FakeStorage
  readonly visual?: FakeVisual
} = {}): MemoryStoreFixture {
  const scheme = options.scheme ?? 'light'
  const storage = options.storage ?? createFakeStorage()
  const visual = options.visual ?? createFakeVisual()
  const theme = createFakeTheme(scheme)
  const root = createFakeRoot()
  const dependencies: AccentStoreOptions = {
    templates: options.templates ?? SYSTEM_TEMPLATES,
    storage,
    theme,
    root,
    visual,
  }
  const store = createAccentStore(dependencies)
  return { store, storage, theme, root, visual }
}
