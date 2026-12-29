import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'

import { GROUPS } from '../catalog.ts'
import { fallbackTranslate } from '../i18n/index.ts'
import type { TFunction } from '../i18n/index.ts'
import {
  beginDraft,
  cancelPreviewReveal,
  discardDraft,
  getColors,
  hasPending,
  resetColors,
  setPreviewScope,
  subscribeColors,
} from '../state.ts'
import type { ColorMap } from '../types.ts'
import { AccentPreview } from './AccentPreview.tsx'
import { ColorRow } from './ColorRow.tsx'

/** 设置面板正文的属性；`t` 由 DSH slot 注入，测试可省略以使用中文字典。 */
export interface AccentSectionProps {
  readonly t?: TFunction
}

/**
 * 设置面板正文：标题、全部设置的预览、分组取色与恢复默认。
 * 组件通过槽位拿到框架注入的 `t`，语言切换时随 locale 修订自动重渲染。
 */
export function AccentSection(props: AccentSectionProps): ReactElement {
  const t = props.t ?? fallbackTranslate
  const [colors, setColorsState] = useState<ColorMap>(() => getColors())
  const sectionRef = useRef<HTMLDivElement | null>(null)
  // 未应用状态由「当前渲染的配色」与模块里的已应用配色比较得出。
  const dirty = hasPending(colors)

  // 面板打开期间跟随待应用配色变更（取色、恢复默认、应用后的复位）。
  useEffect(() => {
    const unsubscribe = subscribeColors((next) => {
      setColorsState(next)
    })
    return unsubscribe
  }, [])

  // 面板挂载：从已应用配色开始编辑，并把待应用变量限定在面板作用域内；
  // 关闭面板时丢弃未应用的修改，下一次打开重新从已应用配色开始。
  useEffect(() => {
    beginDraft()
    setColorsState(getColors())
    setPreviewScope(sectionRef.current)
    return () => {
      cancelPreviewReveal()
      setPreviewScope(null)
      discardDraft()
    }
  }, [])

  return (
    <div className="dsh-accent-section" ref={sectionRef}>
      <div className="dsh-accent-head">
        <h2 className="dsh-accent-title">{t('title')}</h2>
        <p className="dsh-accent-desc">{t('desc')}</p>
      </div>
      <AccentPreview t={t} dirty={dirty} />
      {GROUPS.map(group => (
        <section className="dsh-accent-group" key={group.id}>
          <div className="dsh-accent-group-head">
            <h3 className="dsh-accent-group-title">{t(group.titleKey)}</h3>
            <p className="dsh-accent-group-desc">{t(group.descKey)}</p>
          </div>
          {group.items.map(item => (
            <ColorRow key={item.id} item={item} value={colors[item.id]} t={t} />
          ))}
        </section>
      ))}
      <div className="dsh-accent-footer">
        <button className="dsh-accent-button" type="button" onClick={resetColors}>
          {t('button.resetAll')}
        </button>
        <span className="dsh-accent-footer-hint">{t('footer.hint')}</span>
      </div>
    </div>
  )
}
