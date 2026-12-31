import type { ResolvedScheme } from './types.ts'

/** DSH 最终主题的最小可见形态；只按 active.colorScheme 判断最终方案。 */
export interface ThemeStateLike {
  readonly active: {
    readonly colorScheme: string
  }
  /** DSH 偏好仅用于构造真实快照，本端口不读取它来决定最终主题。 */
  readonly preference?: unknown
}

/** 生产适配所需的主题服务与事件上下文的最小接口。 */
export interface ThemeHost {
  readonly theme: {
    getTheme(): ThemeStateLike
    setTheme(id: string): void
  }
  on(event: 'theme/change', listener: (snapshot: ThemeStateLike) => void): () => void
}

/** 状态层依赖的主题来源：读取最终方案、切换 DSH 主题偏好并订阅变化。 */
export interface ThemeSource {
  getScheme(): ResolvedScheme
  setScheme(scheme: ResolvedScheme): void
  subscribe(listener: (scheme: ResolvedScheme) => void): () => void
}

/**
 * 把 DSH 快照收窄为最终色彩方案；异常值按浅色处理。
 * @param snapshot - 主题快照或最小相似对象。
 * @returns 最终方案。
 */
function schemeOf(snapshot: ThemeStateLike): ResolvedScheme {
  return snapshot.active.colorScheme === 'dark' ? 'dark' : 'light'
}

/**
 * 从 DSH 主题服务创建最终主题来源；只在最终方案变化时通知，字体等修订不触发。
 * @param host - DSH 客户端上下文或测试替身。
 * @returns 主题来源端口。
 */
export function createThemeSource(host: ThemeHost): ThemeSource {
  let last = schemeOf(host.theme.getTheme())
  const listeners = new Set<(scheme: ResolvedScheme) => void>()
  let disposeContext: (() => void) | null = null

  const handleChange = (snapshot: ThemeStateLike): void => {
    const next = schemeOf(snapshot)
    if (next === last) {
      return
    }
    last = next
    for (const listener of [...listeners]) {
      listener(next)
    }
  }

  return {
    getScheme() {
      const next = schemeOf(host.theme.getTheme())
      last = next
      return next
    },
    setScheme(scheme) {
      host.theme.setTheme(scheme)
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
 * @returns 不发出变化通知、切换为空操作的主题来源。
 */
export function createStaticThemeSource(scheme: ResolvedScheme): ThemeSource {
  return {
    getScheme: () => scheme,
    setScheme: () => {
      // 静态来源没有可切换的宿主。
    },
    subscribe: () => () => {
      // 静态来源没有变化源，取消订阅为空操作。
    },
  }
}
