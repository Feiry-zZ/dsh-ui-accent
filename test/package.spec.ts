// @vitest-environment node
import { existsSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { describe, expect, it } from 'vitest'

import { GENERATED_BANNER } from '../build/generated.ts'

/**
 * 打包契约测试：DSH 的「插件管理」只接受声明了组合包（`dsh.bundle.patch`）的包，
 * 且 git 依赖按 `files` 过滤内容——补丁、locale、图标缺一不可。
 */

/** 仓库根目录。 */
const root = dirname(dirname(fileURLToPath(import.meta.url)))

/**
 * 判断值是否为普通对象记录。
 * @param value - 待检查的值。
 * @returns 是对象记录时为 true。
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * 读取 JSON 文件并要求根节点是对象。
 * @param relativePath - 相对仓库根的路径。
 * @returns JSON 对象记录。
 */
function readJson(relativePath: string): Record<string, unknown> {
  const value: unknown = JSON.parse(readFileSync(join(root, relativePath), 'utf8'))
  if (!isRecord(value)) {
    throw new Error(`${relativePath} 根节点必须是 JSON 对象`)
  }
  return value
}

/**
 * 断言值必须是对象记录，返回便于后续读取的类型。
 * @param value - 待断言的值。
 * @param label - 失败信息中的字段名。
 * @returns 断言后的对象记录。
 */
function expectRecord(value: unknown, label: string): Record<string, unknown> {
  expect(isRecord(value), `${label} 必须是对象`).toBe(true)
  if (!isRecord(value)) {
    throw new Error(`${label} 必须是对象`)
  }
  return value
}

describe('DSH 组合包打包契约', () => {
  const manifest = readJson('package.json')
  const dsh = expectRecord(manifest['dsh'], 'package.json#dsh')
  const bundle = expectRecord(dsh['bundle'], 'package.json#dsh.bundle')

  it('声明组合包补丁并且补丁内容正确', () => {
    expect(typeof bundle['patch']).toBe('string')
    const patchPath = String(bundle['patch'])
    expect(existsSync(join(root, patchPath))).toBe(true)

    const patchText = readFileSync(join(root, patchPath), 'utf8')
    expect(/-\s*insert:/.test(patchText)).toBe(true)
    expect(/-\s*id:\s*ui-accent/.test(patchText)).toBe(true)
    expect(patchText.includes(`'${String(manifest['name'])}'`)).toBe(true)
  })

  it('保留客户端半声明与插件平台', () => {
    const client = expectRecord(dsh['client'], 'package.json#dsh.client')
    expect(client['platform']).toBe('web')
    expect(Array.isArray(client['inject'])).toBe(true)
    const inject = client['inject']
    if (Array.isArray(inject)) {
      expect(inject).toContain('@deepseek-ai/dsh-client-ui-theme')
    }
  })

  it('files 覆盖运行期所需文件且 lib 产物存在', () => {
    const files = manifest['files']
    expect(Array.isArray(files)).toBe(true)
    if (!Array.isArray(files)) {
      throw new Error('package.json#files 必须是数组')
    }
    for (const entry of ['lib', 'src', 'templates', 'cordis.patch.yml', 'locale/*.json', 'icon.svg']) {
      expect(files.includes(entry), `files 缺少 ${entry}`).toBe(true)
    }
    expect(existsSync(join(root, 'lib', 'index.js'))).toBe(true)
    expect(existsSync(join(root, 'lib', 'client.js'))).toBe(true)
    expect(existsSync(join(root, 'templates', 'system', 'default-light.json'))).toBe(true)
    expect(existsSync(join(root, 'templates', 'system', 'default-dark.json'))).toBe(true)
    expect(existsSync(join(root, 'src', 'client', 'generated', 'system-templates.json'))).toBe(true)
  })

  it('exports 暴露 locale、图标、补丁与客户端入口', () => {
    const exportsField = expectRecord(manifest['exports'], 'package.json#exports')
    for (const key of ['./locale/*.json', './icon', './cordis.patch.yml', './client']) {
      expect(exportsField[key], `exports 缺少 ${key}`).toBeDefined()
    }
  })

  it('每种 DSH 语言都有非空展示元数据', () => {
    for (const lang of ['zh', 'en', 'ja', 'es', 'fr', 'de', 'ru', 'pt']) {
      const locale = readJson(join('locale', `${lang}.json`))
      const meta = expectRecord(locale['meta'], `locale/${lang}.json#meta`)
      expect(typeof meta['title']).toBe('string')
      expect(String(meta['title']).length).toBeGreaterThan(0)
      expect(typeof meta['description']).toBe('string')
      expect(String(meta['description']).length).toBeGreaterThan(0)
    }
  })

  it('图标是合法 SVG 且不超过 256 KiB', () => {
    const iconPath = join(root, 'icon.svg')
    expect(statSync(iconPath).size).toBeLessThanOrEqual(256 * 1024)
    expect(readFileSync(iconPath, 'utf8').trimStart().startsWith('<svg')).toBe(true)
  })

  it('包名、发布配置与发布前检查符合要求', () => {
    expect(manifest['name']).toBe('@feiry-zz/dsh-ui-accent')
    expect(manifest['private']).not.toBe(true)
    expect(expectRecord(manifest['publishConfig'], 'package.json#publishConfig')['access']).toBe('public')
    expect(typeof manifest['version']).toBe('string')
    expect(String(manifest['version']).length).toBeGreaterThan(0)
    expect(manifest['license']).toBe('MIT')
    expect(manifest['dependencies']).toBeUndefined()

    const scripts = expectRecord(manifest['scripts'], 'package.json#scripts')
    expect(scripts['prepublishOnly']).toBe('pnpm run check')
    expect(String(scripts['check'])).toContain('pnpm run test')
  })

  it('构建产物带生成标记且不是手写入口', () => {
    const hostCode = readFileSync(join(root, 'lib', 'index.js'), 'utf8')
    const clientCode = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
    expect(hostCode.startsWith(GENERATED_BANNER)).toBe(true)
    expect(clientCode.startsWith(GENERATED_BANNER)).toBe(true)
    expect(hostCode).toContain('export')
    expect(hostCode).not.toContain('__ModuleLoader__')
    expect(clientCode).toContain('window.__ModuleLoader__.load')
  })
})
