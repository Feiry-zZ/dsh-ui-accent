import type { MessageKey } from './i18n/zh.ts'

declare module '@deepseek-ai/dsh-client-ui-slots/client' {
  interface LocaleNamespaceMap {
    /** 界面配色设置页的文案键集合。 */
    'settings.uiAccent': MessageKey
  }
}
