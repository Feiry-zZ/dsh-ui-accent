import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'

import { PREVIEW_SCROLL_MARGIN_PX } from '../constants.ts'
import type { TFunction } from '../i18n/index.ts'
import { previewSchemeLabelKey } from '../template-labels.ts'
import { subscribePreview } from '../state.ts'
import type { AccentKey, ResolvedScheme } from '../types.ts'
import { ColorPreview } from './ColorPreview.tsx'

/** 效果预览面板的属性。 */
export interface AccentPreviewProps {
  readonly t: TFunction
  readonly dirty: boolean
  readonly previewScheme: ResolvedScheme
  readonly onApply: () => void
  readonly onPreviewScheme: (scheme: ResolvedScheme) => void
}

/**
 * 效果预览：标题行常驻“应用”按钮和独立预览底色切换；草稿色只作用于面板作用域。
 */
export function AccentPreview({
  t,
  dirty,
  previewScheme,
  onApply,
  onPreviewScheme,
}: AccentPreviewProps): ReactElement {
  const bodyRef = useRef<HTMLDivElement | null>(null)

  // 订阅取色事件：取色停顿后把刚改动的分类样例滚入预览可视区。
  useEffect(() => {
    const nodes = new Map<AccentKey, Element>()
    return subscribePreview((id) => {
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
  }, [])

  return (
    <div className="dsh-accent-preview" data-preview-scheme={previewScheme}>
      <div className="dsh-accent-preview-head">
        <span className="dsh-accent-preview-title">{t('preview.title')}</span>
        <span className="dsh-accent-preview-actions">
          <span
            className="dsh-accent-scheme-toggle"
            role="group"
            aria-label={t('preview.scheme.label')}
          >
            {(['light', 'dark'] as const).map(scheme => (
              <button
                key={scheme}
                type="button"
                className="dsh-accent-scheme-button"
                aria-pressed={previewScheme === scheme}
                onClick={() => {
                  onPreviewScheme(scheme)
                }}
              >
                {t(previewSchemeLabelKey(scheme))}
              </button>
            ))}
          </span>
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
      <ColorPreview t={t} scheme={previewScheme} bodyRef={bodyRef} />
    </div>
  )
}
