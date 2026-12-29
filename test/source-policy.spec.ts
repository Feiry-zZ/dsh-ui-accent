// @vitest-environment node
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'

import { afterEach, describe, expect, it } from 'vitest'

import { GENERATED_BANNER } from '../build/generated.ts'
import { verifySourcePolicy } from '../scripts/verify-source.ts'

/** 临时仓库根目录，测试结束后清理。 */
const temporaryRoots: string[] = []

/**
 * 写入相对临时根目录的文件并自动创建父目录。
 * @param root - 临时根目录。
 * @param relativePath - 相对路径。
 * @param content - 文件内容。
 */
function writeFixture(root: string, relativePath: string, content: string): void {
  const fullPath = join(root, relativePath)
  mkdirSync(dirname(fullPath), { recursive: true })
  writeFileSync(fullPath, content, 'utf8')
}

/**
 * 创建一份满足源码政策的最小仓库。
 * @returns 临时仓库根目录。
 */
function createFixture(): string {
  const root = mkdtempSync(join(tmpdir(), 'dsh-accent-source-policy-'))
  temporaryRoots.push(root)
  writeFixture(root, 'src/index.ts', 'export {}\n')
  writeFixture(root, 'lib/index.js', `${GENERATED_BANNER}\n`)
  writeFixture(root, 'lib/client.js', `${GENERATED_BANNER}\n`)
  writeFixture(root, 'node_modules/pkg/index.js', 'module.exports = {}\n')
  writeFixture(root, 'openspec/changes/demo/notes.js', '// ignored\n')
  return root
}

afterEach(() => {
  while (temporaryRoots.length > 0) {
    const root = temporaryRoots.pop()
    if (root !== undefined) {
      rmSync(root, { recursive: true, force: true })
    }
  }
})

describe('源码语言门禁', () => {
  it('允许 TS/TSX、生成的 lib 产物与被忽略目录', () => {
    const root = createFixture()
    writeFixture(root, 'src/feature.tsx', 'export const value = 1\n')
    expect(verifySourcePolicy(root)).toEqual([])
  })

  it('拦截手写的 js、mjs、cjs、jsx 文件', () => {
    const root = createFixture()
    const forbidden = ['src/hand.js', 'scripts/tool.mjs', 'preview/old.cjs', 'test/old.jsx']
    for (const file of forbidden) {
      writeFixture(root, file, 'export {}\n')
    }
    const issues = verifySourcePolicy(root)
    expect(issues).toHaveLength(forbidden.length)
    for (const file of forbidden) {
      expect(issues.some(issue => issue.includes(file))).toBe(true)
    }
  })

  it('检查生成物标记、缺失产物与额外的 lib JS', () => {
    const root = createFixture()
    writeFixture(root, 'lib/client.js', 'window.__ModuleLoader__.load({ id: "x", factory: () => ({}) })\n')
    writeFixture(root, 'lib/extra.js', 'export {}\n')
    rmSync(join(root, 'lib', 'index.js'))

    const issues = verifySourcePolicy(root)
    expect(issues.some(issue => issue.includes('缺少构建产物：lib/index.js'))).toBe(true)
    expect(issues.some(issue => issue.includes('生成物缺少 tsdown 标记：lib/client.js'))).toBe(true)
    expect(issues.some(issue => issue.includes('lib/extra.js'))).toBe(true)
  })
})
