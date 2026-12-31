import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent, ReactElement, ReactNode, RefObject, SyntheticEvent } from 'react'

import type { TFunction } from '../i18n/index.ts'
import {
  formatMessage,
  schemeLabelKey,
  themeLabelKey,
} from '../template-labels.ts'
import {
  MAX_TEMPLATE_NAME_LENGTH,
  templateDisplayName,
} from '../template-domain.ts'
import {
  createTemplate,
  deleteTemplate,
  renameTemplate,
  resetCurrentSystemTemplate,
  resolveTemplateSwitch,
} from '../state.ts'
import type {
  AccentStateSnapshot,
  TemplateActionResult,
  TemplateErrorReason,
} from '../state.ts'
import type { TemplateTheme } from '../types.ts'
import { ColorPreview } from './ColorPreview.tsx'

/** 当前打开的模板对话框。 */
export type TemplateDialogState =
  | { readonly kind: 'create' }
  | { readonly kind: 'rename'; readonly id: string }
  | { readonly kind: 'delete'; readonly id: string }
  | { readonly kind: 'reset'; readonly id: string }
  | { readonly kind: 'switch'; readonly id: string }
  | null

/** 模板对话框集合属性。 */
export interface TemplateDialogsProps {
  readonly dialog: TemplateDialogState
  readonly snapshot: AccentStateSnapshot
  readonly locale: string
  readonly t: TFunction
  readonly onClose: () => void
}

/** 基础模态层属性。 */
interface ModalProps {
  readonly title: string
  readonly t: TFunction
  readonly onClose: () => void
  readonly children: ReactNode
}

/** 失败原因到本地化错误文案键的映射。 */
function errorMessage(reason: TemplateErrorReason, t: TFunction): string {
  switch (reason) {
    case 'invalid-name':
      return t('template.error.invalidName')
    case 'duplicate-name':
      return t('template.error.duplicateName')
    case 'unavailable':
    case 'system-template':
      return t('template.error.unavailable')
  }
}

/** 表单内失败结果到错误文案的映射。 */
function failureMessage(result: TemplateActionResult, t: TFunction): string | null {
  return result.ok ? null : errorMessage(result.reason, t)
}

/**
 * 带可访问名称、焦点管理和 Esc 取消的基础模态层。
 */
