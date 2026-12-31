import generatedCatalog from './generated/system-templates.json'
import { loadSystemCatalog } from './template-config.ts'
import type { SystemTemplate } from './types.ts'

/** 配置驱动的内置系统模板目录；模块加载只做纯校验与对象构造。 */
export const SYSTEM_TEMPLATES: readonly SystemTemplate[] = loadSystemCatalog(generatedCatalog)
