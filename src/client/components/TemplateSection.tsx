import { useId } from 'react'
import type { ReactElement } from 'react'

import type { TFunction } from '../i18n/index.ts'
import {
  formatMessage,
  schemeLabelKey,
  sourceLabelKey,
  templateTheme,
  themeLabelKey,
} from '../template-labels.ts'
import { resolvePaletteKey, templateDisplayName } from '../template-domain.ts'
import type { AccentStateSnapshot } from '../state.ts'

/** 模板工具栏属性：只读快照与显式动作回调。 */
export interface TemplateSectionProps {
  readonly snapshot: AccentStateSnapshot
  readonly locale: string
  readonly t: TFunction
  readonly onSelect: (id: string) => void
  readonly onNew: () => void
  readonly onRename: () => void
  readonly onDelete: () => void
  readonly onReset: () => void
}

/**
 * 设置面板顶部的模板工具栏：当前模板、双主题摘要、来源/范围徽标与保存目标。
 */
export function TemplateSection({
  snapshot,
  locale,
  t,
  onSelect,
  onNew,
  onRename,
  onDelete,
  onReset,
}: TemplateSectionProps): ReactElement {
  const selectId = useId()
  const current = snapshot.currentTemplate
  const nameOf = (id: string): string => {
    const view = snapshot.templates.find(template => template.id === id)
    return view === undefined ? id : templateDisplayName(view, locale)
  }
  const draftName = templateDisplayName(snapshot.draftTemplate, locale)
  const currentSchemeLabel = t(schemeLabelKey(snapshot.activeScheme))
  const draftSchemeLabel = t(schemeLabelKey(snapshot.draftOrigin.scheme))

  let targetHint: string
  if (snapshot.editingOtherTarget) {
    targetHint = formatMessage(t('template.editingOtherTarget'), {
      name: draftName,
      scheme: draftSchemeLabel,
    })
  } else if (snapshot.draftTemplate.source === 'custom') {
    targetHint = formatMessage(t('template.applyTarget.custom'), { name: draftName })
  } else if (snapshot.draftOrigin.paletteKey === 'single') {
    targetHint = formatMessage(t('template.applyTarget.systemSingle'), { name: draftName })
  } else {
    targetHint = formatMessage(t('template.applyTarget.system'), {
      name: draftName,
      scheme: draftSchemeLabel,
    })
  }

  return (
    <section className="dsh-accent-template-panel" aria-label={t('template.region.aria')}>
      <div className="dsh-accent-template-head">
        <div className="dsh-accent-template-heading">
          <h3 className="dsh-accent-group-title">{t('template.title')}</h3>
          <p className="dsh-accent-group-desc">{t('template.desc')}</p>
        </div>
        <div className="dsh-accent-template-actions">
          <button className="dsh-accent-button" type="button" onClick={onNew}>
            {t('template.action.new')}
          </button>
          <button className="dsh-accent-button" type="button" onClick={onRename}>
            {t('template.action.rename')}
          </button>
          {current.source === 'custom' ? (
            <button className="dsh-accent-button" type="button" onClick={onDelete}>
              {t('template.action.delete')}
            </button>
          ) : null}
          {current.source === 'system' ? (
            <button className="dsh-accent-button" type="button" onClick={onReset}>
              {t('template.action.reset')}
            </button>
          ) : null}
        </div>
      </div>

      <div className="dsh-accent-template-current">
        <label className="dsh-accent-template-select-label" htmlFor={selectId}>
          {t('template.selector.label')}
        </label>
        <select
          id={selectId}
          className="dsh-accent-template-select"
          value={snapshot.currentTemplateId}
          onChange={(event) => {
            onSelect(event.target.value)
          }}
        >
          {snapshot.templates.map((template) => {
            const available = resolvePaletteKey(template.body, snapshot.activeScheme) !== null
            const values = {
              name: templateDisplayName(template, locale),
              source: t(sourceLabelKey(template.source)),
              theme: t(themeLabelKey(templateTheme(template))),
            }
            const label = formatMessage(
              t(available ? 'template.option' : 'template.optionUnavailable'),
              values,
            )
            return (
              <option key={template.id} value={template.id} disabled={!available}>
                {label}
              </option>
            )
          })}
        </select>
        <span className="dsh-accent-template-badges">
          <span className="dsh-accent-badge">{t(sourceLabelKey(current.source))}</span>
          <span className="dsh-accent-badge">{t(themeLabelKey(templateTheme(current)))}</span>
        </span>
      </div>

      <div className="dsh-accent-template-meta">
        <span className="dsh-accent-template-meta-line">
          {formatMessage(t('template.current'), { scheme: currentSchemeLabel })}
          {' · '}
          {snapshot.themeFollowsSystem
            ? t('template.currentSource.system')
            : t('template.currentSource.fixed')}
        </span>
        <span className="dsh-accent-template-meta-line">
          {t('template.summary.light')}
          {nameOf(snapshot.selection.light)}
          {' · '}
          {t('template.summary.dark')}
          {nameOf(snapshot.selection.dark)}
        </span>
        <span className="dsh-accent-template-target">{targetHint}</span>
      </div>
    </section>
  )
}
