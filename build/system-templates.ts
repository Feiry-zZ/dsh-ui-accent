import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import { normalizeSystemTemplateCatalog } from '../src/client/template-config.ts'
import type { SystemTemplateConfig } from '../src/client/types.ts'

/** 仓库内系统模板配置目录（相对仓库根）。 */
export const SYSTEM_TEMPLATE_DIRECTORY = 'templates/system'

/** 生成目录模块路径（相对仓库根）。 */
export const GENERATED_SYSTEM_TEMPLATE_MODULE = 'src/client/generated/system-templates.json'

/**
 * 读取目录中的所有系统模板 JSON 配置并严格校验。
 * @param directory - 配置目录绝对路径。
 * @returns 归一化、按文件名排序的配置列表。
 */
export function loadSystemTemplateConfigs(directory: string): readonly SystemTemplateConfig[] {
  const files = readdirSync(directory, { withFileTypes: true })
    .filter(entry => entry.isFile() && entry.name.endsWith('.json'))
    .map(entry => entry.name)
    .sort()
  if (files.length === 0) {
    throw new Error(`系统模板配置目录为空: ${directory}`)
  }
  const configs: unknown[] = []
  for (const file of files) {
    const filePath = join(directory, file)
    let parsed: unknown
    try {
      parsed = JSON.parse(readFileSync(filePath, 'utf8'))
    } catch (error) {
      throw new Error(`无法解析系统模板配置 ${file}: ${String(error)}`)
    }
    configs.push(parsed)
  }
  return normalizeSystemTemplateCatalog(configs)
}

/**
 * 生成确定性的系统模板目录 JSON 文本。
 * @param configs - 已校验配置列表。
 * @returns 带末尾换行的 JSON 文本。
 */
export function serializeSystemTemplateCatalog(configs: readonly SystemTemplateConfig[]): string {
  return JSON.stringify(configs, null, 2) + '\n'
}
