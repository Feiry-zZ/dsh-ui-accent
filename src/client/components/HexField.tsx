import { useState } from 'react'
import type { ChangeEvent, KeyboardEvent, ReactElement } from 'react'

import { sanitizeColor } from '../colors.ts'
import type { TFunction } from '../i18n/index.ts'

/** 十六进制颜色输入框的属性。 */
export interface HexFieldProps {
  readonly value: string | null
  readonly onCommit: (value: string | null) => void
  readonly t: TFunction
}

/**
 * 十六进制输入框：允许手动输入，失焦或回车时提交；空或仅空白提交为原色（null），非法非空输入回滚到当前值。
 * 未编辑时直接展示外部颜色，省掉“同步草稿”的额外渲染，拖动取色时不额外重渲染。
 */
export function HexField({ value, onCommit, t }: HexFieldProps): ReactElement {
  // null 表示当前没有在编辑，输入框显示外部颜色并跟随取色器实时变化。
  const [typed, setTyped] = useState<string | null>(null)
  const editing = typed !== null

  /** 提交输入：空值表示原色，合法则回调，非法则回滚到外部颜色。 */
  const commit = (): void => {
    if (!editing) {
      return
    }
    const raw = typed
    setTyped(null)
    if (raw.trim() === '') {
      onCommit(null)
      return
    }
    const next = sanitizeColor(raw)
    if (next === null) {
      return
    }
    onCommit(next)
  }

  return (
    <input
      className="dsh-accent-hex"
      value={typed ?? value ?? ''}
      placeholder={value === null ? t('hex.originalPlaceholder') : undefined}
      spellCheck={false}
      aria-label={t('hex.aria')}
      onChange={(event: ChangeEvent<HTMLInputElement>) => {
        setTyped(event.target.value)
      }}
      onBlur={commit}
      onKeyDown={(event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit()
          event.currentTarget.blur()
        }
      }}
    />
  )
}
