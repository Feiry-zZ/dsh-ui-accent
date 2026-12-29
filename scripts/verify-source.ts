import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

import { GENERATED_BANNER } from '../build/generated.ts'

/** 仓库根目录。 */
const REPO_ROOT = dirname(dirname(fileURLToPath(import.meta.url)))

/** 禁止手写的 JS 家族扩展名。 */
const FORBIDDEN_EXTENSIONS = new Set(['.js', '.mjs', '.cjs', '.jsx'])

/** 唯一允许存在的生成物。 */
const GENERATED_FILES = new Set(['lib/index.js', 'lib/client.js'])

/** 扫描时跳过的目录：依赖、工具状态与 OpenSpec 目录。 */
const SKIPPED_DIRS = new Set(['node_modules', '.git', '.idea', '.vscode', '.dsh', 'openspec'])

/**
 * 把路径分隔符统一成 POSIX 形式，便于输出稳定的相对路径。
 * @param path - 平台相关路径。
 * @returns POSIX 风格路径。
 */
function toPosix(path: string): string {
  return path.split(sep).join('/')
}

/**
 * 递归收集目录下的普通文件。
 * @param root - 仓库根目录或测试临时目录。
 * @returns 文件绝对路径列表。
 */
function collectFiles(root: string): string[] {
  const files: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRS.has(entry.name)) {
          walk(join(dir, entry.name))
        }
      } else if (entry.isFile()) {
        files.push(join(dir, entry.name))
      }
    }
  }
  walk(root)
  return files
}

/**
 * 检查源码语言与构建产物标记。
 * @param root - 待检查的仓库根目录。
 * @returns 发现的问题列表；空数组表示通过。
 */
export function verifySourcePolicy(root: string): string[] {
  const issues: string[] = []
  for (const file of collectFiles(root)) {
    if (!FORBIDDEN_EXTENSIONS.has(extname(file).toLowerCase())) {
      continue
    }
    const relativePath = toPosix(relative(root, file))
    if (GENERATED_FILES.has(relativePath)) {
      continue
    }
    issues.push(
      `禁止手写 JS 文件：${relativePath}；仅允许 .ts / .tsx（lib/index.js 与 lib/client.js 为生成物例外）`,
    )
  }
  for (const relativePath of GENERATED_FILES) {
    const fullPath = join(root, relativePath)
    if (!existsSync(fullPath)) {
      issues.push(`缺少构建产物：${relativePath}；请执行 pnpm run build`)
      continue
    }
    const content = readFileSync(fullPath, 'utf8')
    if (!content.startsWith(GENERATED_BANNER)) {
      issues.push(`生成物缺少 tsdown 标记：${relativePath}；禁止手改，请执行 pnpm run build`)
    }
  }
  return issues
}

const invokedPath = process.argv[1]
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  const issues = verifySourcePolicy(REPO_ROOT)
  if (issues.length > 0) {
    console.error('源码规范检查失败：')
    for (const issue of issues) {
      console.error(`- ${issue}`)
    }
    process.exitCode = 1
  } else {
    console.log('OK: 手写源码均为 TS/TSX，构建产物带生成标记')
  }
}
