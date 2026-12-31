// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { afterEach, describe, expect, it } from 'vitest'

import {
  GENERATED_SYSTEM_TEMPLATE_MODULE,
  SYSTEM_TEMPLATE_DIRECTORY,
  loadSystemTemplateConfigs,
  serializeSystemTemplateCatalog,
} from '../build/system-templates.ts'
import { ACCENT_KEYS, isRecord, readFullColorMap } from '../src/client/colors.ts'
import {
  DEFAULT_TEMPLATE_ID,
  localizedSystemName,
} from '../src/client/template-domain.ts'
import {
  normalizeSystemTemplateCatalog,
  normalizeSystemTemplateConfig,
} from '../src/client/template-config.ts'
import type { ColorMap, ColorValue } from '../src/client/types.ts'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const configDirectory = join(root, SYSTEM_TEMPLATE_DIRECTORY)
const generatedPath = join(root, GENERATED_SYSTEM_TEMPLATE_MODULE)
const tempDirectories: string[] = []

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true })
  }
})

function expectFullPalette(value: unknown, expected: ColorMap): void {
  const colors = readFullColorMap(value)
  expect(colors).not.toBeNull()
  if (colors === null) {
    throw new Error('色板结构不完整')
  }
  for (const key of ACCENT_KEYS) {
    expect(colors[key], key).toBe(expected[key])
  }
}

function contrastRatio(foreground: string, background: string): number {
  const channel = (hex: string): number => {
    const value = Number.parseInt(hex.slice(1), 16)
    const raw = [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff].map(part => part / 255)
    const linear = raw.map(part => part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
    return 0.2126 * (linear[0] ?? 0) + 0.7152 * (linear[1] ?? 0) + 0.0722 * (linear[2] ?? 0)
  }
  const first = channel(foreground)
  const second = channel(background)
  const lighter = Math.max(first, second)
  const darker = Math.min(first, second)
  return (lighter + 0.05) / (darker + 0.05)
}

function record(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    throw new Error('测试值不是对象')
  }
  return value
}

