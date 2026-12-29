import { ACCENT_KEYS, DEFAULTS, cssVarName, getSwatch, loadColors, sanitizeColor, saveColors } from './colors.ts'
import { REVEAL_DELAY_MS } from './constants.ts'
import type { AccentKey, ColorListener, ColorMap, ColorValue, PreviewListener } from './types.ts'

/** 面板作用域仅需要 CSS 变量的读写能力，便于测试注入轻量替身。 */
export interface PreviewScopeStyle {
  setProperty(property: string, value: string): void
  removeProperty(property: string): void
}

/** 预览作用域元素（或测试替身）需要满足的最小结构。 */
export interface PreviewScope {
  readonly style: PreviewScopeStyle
}

/** 已应用配色：写入页面根元素并持久化，只有用户点击「应用」才会变化。 */
let applied: ColorMap = loadColors()

/** 待应用配色：面板里正在编辑的副本，只驱动预览；关闭面板时丢弃。 */
let draft: ColorMap = { ...applied }

/** 预览作用域元素：面板挂载时绑定，draft 变量写在这里而不是根元素。 */
let previewScope: PreviewScope | null = null

/** 订阅者集合：设置面板打开期间接收配色变更。 */
const listeners = new Set<ColorListener>()

/** 预览滚动订阅者：取色后把对应样例行滚入可视区，保证即时可见。 */
const previewListeners = new Set<PreviewListener>()

/** 待写入的变量键：拖动取色时把高频事件攒起来，每帧只刷一次面板作用域。 */
let visualKeys = new Set<AccentKey>()

/** 已排期的视觉刷新句柄（requestAnimationFrame 返回值）。 */
let visualFrame: number | null = null

/** 预览自动滚动的延迟句柄：取色停顿后才滚动，拖动过程中不做布局查询。 */
let revealTimer: ReturnType<typeof setTimeout> | null = null

/** 本轮最后改动的分类键，停顿后用于定位预览样例。 */
let revealTargetId: AccentKey | null = null

/**
 * 把已应用配色写入根元素的 CSS 变量，样式表据此实时生效。
 * 值为 null 的分类移除变量并去掉对应开关属性，让页面回到 DSH 原色。
 * @param keys - 只刷新这些分类（应用时只写变化的变量）；省略表示整表刷新。
 */
export function applyColors(keys?: readonly AccentKey[]): void {
  // 非浏览器环境（例如服务端渲染预览）没有 document，直接跳过。
  if (typeof document === 'undefined') {
    return
  }
  const root = document.documentElement
  const targets = keys ?? ACCENT_KEYS
  for (const key of targets) {
    const value = applied[key]
    if (value === null) {
      root.style.removeProperty(cssVarName(key))
    } else {
      root.style.setProperty(cssVarName(key), value)
    }
  }
  // 思考行的覆盖样式以 html 上的属性为开关，默认保留主题原色。
  if (targets.includes('think')) {
    if (applied.think === null) {
      root.removeAttribute('data-dsh-accent-think')
    } else {
      root.setAttribute('data-dsh-accent-think', '')
    }
  }
  // 整表刷新时补一次总开关属性，让页面知道插件已经接管配色。
  if (keys === undefined) {
    root.setAttribute('data-dsh-accent', 'on')
  }
}

/**
 * 把待应用配色写到面板作用域元素上，只影响预览区域。
 * @param keys - 待刷新的分类键；面板未挂载时不做任何事。
 */
function applyDraftToScope(keys: Iterable<AccentKey>): void {
  const scope = previewScope
  if (scope === null) {
    return
  }
  for (const key of keys) {
    const value = draft[key]
    if (value === null) {
      scope.style.removeProperty(cssVarName(key))
    } else {
      scope.style.setProperty(cssVarName(key), value)
    }
  }
}

/**
 * 绑定或解绑预览作用域：挂载时把整份 draft 刷到面板节点上，卸载时解绑。
 * @param element - 面板根节点或轻量测试替身，null 表示面板已卸载。
 */
export function setPreviewScope(element: PreviewScope | null): void {
  previewScope = element
  if (element !== null) {
    applyDraftToScope(ACCENT_KEYS)
  }
}

/**
 * 取消已排期的视觉刷新，避免卸载后还写样式。
 */
function cancelVisual(): void {
  if (visualFrame !== null) {
    if (typeof window !== 'undefined' && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(visualFrame)
    }
    visualFrame = null
  }
}

/** 立即把攒下的颜色写进面板作用域并通知面板重渲染。 */
function flushVisual(): void {
  cancelVisual()
  const keys = visualKeys
  visualKeys = new Set<AccentKey>()
  // 没有待刷新项时不做任何样式重算。
  if (keys.size === 0) {
    return
  }
  applyDraftToScope(keys)
  emitColors()
}

/**
 * 排一次视觉刷新：一帧内的多次取色合并为一次作用域变量写入与一次面板重渲染。
 * 这里只写面板作用域，绝不写根元素；根元素只由 applyDraft 写入。
 * @param id - 本次改动的分类键。
 */
