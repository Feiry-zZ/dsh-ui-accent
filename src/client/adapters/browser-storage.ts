import { loadTemplateStorage, saveTemplateStorage } from '../template-storage.ts'
import type { TemplateStoragePort } from '../store/types.ts'

/**
 * 创建浏览器存储适配器；实际读取与迁移只在状态实例加载或显式保存时发生。
 * @returns 使用 localStorage 的模板存储端口。
 */
export function createBrowserTemplateStorage(): TemplateStoragePort {
  return {
    load: systemTemplates => loadTemplateStorage(systemTemplates),
    save: state => saveTemplateStorage(state),
  }
}