function Modal({ title, t, onClose, children }: ModalProps): ReactElement {
  const titleId = useId()
  const dialogRef: RefObject<HTMLDivElement | null> = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const root = dialogRef.current
    if (root === null) {
      return
    }
    const first = root.querySelector<HTMLElement>('input:not([disabled]), button:not([disabled])')
    if (first !== null) {
      first.focus()
    } else {
      root.focus()
    }
  }, [])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === 'Escape') {
      event.preventDefault()
      onClose()
      return
    }
    if (event.key !== 'Tab') {
      return
    }
    const root = dialogRef.current
    if (root === null) {
      return
    }
    const focusable = [...root.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
    )]
    if (focusable.length === 0) {
      return
    }
    const first = focusable[0]
    const last = focusable[focusable.length - 1]
    if (first === undefined || last === undefined) {
      return
    }
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault()
      last.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first.focus()
    }
  }

  return (
    <div className="dsh-accent-modal-backdrop">
      <div
        className="dsh-accent-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        ref={dialogRef}
        onKeyDown={onKeyDown}
      >
        <div className="dsh-accent-modal-head">
          <h3 id={titleId} className="dsh-accent-modal-title">{title}</h3>
          <button
            className="dsh-accent-modal-close"
            type="button"
            aria-label={t('dialog.close')}
            onClick={onClose}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

/** 新建模板弹窗：名称必填、主题范围三选一、通用范围双预览。 */
function CreateDialog({
  snapshot,
  locale,
  t,
  onClose,
}: Omit<TemplateDialogsProps, 'dialog'>): ReactElement {
  const [name, setName] = useState('')
  const [theme, setTheme] = useState<TemplateTheme>(snapshot.activeScheme)
  const [error, setError] = useState<string | null>(null)
  const currentSupported = theme === 'any' || theme === snapshot.activeScheme
  const options: readonly {
    readonly value: TemplateTheme
    readonly descKey: 'template.theme.light.desc' | 'template.theme.dark.desc' | 'template.theme.any.desc'
  }[] = [
    { value: 'light', descKey: 'template.theme.light.desc' },
    { value: 'dark', descKey: 'template.theme.dark.desc' },
    { value: 'any', descKey: 'template.theme.any.desc' },
  ]

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (theme !== 'light' && theme !== 'dark' && theme !== 'any') {
      setError(t('template.error.unavailable'))
      return
    }
    const result = createTemplate({ name, theme }, locale)
    const message = failureMessage(result, t)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  const previewScheme = theme === 'dark' ? 'dark' : 'light'
  return (
    <Modal title={t('template.create.title')} t={t} onClose={onClose}>
      <form className="dsh-accent-modal-form" onSubmit={submit}>
        <p className="dsh-accent-modal-desc">{t('template.create.desc')}</p>
        <label className="dsh-accent-field">
          <span className="dsh-accent-field-label">{t('template.name.label')}</span>
          <input
            className="dsh-accent-text-input"
            type="text"
            aria-label={t('template.name.label')}
            value={name}
            maxLength={MAX_TEMPLATE_NAME_LENGTH}
            placeholder={t('template.name.placeholder')}
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
          <span className="dsh-accent-field-hint">{t('template.name.hint')}</span>
        </label>
        <fieldset className="dsh-accent-fieldset">
          <legend className="dsh-accent-field-label">{t('template.theme.label')}</legend>
          {options.map(option => (
            <label className="dsh-accent-radio" key={option.value}>
              <input
                type="radio"
                name="template-theme"
                value={option.value}
                checked={theme === option.value}
                onChange={() => {
                  setTheme(option.value)
                  setError(null)
                }}
              />
              <span className="dsh-accent-radio-text">
                <span>{t(themeLabelKey(option.value))}</span>
                <span className="dsh-accent-field-hint">{t(option.descKey)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {!currentSupported ? (
          <p className="dsh-accent-dialog-note">{t('template.create.notCurrent')}</p>
        ) : null}
        {theme === 'any' ? (
          <div className="dsh-accent-dual-preview">
            <p className="dsh-accent-dialog-note">{t('template.create.dualPreview')}</p>
            <div className="dsh-accent-dual-preview-grid">
              <div className="dsh-accent-dual-preview-item">
                <span className="dsh-accent-dual-preview-title">{t('preview.dual.light')}</span>
                <ColorPreview t={t} scheme="light" />
              </div>
              <div className="dsh-accent-dual-preview-item">
                <span className="dsh-accent-dual-preview-title">{t('preview.dual.dark')}</span>
                <ColorPreview t={t} scheme="dark" />
              </div>
            </div>
          </div>
        ) : (
          <div className="dsh-accent-dual-preview-item">
            <ColorPreview t={t} scheme={previewScheme} />
          </div>
        )}
        {error !== null ? <p className="dsh-accent-error" role="alert">{error}</p> : null}
        <div className="dsh-accent-modal-actions">
          <button className="dsh-accent-button" type="button" onClick={onClose}>
            {t('dialog.cancel')}
          </button>
          <button className="dsh-accent-apply" type="submit">{t('template.create.submit')}</button>
        </div>
      </form>
    </Modal>
  )
}

/** 重命名弹窗。 */
function RenameDialog({
  targetName,
  id,
  locale,
  t,
  onClose,
}: {
  readonly targetName: string
  readonly id: string
  readonly locale: string
  readonly t: TFunction
  readonly onClose: () => void
}): ReactElement {
  const [name, setName] = useState(targetName)
  const [error, setError] = useState<string | null>(null)

  const submit = (event: SyntheticEvent<HTMLFormElement>): void => {
    event.preventDefault()
    const result = renameTemplate(id, name, locale)
    const message = failureMessage(result, t)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }

  return (
    <Modal title={t('template.rename.title')} t={t} onClose={onClose}>
      <form className="dsh-accent-modal-form" onSubmit={submit}>
        <label className="dsh-accent-field">
          <span className="dsh-accent-field-label">{t('template.name.label')}</span>
          <input
            className="dsh-accent-text-input"
            type="text"
            aria-label={t('template.name.label')}
            value={name}
            maxLength={MAX_TEMPLATE_NAME_LENGTH}
            placeholder={t('template.name.placeholder')}
            autoComplete="off"
            onChange={(event) => {
              setName(event.target.value)
              setError(null)
            }}
          />
          <span className="dsh-accent-field-hint">{t('template.name.hint')}</span>
        </label>
        {error !== null ? <p className="dsh-accent-error" role="alert">{error}</p> : null}
        <div className="dsh-accent-modal-actions">
          <button className="dsh-accent-button" type="button" onClick={onClose}>
            {t('dialog.cancel')}
          </button>
          <button className="dsh-accent-apply" type="submit">{t('template.rename.submit')}</button>
        </div>
      </form>
    </Modal>
  )
}

/** 删除模板确认弹窗。 */
function DeleteDialog({
  name,
  id,
  t,
  onClose,
}: {
  readonly name: string
  readonly id: string
  readonly t: TFunction
  readonly onClose: () => void
}): ReactElement {
  const [error, setError] = useState<string | null>(null)
  const confirm = (): void => {
    const result = deleteTemplate(id)
    const message = failureMessage(result, t)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }
  return (
    <Modal title={t('template.delete.title')} t={t} onClose={onClose}>
      <p className="dsh-accent-modal-desc">
        {formatMessage(t('template.delete.desc'), { name })}
      </p>
      {error !== null ? <p className="dsh-accent-error" role="alert">{error}</p> : null}
      <div className="dsh-accent-modal-actions">
        <button className="dsh-accent-button" type="button" onClick={onClose}>
          {t('dialog.cancel')}
        </button>
        <button className="dsh-accent-danger" type="button" onClick={confirm}>
          {t('template.delete.confirm')}
        </button>
      </div>
    </Modal>
  )
}

/** 重置系统模板当前主题配色的确认弹窗。 */
function ResetDialog({
  name,
  schemeLabel,
  t,
  onClose,
}: {
  readonly name: string
  readonly schemeLabel: string
  readonly t: TFunction
  readonly onClose: () => void
}): ReactElement {
  const [error, setError] = useState<string | null>(null)
  const confirm = (): void => {
    const result = resetCurrentSystemTemplate()
    const message = failureMessage(result, t)
    if (message !== null) {
      setError(message)
      return
    }
    onClose()
  }
  return (
    <Modal title={t('template.reset.title')} t={t} onClose={onClose}>
      <p className="dsh-accent-modal-desc">
        {formatMessage(t('template.reset.desc'), { name, scheme: schemeLabel })}
      </p>
      {error !== null ? <p className="dsh-accent-error" role="alert">{error}</p> : null}
      <div className="dsh-accent-modal-actions">
        <button className="dsh-accent-button" type="button" onClick={onClose}>
          {t('dialog.cancel')}
        </button>
        <button className="dsh-accent-danger" type="button" onClick={confirm}>
          {t('template.reset.confirm')}
        </button>
      </div>
    </Modal>
  )
}

/** 有未应用草稿时的模板切换三选一弹窗。 */
function SwitchDialog({
  name,
  id,
  t,
  onClose,
}: {
  readonly name: string
  readonly id: string
  readonly t: TFunction
  readonly onClose: () => void
}): ReactElement {
  const [error, setError] = useState<string | null>(null)
  const finish = (choice: 'apply' | 'discard'): void => {
    if (resolveTemplateSwitch(id, choice)) {
      onClose()
    } else {
      setError(t('template.error.unavailable'))
    }
  }
  return (
    <Modal title={t('template.switch.title')} t={t} onClose={onClose}>
      <p className="dsh-accent-modal-desc">
        {formatMessage(t('template.switch.desc'), { name })}
      </p>
      {error !== null ? <p className="dsh-accent-error" role="alert">{error}</p> : null}
      <div className="dsh-accent-modal-actions dsh-accent-modal-actions-wrap">
        <button className="dsh-accent-button" type="button" onClick={onClose}>
          {t('dialog.cancel')}
        </button>
        <button className="dsh-accent-button" type="button" onClick={() => { finish('discard') }}>
          {t('template.switch.discard')}
        </button>
        <button className="dsh-accent-apply" type="button" onClick={() => { finish('apply') }}>
          {t('template.switch.apply')}
        </button>
      </div>
    </Modal>
  )
}

/**
 * 根据当前对话框状态渲染唯一的模板对话框。
 */
export function TemplateDialogs({
  dialog,
  snapshot,
  locale,
  t,
  onClose,
}: TemplateDialogsProps): ReactElement | null {
  if (dialog === null) {
    return null
  }
  if (dialog.kind === 'create') {
    return <CreateDialog snapshot={snapshot} locale={locale} t={t} onClose={onClose} />
  }
  const target = snapshot.templates.find(template => template.id === dialog.id)
  if (target === undefined) {
    return null
  }
  const name = templateDisplayName(target, locale)
  if (dialog.kind === 'rename') {
    return <RenameDialog targetName={name} id={dialog.id} locale={locale} t={t} onClose={onClose} />
  }
  if (dialog.kind === 'delete') {
    return <DeleteDialog name={name} id={dialog.id} t={t} onClose={onClose} />
  }
  if (dialog.kind === 'reset') {
    return (
      <ResetDialog
        name={name}
        schemeLabel={t(schemeLabelKey(snapshot.activeScheme))}
        t={t}
        onClose={onClose}
      />
    )
  }
  return <SwitchDialog name={name} id={dialog.id} t={t} onClose={onClose} />
}
