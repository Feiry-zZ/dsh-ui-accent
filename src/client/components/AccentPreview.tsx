import { useEffect, useRef } from 'react'
import type { ReactElement } from 'react'

import { PREVIEW_ROWS } from '../catalog.ts'
import { PREVIEW_SCROLL_MARGIN_PX } from '../constants.ts'
import type { TFunction } from '../i18n/index.ts'
import { applyDraft, previewColor, subscribePreview } from '../state.ts'
import type { AccentKey } from '../types.ts'

/** 效果预览面板的属性。 */
export interface AccentPreviewProps {
  readonly t: TFunction
  readonly dirty: boolean
}

/**
 * 效果预览：列举全部 20 项设置，正文区域可独立滚动。
 * 标题行右侧常驻「应用」按钮；预览使用待应用配色，只影响面板作用域。
 */
export function AccentPreview({ t, dirty }: AccentPreviewProps): ReactElement {
  const bodyRef = useRef<HTMLDivElement | null>(null)

  // 订阅取色事件：取色停顿后把刚改动的分类样例滚入预览可视区。
  useEffect(() => {
    /** 已定位过的样例行：缓存下来，避免每次取色都 querySelector 触发样式重算。 */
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
      // 样例已经完整可见时不滚动，避免无意义的滚动与重绘。
      const bodyRect = body.getBoundingClientRect()
      const rowRect = target.getBoundingClientRect()
      if (rowRect.top >= bodyRect.top && rowRect.bottom <= bodyRect.bottom) {
        return
      }
      body.scrollTop += rowRect.top - bodyRect.top - PREVIEW_SCROLL_MARGIN_PX
    })
  }, [])

  return (
    <div className="dsh-accent-preview">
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
            onClick={() => {
              applyDraft()
            }}
          >
            {t('button.apply')}
          </button>
        </span>
      </div>
      <div className="dsh-accent-preview-body" ref={bodyRef}>
        <h4 className="dsh-accent-pv-heading" data-accent-preview="heading">
          {t('item.heading.label')}
        </h4>
        <p className="dsh-accent-pv-text" data-accent-preview="strong">
          {t('preview.plainBefore')}
          <strong className="dsh-accent-pv-strong">{t('preview.bold')}</strong>
          {t('preview.plainAfter')}
        </p>
        <p className="dsh-accent-pv-text" data-accent-preview="inlineCode">
          {t('preview.codeBefore')}{' '}
          <code className="dsh-accent-pv-code">docs/release/2026-11-13/README.md</code>{' '}
          {t('preview.codeAfter')}
        </p>
        {PREVIEW_ROWS.map(row => (
          <div
            key={row.id}
            className="dsh-accent-pv-row"
            data-accent-preview={row.id}
            style={{ color: previewColor(row.id) }}
          >
            <span className="dsh-accent-pv-dot" />
            <span className="dsh-accent-pv-label">{t(row.labelKey)}</span>
            <span className="dsh-accent-pv-sep">·</span>
            <span className="dsh-accent-pv-summary">{t(row.summaryKey)}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
