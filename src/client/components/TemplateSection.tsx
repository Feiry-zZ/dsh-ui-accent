import { useId } from 'react'
import type { ReactElement } from 'react'

import type { TFunction } from '../i18n/index.ts'
import { formatMessage, schemeLabelKey } from '../template-labels.ts'
import { isDefaultTemplateId, templateDisplayName } from '../template-domain.ts'
import type { AccentStateSnapshot } from '../store/types.ts'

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

/** 编辑（改名）图标。 */
function EditIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M9.5 3.5 12.5 6.5M3 13l.7-3.2 6.8-6.8 2.5 2.5-6.8 6.8L3 13Z" />
    </svg>
  )
}

/** 新建（加号）图标。 */
function PlusIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
      <path d="M8 3v10M3 8h10" />
    </svg>
  )
}

/** 删除（垃圾桶）图标。 */
function TrashIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 4.5h10M6 4.5V3h4v1.5M4.5 4.5l.6 8.5h5.8l.6-8.5M6.5 7v3.5M9.5 7v3.5" />
    </svg>
  )
}

/** 重置原始配色（回转箭头）图标。 */
function ResetIcon(): ReactElement {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 6.5A4.5 4.5 0 1 1 4.1 10M4 3.5v3h3" />
    </svg>
  )
}

/**
 * 设置面板顶部的主题模板工具栏：名称加主题标签的下拉框与图标按钮组。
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

  return (
    <section className="dsh-accent-template-panel" aria-label={t('template.region.aria')}>
      <h3 className="dsh-accent-template-title">{t('template.title')}</h3>
      <div className="dsh-accent-template-toolbar">
        <select
          id={selectId}
          className="dsh-accent-template-select"
          aria-label={t('template.selector.label')}
          value={snapshot.currentTemplateId}
          onChange={(event) => {
            onSelect(event.target.value)
          }}
        >
          {snapshot.templates.map((template) => {
            const label = formatMessage(t('template.option'), {
              name: templateDisplayName(template, locale),
              scheme: t(schemeLabelKey(template.theme)),
            })
            return (
              <option key={template.id} value={template.id}>
                {label}
              </option>
            )
          })}
        </select>
        <div className="dsh-accent-template-actions">
          {isDefaultTemplateId(current.id) ? null : (
            <button
              className="dsh-accent-icon-button"
              type="button"
              aria-label={t('template.action.rename')}
              title={t('template.action.rename')}
              onClick={onRename}
            >
              <EditIcon />
            </button>
          )}
          <button
            className="dsh-accent-icon-button"
            type="button"
            aria-label={t('template.action.new')}
            title={t('template.action.new')}
            onClick={onNew}
          >
            <PlusIcon />
          </button>
          {current.source === 'custom' ? (
            <button
              className="dsh-accent-icon-button is-danger"
              type="button"
              aria-label={t('template.action.delete')}
              title={t('template.action.delete')}
              onClick={onDelete}
            >
              <TrashIcon />
            </button>
          ) : null}
          {current.source === 'system' ? (
            <button
              className="dsh-accent-icon-button"
              type="button"
              aria-label={t('template.action.reset')}
              title={t('template.action.reset')}
              onClick={onReset}
            >
              <ResetIcon />
            </button>
          ) : null}
        </div>
      </div>
    </section>
  )
}
