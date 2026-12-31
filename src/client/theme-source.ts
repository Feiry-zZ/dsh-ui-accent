import type { ResolvedScheme } from './types.ts'

/** DSH 最终主题的最小可见形态；preference 只用于展示来源，不用于选色。 */
export interface ThemeStateLike {
  readonly active: {
    readonly colorScheme: string
  }
  readonly preference?: unknown
}

/** 生产适配所需的主题服务与事件上下文的最小接口。 */
export interface ThemeHost {
  readonly theme: {
    getTheme(): ThemeStateLike
  }
  on(event: 'theme/change', listener: (snapshot: ThemeStateLike) => void): () => void
}

/** 状态层依赖的最终主题视图：最终方案与是否由跟随系统解析。 */
export interface ThemeView {
  readonly scheme: ResolvedScheme
  readonly followsSystem: boolean
}

/** 状态层只依赖的主题来源：读取最终视图、订阅视图变化。 */
export interface ThemeSource {
  getView(): ThemeView
  subscribe(listener: (view: ThemeView) => void): () => void
}

/**
 * 把 DSH 快照收窄为最终主题视图；异常色彩方案按浅色处理。
 * @param snapshot - 主题快照或最小相似对象。
 * @returns 最终方案与来源标记。
 */
function viewOf(snapshot: ThemeStateLike): ThemeView {
  return {
    scheme: snapshot.active.colorScheme === 'dark' ? 'dark' : 'light',
    followsSystem: snapshot.preference === 'system',
  }
}

/**
 * 判断两个最终主题视图是否相同。
 * @param left - 旧视图。
 * @param right - 新视图。
 * @returns 方案与来源都相同时为 true。
 */
function sameView(left: ThemeView, right: ThemeView): boolean {
  return left.scheme === right.scheme && left.followsSystem === right.followsSystem
}

/**
 * 从 DSH 主题服务创建最终主题来源；只在最终视图变化时通知，字体等修订不触发。
 * @param host - DSH 客户端上下文或测试替身。
 * @returns 主题来源端口。
 */
export function createThemeSource(host: ThemeHost): ThemeSource {
  const read = (): ThemeView => viewOf(host.theme.getTheme())
  let last = read()
  const listeners = new Set<(view: ThemeView) => void>()
  let disposeContext: (() => void) | null = null

  const handleChange = (snapshot: ThemeStateLike): void => {
    const next = viewOf(snapshot)
    if (sameView(next, last)) {
      return
    }
    last = next
    for (const listener of [...listeners]) {
      listener(next)
    }
  }

  return {
    getView() {
      const next = read()
      last = next
      return next
    },
    subscribe(listener) {
      listeners.add(listener)
      if (disposeContext === null) {
        disposeContext = host.on('theme/change', handleChange)
      }
      return () => {
        listeners.delete(listener)
        if (listeners.size === 0 && disposeContext !== null) {
          disposeContext()
          disposeContext = null
        }
      }
    },
  }
}

/**
 * 测试与无主题服务的渲染环境使用的静态主题来源。
 * @param scheme - 固定最终方案。
 * @param followsSystem - 是否标记为跟随系统解析。
 * @returns 不发出变化通知的主题来源。
 */
export function createStaticThemeSource(scheme: ResolvedScheme, followsSystem = false): ThemeSource {
  const view: ThemeView = { scheme, followsSystem }
  return {
    getView: () => ({ ...view }),
    subscribe: () => () => {
      // 静态来源没有变化源，取消订阅为空操作。
    },
  }
}