describe('系统模板配置驱动', () => {
  const configs = loadSystemTemplateConfigs(configDirectory)
  const defaultConfig = configs.find(config => config.id === DEFAULT_TEMPLATE_ID)

  it('默认系统模板包含完整的深色与浅色原始色板', () => {
    expect(defaultConfig).toBeDefined()
    if (defaultConfig === undefined || defaultConfig.theme !== 'follow') {
      throw new Error('默认模板必须为跟随主题')
    }
    const dark: ColorMap = {
      heading: '#c084fc',
      strong: '#f472b6',
      inlineCode: null,
      think: null,
      question: '#f87171',
      contextInjection: '#fdba74',
      bash: '#b0cef2',
      edit: '#fbbf24',
      write: '#34d399',
      read: '#a5b4fc',
      search: '#38bdf8',
      code: '#a3e635',
      todo: '#e879f9',
      skill: '#fb923c',
      plugin: '#818cf8',
      other: '#ded7e5',
      cuaHeader: '#d6b3f2',
      cuaPointer: '#ff9e80',
      cuaKeyboard: '#ffd479',
      cuaCapture: '#f59ad2',
    }
    const light: ColorMap = {
      heading: '#7c3aed',
      strong: '#be185d',
      inlineCode: null,
      think: null,
      question: '#b91c1c',
      contextInjection: '#b83d0d',
      bash: '#1d4ed8',
      edit: '#92400e',
      write: '#047857',
      read: '#3730a3',
      search: '#0369a1',
      code: '#3f6212',
      todo: '#a21caf',
      skill: '#9a3412',
      plugin: '#4f46e5',
      other: '#5b5870',
      cuaHeader: '#6d28d9',
      cuaPointer: '#be123c',
      cuaKeyboard: '#8f5c0b',
      cuaCapture: '#9d174d',
    }
    expectFullPalette(defaultConfig.palettes.dark, dark)
    expectFullPalette(defaultConfig.palettes.light, light)
    expect(configs).toHaveLength(1)
    expect(localizedSystemName(defaultConfig.names, 'zh', defaultConfig.id)).toBe('默认模板')
    expect(localizedSystemName(defaultConfig.names, 'en', defaultConfig.id)).toBe('Default template')
  })

  it('浅色 18 个实色对白底与 #f5f6f7 的对比度均至少为 5.07:1', () => {
    if (defaultConfig === undefined || defaultConfig.theme !== 'follow') {
      throw new Error('默认模板必须为跟随主题')
    }
    for (const key of ACCENT_KEYS) {
      const color: ColorValue = defaultConfig.palettes.light[key]
      if (color === null) {
        continue
      }
      expect(Number(contrastRatio(color, '#ffffff').toFixed(2)), `${key} on white`).toBeGreaterThanOrEqual(5.07)
      expect(Number(contrastRatio(color, '#f5f6f7').toFixed(2)), `${key} on #f5f6f7`).toBeGreaterThanOrEqual(5.07)
    }
  })

  it('增加第二个合法配置即可被目录扫描，不需要模板引擎改动', () => {
    if (defaultConfig === undefined) {
      throw new Error('缺少默认模板')
    }
    const extra = {
      schemaVersion: 1,
      id: 'system.light-only',
      source: 'system',
      names: { zh: '仅浅色', en: 'Light only' },
      theme: 'light',
      colors: defaultConfig.theme === 'follow' ? defaultConfig.palettes.light : defaultConfig.colors,
    }
    const directory = mkdtempSync(join(tmpdir(), 'dsh-accent-templates-'))
    tempDirectories.push(directory)
    writeFileSync(join(directory, 'a.json'), JSON.stringify(defaultConfig), 'utf8')
    writeFileSync(join(directory, 'b.json'), JSON.stringify(extra), 'utf8')
    const loaded = loadSystemTemplateConfigs(directory)
    expect(loaded.map(config => config.id)).toEqual([DEFAULT_TEMPLATE_ID, 'system.light-only'])
    expect(loaded[1]?.theme).toBe('light')
  })

  it('生成目录与当前源配置一致且保留两套完整色板', () => {
    const generated: unknown = JSON.parse(readFileSync(generatedPath, 'utf8'))
    expect(readFileSync(generatedPath, 'utf8')).toBe(serializeSystemTemplateCatalog(configs))
    expect(normalizeSystemTemplateCatalog(generated).map(config => config.id)).toEqual(configs.map(config => config.id))
  })

  it('拒绝重复 ID 与非法配置结构', () => {
    if (defaultConfig === undefined) {
      throw new Error('缺少默认模板')
    }
    expect(() => normalizeSystemTemplateCatalog([defaultConfig, defaultConfig])).toThrow(/重复 ID/)

    const base = structuredClone(defaultConfig)
    const missing = record(base)
    delete missing['theme']
    expect(() => normalizeSystemTemplateConfig(missing)).toThrow(/theme/)

    if (defaultConfig.theme === 'follow') {
      const badColor = record(structuredClone(defaultConfig))
      const palettes = record(badColor['palettes'])
      const light = record(palettes['light'])
      light['heading'] = 'red'
      expect(() => normalizeSystemTemplateConfig(badColor)).toThrow(/20 项色板/)

      const missingCategory = record(structuredClone(defaultConfig))
      const palettes2 = record(missingCategory['palettes'])
      const light2 = record(palettes2['light'])
      delete light2['code']
      expect(() => normalizeSystemTemplateConfig(missingCategory)).toThrow(/20 项色板/)
    }

    const mismatch: unknown = {
      schemaVersion: 1,
      id: 'system.bad',
      source: 'system',
      names: { zh: '坏模板' },
      theme: 'follow',
      colors: defaultConfig.theme === 'follow' ? defaultConfig.palettes.dark : defaultConfig.colors,
    }
    expect(() => normalizeSystemTemplateConfig(mismatch)).toThrow()

    const unknownField: unknown = {
      schemaVersion: 1,
      id: 'system.bad',
      source: 'system',
      names: { zh: '坏模板' },
      theme: 'any',
      colors: defaultConfig.theme === 'follow' ? defaultConfig.palettes.dark : defaultConfig.colors,
      extra: true,
    }
    expect(() => normalizeSystemTemplateConfig(unknownField)).toThrow(/未知字段/)
  })
})
