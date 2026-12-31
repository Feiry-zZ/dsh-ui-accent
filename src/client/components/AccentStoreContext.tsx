import { createContext, useContext } from 'react'
import type { ReactElement, ReactNode } from 'react'

import type { AccentStore } from '../store/types.ts'

const AccentStoreContext = createContext<AccentStore | null>(null)

/** 向设置面板子树提供当前插件激活的状态实例。 */
export interface AccentStoreProviderProps {
  readonly store: AccentStore
  readonly children: ReactNode
}

/**
 * 把状态实例放入 React 上下文；提供者不创建、缓存或释放实例。
 * @param props - 当前状态实例与子组件。
 * @returns 带上下文的 React 元素。
 */
export function AccentStoreProvider({ store, children }: AccentStoreProviderProps): ReactElement {
  return (
    <AccentStoreContext.Provider value={store}>
      {children}
    </AccentStoreContext.Provider>
  )
}

/**
 * 读取当前设置面板的状态实例；缺失提供者时立即报错，不创建默认单例。
 * @returns 当前插件激活的状态实例。
 */
export function useAccentStore(): AccentStore {
  const store = useContext(AccentStoreContext)
  if (store === null) {
    throw new Error('AccentStoreProvider 缺失：设置面板必须使用当前插件激活的状态实例')
  }
  return store
}
