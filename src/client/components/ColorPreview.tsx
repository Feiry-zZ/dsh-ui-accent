import type { ReactElement, RefObject } from 'react'

import { PREVIEW_ROWS } from '../catalog.ts'
import type { TFunction } from '../i18n/index.ts'
import type { ResolvedScheme } from '../types.ts'
import { useAccentStore } from './AccentStoreContext.tsx'

/** 可独立展示浅色或深色底色的预览画布属性。 */
export interface ColorPreviewProps {
  readonly t: TFunction
  readonly scheme: ResolvedScheme
  readonly bodyRef?: RefObject<HTMLDivElement | null>
}

/**
 * 配色效果预览画布：渲染全部文字样例与 17 条行样例。
 * 草稿色变量由面板作用域提供，null 时由所选预览底色的原生令牌回落。
 */
export function ColorPreview({ t, scheme, bodyRef }: ColorPreviewProps): ReactElement {
  const store = useAccentStore()
  return (
    <div
      className="dsh-accent-preview-body"
      data-preview-scheme={scheme}
      data-accent-preview-canvas=""
      ref={bodyRef}
      role="group"
      aria-label={t('preview.canvas.aria')}
    >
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
          style={{ color: store.previewColor(row.id) }}
        >
          <span className="dsh-accent-pv-dot" />
          <span className="dsh-accent-pv-label">{t(row.labelKey)}</span>
          <span className="dsh-accent-pv-sep">·</span>
          <span className="dsh-accent-pv-summary">{t(row.summaryKey)}</span>
        </div>
      ))}
    </div>
  )
}
