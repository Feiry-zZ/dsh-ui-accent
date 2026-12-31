import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'

import { GROUPS } from '../catalog.ts'
import { SUPPORTED_LOCALES, fallbackTranslate } from '../i18n/index.ts'
import type { TFunction } from '../i18n/index.ts'
import {
  applyDraft,
  beginDraft,
  cancelPreviewReveal,
  discardDraft,
  getStateSnapshot,
  revertAllDraft,
  selectTemplate,
  setPreviewScheme,
  setPreviewScope,
  subscribeState,
} from '../state.ts'
import type { AccentStateSnapshot } from '../state.ts'
import { AccentPreview } from './AccentPreview.tsx'
import { ColorRow } from './ColorRow.tsx'
import { TemplateDialogs } from './TemplateDialogs.tsx'
import type { TemplateDialogState } from './TemplateDialogs.tsx'
import { TemplateSection } from './TemplateSection.tsx'

/** 设置面板正文的属性；`t` 与 `locale` 由 DSH slot 注入，测试可省略以使用中文兜底。 */
export interface AccentSectionProps {
  readonly t?: TFunction
  readonly locale?: string
}

/**
 * 读取 DSH 语言服务同步到文档上的当前语言；独立测试/SSR 缺少语言标记时使用中文。
 * @returns 支持的语言标识或 zh。
 */
function documentLocale(): string {
  if (typeof document === 'undefined') {
    return 'zh'
  }
  const base = document.documentElement.lang.toLowerCase().split('-')[0] ?? ''
  return SUPPORTED_LOCALES.find(locale => locale === base) ?? 'zh'
}

/**
 * 设置面板正文：模板工具栏、效果预览、分组取色与模板/颜色操作。
 * 组件只订阅状态快照并调用状态层动作，不直接接触 localStorage 或主题 DOM。
 */
export function AccentSection(props: AccentSectionProps): ReactElement {
  const t = props.t ?? fallbackTranslate
  const locale = props.locale ?? documentLocale()
  const [snapshot, setSnapshot] = useState<AccentStateSnapshot>(() => getStateSnapshot())
  const [dialog, setDialog] = useState<TemplateDialogState>(null)
  const sectionRef = useRef<HTMLDivElement | null>(null)

  // 面板打开期间跟随模板、主题、草稿与预览底色变化。
  useEffect(() => subscribeState(setSnapshot), [])

  // 面板挂载：从当前最终主题的模板已应用色板开始编辑；
  // 关闭面板时丢弃未应用的颜色修改，不改模板库与选择。
  useEffect(() => {
    beginDraft()
    setPreviewScope(sectionRef.current)
    setSnapshot(getStateSnapshot())
    return () => {
      cancelPreviewReveal()
      setPreviewScope(null)
      discardDraft()
    }
  }, [])

  const onSelect = (id: string): void => {
    const outcome = selectTemplate(id)
    if (outcome === 'confirm-required') {
      setDialog({ kind: 'switch', id })
    }
  }

  return (
    <div className="dsh-accent-section" ref={sectionRef}>
      <div className="dsh-accent-head">
        <h2 className="dsh-accent-title">{t('title')}</h2>
        <p className="dsh-accent-desc">{t('desc')}</p>
      </div>

      <TemplateSection
        snapshot={snapshot}
        locale={locale}
        t={t}
        onSelect={onSelect}
        onNew={() => { setDialog({ kind: 'create' }) }}
        onRename={() => { setDialog({ kind: 'rename', id: snapshot.currentTemplateId }) }}
        onDelete={() => { setDialog({ kind: 'delete', id: snapshot.currentTemplateId }) }}
        onReset={() => { setDialog({ kind: 'reset', id: snapshot.currentTemplateId }) }}
      />

      <AccentPreview
        t={t}
        dirty={snapshot.dirty}
        previewScheme={snapshot.previewScheme}
        onApply={applyDraft}
        onPreviewScheme={setPreviewScheme}
      />

      {GROUPS.map(group => (
        <section className="dsh-accent-group" key={group.id}>
          <div className="dsh-accent-group-head">
            <h3 className="dsh-accent-group-title">{t(group.titleKey)}</h3>
            <p className="dsh-accent-group-desc">{t(group.descKey)}</p>
          </div>
          {group.items.map(item => (
            <ColorRow
              key={item.id}
              item={item}
              value={snapshot.colors[item.id]}
              appliedValue={snapshot.appliedColors[item.id]}
              t={t}
            />
          ))}
        </section>
      ))}

      <div className="dsh-accent-footer">
        <button
          className="dsh-accent-button"
          type="button"
          disabled={!snapshot.dirty}
          onClick={revertAllDraft}
        >
          {t('button.revertAll')}
        </button>
        <span className="dsh-accent-footer-hint">{t('footer.templates')}</span>
      </div>

      <TemplateDialogs
        dialog={dialog}
        snapshot={snapshot}
        locale={locale}
        t={t}
        onClose={() => { setDialog(null) }}
      />

    </div>
  )
}
