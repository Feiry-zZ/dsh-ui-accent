import type { ChangeEvent, ReactElement } from 'react'

import type { AccentItem } from '../catalog.ts'
import { DEFAULTS, getSwatch } from '../colors.ts'
import type { TFunction } from '../i18n/index.ts'
import { setColor } from '../state.ts'
import type { ColorValue } from '../types.ts'
import { HexField } from './HexField.tsx'

/** 单个分类取色行的属性。 */
export interface ColorRowProps {
  readonly item: AccentItem
  readonly value: ColorValue
  readonly t: TFunction
}

/**
 * 单个分类的取色行：色块、十六进制输入与恢复默认按钮。
 * 值为 null 表示该分类不覆盖、跟随 DSH 默认（用占位色展示并标注徽标）。
 */
export function ColorRow({ item, value, t }: ColorRowProps): ReactElement {
  const isOriginal = value === null
  // 控件需要一个具体色值：未覆盖时用占位色展示，但不写入页面。
  const swatch = value === null ? getSwatch(item.id) : value
  const label = t(item.labelKey)

  return (
    <div className="dsh-accent-row">
      <div className="dsh-accent-row-text">
        <span className="dsh-accent-row-label">
          {label}
          {isOriginal && item.badgeKey !== undefined ? (
            <span className="dsh-accent-badge">{t(item.badgeKey)}</span>
          ) : null}
        </span>
        <span className="dsh-accent-row-hint">{t(item.hintKey)}</span>
      </div>
      <div className="dsh-accent-row-controls">
        <input
          className="dsh-accent-swatch"
          type="color"
          value={swatch}
          aria-label={`${label} ${t('swatch.ariaSuffix')}`}
          // 取色器拖动会连续触发 onChange，只更新待应用配色与预览，不碰会话与存储。
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setColor(item.id, event.target.value)
          }}
        />
        <HexField
          value={swatch}
          onCommit={(next: string) => {
            setColor(item.id, next)
          }}
          t={t}
        />
        <button
          className="dsh-accent-reset"
          type="button"
          onClick={() => {
            setColor(item.id, DEFAULTS[item.id])
          }}
        >
          {t('button.default')}
        </button>
      </div>
    </div>
  )
}