function scheduleVisual(id: AccentKey): void {
  visualKeys.add(id)
  // 已经排过帧就只累积变化，等这一帧统一写入。
  if (visualFrame !== null) {
    return
  }
  if (typeof window !== 'undefined' && typeof window.requestAnimationFrame === 'function') {
    visualFrame = window.requestAnimationFrame(flushVisual)
    return
  }
  // 没有 requestAnimationFrame 的环境（例如自测）直接同步刷新。
  flushVisual()
}

/** 立即定位预览：取色停顿或面板卸载时调用。 */
function flushPreviewReveal(): void {
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
    revealTimer = null
  }
  const id = revealTargetId
  revealTargetId = null
  if (id !== null) {
    notifyPreview(id)
  }
}

/**
 * 延迟定位预览：拖动取色时只在停顿后滚动一次。
 * 拖动过程中逐事件滚动预览会强制同步重排，是卡顿的主因。
 * @param id - 本次改动的分类键。
 */
function schedulePreviewReveal(id: AccentKey): void {
  revealTargetId = id
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
  }
  revealTimer = setTimeout(flushPreviewReveal, REVEAL_DELAY_MS)
}

/** 取消待执行的预览定位，面板卸载时调用。 */
export function cancelPreviewReveal(): void {
  if (revealTimer !== null) {
    clearTimeout(revealTimer)
    revealTimer = null
  }
  revealTargetId = null
}

/** 通知所有订阅者待应用配色已变化；每次都发新对象，应用后按钮状态才能立刻复位。 */
function emitColors(): void {
  for (const listener of listeners) {
    listener({ ...draft })
  }
}

/**
 * 通知所有预览滚动订阅者：某分类刚被取色。
 * @param id - 刚改动的分类键。
 */
function notifyPreview(id: AccentKey): void {
  for (const listener of previewListeners) {
    listener(id)
  }
}

/**
 * 订阅预览滚动事件。
 * @param listener - 取色后的回调，参数为分类键。
 * @returns 取消订阅函数。
 */
export function subscribePreview(listener: PreviewListener): () => void {
  previewListeners.add(listener)
  return () => {
    previewListeners.delete(listener)
  }
}

/**
 * 修改单个分类的待应用颜色：只更新 draft 与预览，不写根元素、不落盘。
 * @param id - 分类键名（DEFAULTS 的键）。
 * @param value - 新颜色值；传 null 表示恢复原色（不覆盖）。
 */
export function setColor(id: AccentKey, value: ColorValue): void {
  const next = value === null ? null : sanitizeColor(value)
  // 非法值或颜色未变化时不产生任何副作用。
  if (value !== null && next === null) {
    return
  }
  if (draft[id] === next) {
    return
  }
  const updated: ColorMap = { ...draft }
  updated[id] = next
  draft = updated
  scheduleVisual(id)
  schedulePreviewReveal(id)
}

/**
 * 待应用配色与已应用配色的差异键。
 * @returns 差异分类键列表。
 */
export function dirtyKeys(): AccentKey[] {
  return ACCENT_KEYS.filter(key => draft[key] !== applied[key])
}

/**
 * 判断一份配色相对已应用配色是否有差异（供面板派生按钮状态）。
 * @param colors - 待比较的配色表。
 * @returns 存在任意差异时为 true。
 */
export function hasPending(colors: ColorMap): boolean {
  return ACCENT_KEYS.some(key => colors[key] !== applied[key])
}

/** 面板挂载：从已应用配色开始编辑。 */
export function beginDraft(): void {
  draft = { ...applied }
}

/** 面板卸载：丢弃未应用的修改。 */
export function discardDraft(): void {
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  draft = { ...applied }
}

/**
 * 应用待应用配色：一次写入全部差异键、落盘并通知面板刷新。
 * 这是根元素唯一的业务写入路径。
 * @returns 本次写入的分类键；没有差异时为空数组。
 */
export function applyDraft(): AccentKey[] {
  const keys = dirtyKeys()
  if (keys.length === 0) {
    return []
  }
  applied = { ...draft }
  applyColors(keys)
  saveColors(applied)
  emitColors()
  return keys
}

/** 全部恢复默认：只修改待应用配色，仍需点「应用」才生效。 */
export function resetColors(): void {
  draft = { ...DEFAULTS }
  // 重置是一次性操作：整表刷新面板作用域，预览不因重置而滚动。
  cancelVisual()
  visualKeys = new Set<AccentKey>()
  applyDraftToScope(ACCENT_KEYS)
  emitColors()
}

/**
 * 订阅配色变更。
 * @param listener - 配色变化后的回调。
 * @returns 取消订阅函数。
 */
export function subscribeColors(listener: ColorListener): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/**
 * 读取待应用配色表的副本，供面板初始状态使用。
 * @returns draft 的浅拷贝。
 */
export function getColors(): ColorMap {
  return { ...draft }
}

/**
 * 读取已应用配色表的副本，用于判断未应用状态。
 * @returns applied 的浅拷贝。
 */
export function getAppliedColors(): ColorMap {
  return { ...applied }
}

/**
 * 预览行颜色：已取色用变量，未覆盖时回落到占位色（不再写死具体颜色）。
 * @param id - 分类键名。
 * @returns 可直接放进内联 style 的 CSS 颜色表达式。
 */
export function previewColor(id: AccentKey): string {
  return 'var(' + cssVarName(id) + ', ' + getSwatch(id) + ')'
}
