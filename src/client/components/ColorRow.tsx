import type { ChangeEvent, ReactElement } from 'react'

import type { AccentItem } from '../catalog.ts'
import type { TFunction } from '../i18n/index.ts'
import { revertColor, setColor, useNativeColor } from '../state.ts'
import type { ColorValue } from '../types.ts'
import { HexField } from './HexField.tsx'

/** 原色状态下颜色选择器的中性占位色，不是任何模板的配色值。 */
const NEUTRAL_SWATCH = '#808080'

/** 单个分类取色行的属性。 */
export interface ColorRowProps {
  readonly item: AccentItem
  readonly value: ColorValue
  readonly appliedValue: ColorValue
  readonly t: TFunction
}

/**
 * 单个分类取色行：取色器、十六进制输入、还原与使用原色。
 * 值为 null 表示该分类不覆盖、跟随 DSH 原色；颜色控件只显示中性“原色”状态。
 */
export function ColorRow({ item, value, appliedValue, t }: ColorRowProps): ReactElement {
  const isOriginal = value === null
  const unchanged = value === appliedValue
  const label = t(item.labelKey)

  return (
    <div className="dsh-accent-row">
      <div className="dsh-accent-row-text">
        <span className="dsh-accent-row-label">
          {label}
          {isOriginal ? <span className="dsh-accent-badge">{t('color.original.badge')}</span> : null}
        </span>
        <span className="dsh-accent-row-hint">{t(item.hintKey)}</span>
      </div>
      <div className="dsh-accent-row-controls">
        <input
          className={isOriginal ? 'dsh-accent-swatch is-original' : 'dsh-accent-swatch'}
          type="color"
          value={value ?? NEUTRAL_SWATCH}
          aria-label={`${label} ${isOriginal ? t('color.original.badge') : t('swatch.ariaSuffix')}`}
          // 取色器拖动只更新待应用配色与预览，不碰当前模板、页面与存储。
          onChange={(event: ChangeEvent<HTMLInputElement>) => {
            setColor(item.id, event.target.value)
          }}
        />
        <HexField
          value={value}
          onCommit={(next: string) => {
            setColor(item.id, next)
          }}
          t={t}
        />
        <button
          className="dsh-accent-reset"
          type="button"
          disabled={unchanged}
          onClick={() => {
            revertColor(item.id)
          }}
        >
          {t('button.revert')}
        </button>
        <button
          className="dsh-accent-reset"
          type="button"
          disabled={isOriginal}
          onClick={() => {
            useNativeColor(item.id)
          }}
        >
          {t('button.useOriginal')}
        </button>
      </div>
    </div>
  )
}
