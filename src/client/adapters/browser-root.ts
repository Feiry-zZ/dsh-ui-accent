import { ACCENT_KEYS, cloneColors, cssVarName } from '../colors.ts'
import type { RootSurface } from '../store/types.ts'
import type { ColorMap } from '../types.ts'

/**
 * 创建页面根元素写入器；记录本实例实际写入的属性和变量，释放时只撤销这些内容。
 * @returns 面向当前文档根元素的写入端口。
 */
export function createBrowserRootSurface(): RootSurface {
  const root = typeof document === 'undefined' ? null : document.documentElement
  const ownedProperties = new Set<string>()
  let previous: ColorMap | null = null
  let ownsAccentAttribute = false
  let thinkEnabled = false
  let disposed = false

  return {
    apply(colors, force = false) {
      if (disposed) {
        return
      }
      const keys = force || previous === null
        ? ACCENT_KEYS
        : ACCENT_KEYS.filter(key => colors[key] !== previous?.[key])
      if (root !== null) {
        for (const key of keys) {
          const property = cssVarName(key)
          const value = colors[key]
          if (value === null) {
            root.style.removeProperty(property)
            ownedProperties.delete(property)
          } else {
            root.style.setProperty(property, value)
            ownedProperties.add(property)
          }
        }
        if (force || previous === null || keys.includes('think')) {
          if (colors.think === null) {
            root.removeAttribute('data-dsh-accent-think')
            thinkEnabled = false
          } else {
            root.setAttribute('data-dsh-accent-think', '')
            thinkEnabled = true
          }
        }
        if (force || previous === null) {
          root.setAttribute('data-dsh-accent', 'on')
          ownsAccentAttribute = true
        }
      }
      previous = cloneColors(colors)
    },
    dispose() {
      if (disposed) {
        return
      }
      disposed = true
      if (root !== null) {
        for (const property of ownedProperties) {
          root.style.removeProperty(property)
        }
        if (thinkEnabled) {
          root.removeAttribute('data-dsh-accent-think')
        }
        if (ownsAccentAttribute) {
          root.removeAttribute('data-dsh-accent')
        }
      }
      ownedProperties.clear()
      previous = null
    },
  }
}
