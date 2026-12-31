import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import {
  GENERATED_SYSTEM_TEMPLATE_MODULE,
  SYSTEM_TEMPLATE_DIRECTORY,
  loadSystemTemplateConfigs,
  serializeSystemTemplateCatalog,
} from './system-templates.ts'

/** 当前脚本所在仓库根目录。 */
const repoRoot = dirname(dirname(fileURLToPath(import.meta.url)))
const checkOnly = process.argv.includes('--check')

const configs = loadSystemTemplateConfigs(join(repoRoot, SYSTEM_TEMPLATE_DIRECTORY))
const output = join(repoRoot, GENERATED_SYSTEM_TEMPLATE_MODULE)
const next = serializeSystemTemplateCatalog(configs)

if (checkOnly) {
  let current = ''
  try {
    current = readFileSync(output, 'utf8')
  } catch {
    // 文件缺失时与空内容比较，直接报告过期。
  }
  if (current !== next) {
    console.error(`生成目录已过期，请运行 pnpm run generate:system-templates: ${output}`)
    process.exitCode = 1
  } else {
    console.log(`系统模板生成目录已是最新：${configs.length} 个模板`)
  }
} else {
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, next, 'utf8')
  console.log(`已生成系统模板目录：${configs.length} 个模板 -> ${GENERATED_SYSTEM_TEMPLATE_MODULE}`)
}
