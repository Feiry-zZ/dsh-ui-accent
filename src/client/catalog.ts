import type { MessageKey } from './i18n/index.ts'
import type { AccentKey } from './types.ts'

/** 单个取色条目的展示定义。 */
export interface AccentItem {
  readonly id: AccentKey
  readonly labelKey: MessageKey
  readonly hintKey: MessageKey
  readonly badgeKey?: MessageKey
}

/** 取色面板分组定义。 */
export interface AccentGroup {
  readonly id: 'text' | 'rows' | 'tools' | 'cua'
  readonly titleKey: MessageKey
  readonly descKey: MessageKey
  readonly items: readonly AccentItem[]
}

/** 预览样例行定义。 */
export interface PreviewRow {
  readonly id: AccentKey
  readonly labelKey: MessageKey
  readonly summaryKey: MessageKey
}

/** 设置面板的分组与条目定义，顺序即渲染顺序；文案键在字典里。 */
export const GROUPS: readonly AccentGroup[] = [
  {
    id: 'text',
    titleKey: 'group.text.title',
    descKey: 'group.text.desc',
    items: [
      { id: 'heading', labelKey: 'item.heading.label', hintKey: 'item.heading.hint' },
      { id: 'strong', labelKey: 'item.strong.label', hintKey: 'item.strong.hint' },
      {
        id: 'inlineCode',
        labelKey: 'item.inlineCode.label',
        hintKey: 'item.inlineCode.hint',
        badgeKey: 'item.inlineCode.badge',
      },
    ],
  },
  {
    id: 'rows',
    titleKey: 'group.rows.title',
    descKey: 'group.rows.desc',
    items: [
      {
        id: 'think',
        labelKey: 'item.think.label',
        hintKey: 'item.think.hint',
        badgeKey: 'item.think.badge',
      },
      { id: 'question', labelKey: 'item.question.label', hintKey: 'item.question.hint' },
      {
        id: 'contextInjection',
        labelKey: 'item.contextInjection.label',
        hintKey: 'item.contextInjection.hint',
      },
    ],
  },
  {
    id: 'tools',
    titleKey: 'group.tools.title',
    descKey: 'group.tools.desc',
    items: [
      { id: 'bash', labelKey: 'item.bash.label', hintKey: 'item.bash.hint' },
      { id: 'edit', labelKey: 'item.edit.label', hintKey: 'item.edit.hint' },
      { id: 'write', labelKey: 'item.write.label', hintKey: 'item.write.hint' },
      { id: 'read', labelKey: 'item.read.label', hintKey: 'item.read.hint' },
      { id: 'search', labelKey: 'item.search.label', hintKey: 'item.search.hint' },
      { id: 'code', labelKey: 'item.code.label', hintKey: 'item.code.hint' },
      { id: 'todo', labelKey: 'item.todo.label', hintKey: 'item.todo.hint' },
      { id: 'skill', labelKey: 'item.skill.label', hintKey: 'item.skill.hint' },
      { id: 'plugin', labelKey: 'item.plugin.label', hintKey: 'item.plugin.hint' },
      { id: 'other', labelKey: 'item.other.label', hintKey: 'item.other.hint' },
    ],
  },
  {
    id: 'cua',
    titleKey: 'group.cua.title',
    descKey: 'group.cua.desc',
    items: [
      { id: 'cuaHeader', labelKey: 'item.cuaHeader.label', hintKey: 'item.cuaHeader.hint' },
      { id: 'cuaSource', labelKey: 'item.cuaSource.label', hintKey: 'item.cuaSource.hint' },
      { id: 'cuaPointer', labelKey: 'item.cuaPointer.label', hintKey: 'item.cuaPointer.hint' },
      { id: 'cuaKeyboard', labelKey: 'item.cuaKeyboard.label', hintKey: 'item.cuaKeyboard.hint' },
      { id: 'cuaCapture', labelKey: 'item.cuaCapture.label', hintKey: 'item.cuaCapture.hint' },
    ],
  },
]

/** 预览行：覆盖除文字类（标题/加粗/行内代码）以外的全部工具与会话行。 */
export const PREVIEW_ROWS: readonly PreviewRow[] = [
  { id: 'think', labelKey: 'item.think.label', summaryKey: 'preview.think.summary' },
  { id: 'question', labelKey: 'item.question.label', summaryKey: 'preview.question.summary' },
  { id: 'contextInjection', labelKey: 'item.contextInjection.label', summaryKey: 'preview.contextInjection.summary' },
  { id: 'bash', labelKey: 'item.bash.label', summaryKey: 'preview.bash.summary' },
  { id: 'edit', labelKey: 'item.edit.label', summaryKey: 'preview.edit.summary' },
  { id: 'write', labelKey: 'item.write.label', summaryKey: 'preview.write.summary' },
  { id: 'read', labelKey: 'item.read.label', summaryKey: 'preview.read.summary' },
  { id: 'search', labelKey: 'item.search.label', summaryKey: 'preview.search.summary' },
  { id: 'code', labelKey: 'item.code.label', summaryKey: 'preview.code.summary' },
  { id: 'todo', labelKey: 'item.todo.label', summaryKey: 'preview.todo.summary' },
  { id: 'skill', labelKey: 'item.skill.label', summaryKey: 'preview.skill.summary' },
  { id: 'plugin', labelKey: 'item.plugin.label', summaryKey: 'preview.plugin.summary' },
  { id: 'other', labelKey: 'item.other.label', summaryKey: 'preview.other.summary' },
  { id: 'cuaHeader', labelKey: 'item.cuaHeader.label', summaryKey: 'preview.cuaHeader.summary' },
  { id: 'cuaSource', labelKey: 'item.cuaSource.label', summaryKey: 'preview.cuaSource.summary' },
  { id: 'cuaPointer', labelKey: 'item.cuaPointer.label', summaryKey: 'preview.cuaPointer.summary' },
  { id: 'cuaKeyboard', labelKey: 'item.cuaKeyboard.label', summaryKey: 'preview.cuaKeyboard.summary' },
  { id: 'cuaCapture', labelKey: 'item.cuaCapture.label', summaryKey: 'preview.cuaCapture.summary' },
]
