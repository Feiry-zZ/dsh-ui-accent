import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'

import { PREVIEW_SCROLL_MARGIN_PX } from '../constants.ts'
import type { TFunction } from '../i18n/index.ts'
import type { AccentKey, ResolvedScheme } from '../types.ts'
import { useAccentStore } from './AccentStoreContext.tsx'
import { ColorPreview } from './ColorPreview.tsx'

/** 效果预览面板的属性。 */
export interface AccentPreviewProps {
  readonly t: TFunction
  readonly dirty: boolean
  readonly scheme: ResolvedScheme
  readonly onApply: () => void
}

/**
 * 效果预览：标题行常驻“应用”按钮，底色与原色令牌始终跟随当前 DSH 最终主题。
 */
export function AccentPreview({
  t,
  dirty,
  scheme,
  onApply,
}: AccentPreviewProps): ReactElement {
  const bodyRef = useRef<HTMLDivElement | null>(null)
  const store = useAccentStore()

  // 订阅取色事件：取色停顿后把刚改动的分类样例滚入预览可视区。
  useEffect(() => {
    const nodes = new Map<AccentKey, Element>()
    return store.subscribePreview((id) => {
      const body = bodyRef.current
      if (body === null) {
        return
      }
      let target = nodes.get(id)
      if (target === undefined || !target.isConnected) {
        const found = body.querySelector(`[data-accent-preview="${id}"]`)
        if (found === null) {
          return
        }
        target = found
        nodes.set(id, found)
      }
      const bodyRect = body.getBoundingClientRect()
      const rowRect = target.getBoundingClientRect()
      if (rowRect.top >= bodyRect.top && rowRect.bottom <= bodyRect.bottom) {
        return
      }
      body.scrollTop += rowRect.top - bodyRect.top - PREVIEW_SCROLL_MARGIN_PX
    })
  }, [store])

  return (
    <div className="dsh-accent-preview" data-preview-scheme={scheme}>
      <div className="dsh-accent-preview-head">
        <span className="dsh-accent-preview-title">{t('preview.title')}</span>
        <span className="dsh-accent-preview-actions">
          {/* 未应用状态播报：只在 dirty 翻转时更新文本，避免重复叨扰。 */}
          <span className="dsh-accent-sr-only" aria-live="polite">
            {dirty ? t('apply.pending') : ''}
          </span>
          <button
            className="dsh-accent-apply"
            type="button"
            disabled={!dirty}
            aria-label={t('apply.aria')}
            onClick={onApply}
          >
            {t('button.apply')}
          </button>
        </span>
      </div>
      <ColorPreview t={t} scheme={scheme} bodyRef={bodyRef} />
    </div>
  )
}
