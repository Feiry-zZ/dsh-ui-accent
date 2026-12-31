import { cssVarName } from '../colors.ts'
import type { VisualEffects } from '../store/types.ts'

/**
 * 创建面板预览与浏览器的视觉副作用适配器。
 * @returns 可取消调度的视觉端口。
 */
export function createBrowserVisualEffects(): VisualEffects {
  return {
    applyScope(scope, colors, keys) {
      for (const key of keys) {
        const property = cssVarName(key)
        const value = colors[key]
        if (value === null) {
          scope.style.removeProperty(property)
        } else {
          scope.style.setProperty(property, value)
        }
      }
    },
    requestFrame(callback) {
      if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
        const frame = window.requestAnimationFrame(() => {
          callback()
        })
        return () => {
          window.cancelAnimationFrame(frame)
        }
      }
      const timer = setTimeout(callback, 0)
      return () => {
        clearTimeout(timer)
      }
    },
    requestTimeout(callback, delayMs) {
      const timer = setTimeout(callback, delayMs)
      return () => {
        clearTimeout(timer)
      }
    },
  }
}
