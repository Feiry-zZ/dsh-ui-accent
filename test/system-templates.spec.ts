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
  DEFAULT_TEMPLATE_IDS,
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

const darkPalette: ColorMap = {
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

const lightPalette: ColorMap = {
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

describe('系统模板配置驱动', () => {
  const configs = loadSystemTemplateConfigs(configDirectory)
  const lightConfig = configs.find(config => config.id === DEFAULT_TEMPLATE_IDS.light)
  const darkConfig = configs.find(config => config.id === DEFAULT_TEMPLATE_IDS.dark)

  it('默认浅色与深色模板各自包含一份完整的单主题原始色板', () => {
    expect(lightConfig).toBeDefined()
    expect(darkConfig).toBeDefined()
    if (lightConfig === undefined || darkConfig === undefined) {
      throw new Error('缺少默认模板')
    }
    expect(lightConfig.theme).toBe('light')
    expect(darkConfig.theme).toBe('dark')
    expectFullPalette(lightConfig.colors, lightPalette)
    expectFullPalette(darkConfig.colors, darkPalette)
    expect(configs).toHaveLength(2)
    expect(localizedSystemName(lightConfig.names, 'zh', lightConfig.id)).toBe('默认')
    expect(localizedSystemName(darkConfig.names, 'en', darkConfig.id)).toBe('Default')
  })

  it('浅色 18 个实色对白底与 #f5f6f7 的对比度均至少为 5.07:1', () => {
    if (lightConfig === undefined) {
      throw new Error('缺少默认浅色模板')
    }
    for (const key of ACCENT_KEYS) {
      const color: ColorValue = lightConfig.colors[key]
      if (color === null) {
        continue
      }
      expect(Number(contrastRatio(color, '#ffffff').toFixed(2)), `${key} on white`).toBeGreaterThanOrEqual(5.07)
      expect(Number(contrastRatio(color, '#f5f6f7').toFixed(2)), `${key} on #f5f6f7`).toBeGreaterThanOrEqual(5.07)
    }
  })

  it('增加第三个合法单主题配置即可被目录扫描，不需要模板引擎改动', () => {
    if (lightConfig === undefined || darkConfig === undefined) {
      throw new Error('缺少默认模板')
    }
    const extra = {
      schemaVersion: 2,
      id: 'system.extra-light',
      source: 'system',
      names: { zh: '额外浅色', en: 'Extra light' },
      theme: 'light',
      colors: lightConfig.colors,
    }
    const directory = mkdtempSync(join(tmpdir(), 'dsh-accent-templates-'))
    tempDirectories.push(directory)
    writeFileSync(join(directory, 'a.json'), JSON.stringify(lightConfig), 'utf8')
    writeFileSync(join(directory, 'b.json'), JSON.stringify(darkConfig), 'utf8')
    writeFileSync(join(directory, 'c.json'), JSON.stringify(extra), 'utf8')
    const loaded = loadSystemTemplateConfigs(directory)
    expect(loaded.map(config => config.id)).toEqual([
      DEFAULT_TEMPLATE_IDS.light,
      DEFAULT_TEMPLATE_IDS.dark,
      'system.extra-light',
    ])
    expect(loaded[2]?.theme).toBe('light')
  })

  it('生成目录与当前源配置一致且保存两个单主题默认模板', () => {
    const generated: unknown = JSON.parse(readFileSync(generatedPath, 'utf8'))
    expect(readFileSync(generatedPath, 'utf8')).toBe(serializeSystemTemplateCatalog(configs))
    expect(normalizeSystemTemplateCatalog(generated).map(config => config.id)).toEqual(configs.map(config => config.id))
  })

  it('拒绝重复 ID、缺少成对默认模板与非法配置结构', () => {
    if (lightConfig === undefined || darkConfig === undefined) {
      throw new Error('缺少默认模板')
    }
    expect(() => normalizeSystemTemplateCatalog([lightConfig, lightConfig, darkConfig])).toThrow(/重复 ID/)
    expect(() => normalizeSystemTemplateCatalog([lightConfig])).toThrow(/默认模板/)
    expect(() => normalizeSystemTemplateCatalog([lightConfig, { ...darkConfig, theme: 'light' }])).toThrow(/theme/)

    const missingTheme = record(structuredClone(lightConfig))
    delete missingTheme['theme']
    expect(() => normalizeSystemTemplateConfig(missingTheme)).toThrow(/theme/)

    const badColor = record(structuredClone(lightConfig))
    const badColors = record(badColor['colors'])
    badColors['heading'] = 'red'
    expect(() => normalizeSystemTemplateConfig(badColor)).toThrow(/20 项色板/)

    const missingCategory = record(structuredClone(lightConfig))
    const colors = record(missingCategory['colors'])
    delete colors['code']
    expect(() => normalizeSystemTemplateConfig(missingCategory)).toThrow(/20 项色板/)

    for (const theme of ['follow', 'any']) {
      const mismatch: unknown = {
        schemaVersion: 2,
        id: 'system.bad',
        source: 'system',
        names: { zh: '坏模板' },
        theme,
        colors: lightConfig.colors,
      }
      expect(() => normalizeSystemTemplateConfig(mismatch)).toThrow(/theme/)
    }

    const paired = record(structuredClone(lightConfig))
    delete paired['colors']
    paired['palettes'] = { light: lightConfig.colors, dark: darkConfig.colors }
    expect(() => normalizeSystemTemplateConfig(paired)).toThrow(/未知字段/)

    const unknownField = record(structuredClone(lightConfig))
    unknownField['extra'] = true
    expect(() => normalizeSystemTemplateConfig(unknownField)).toThrow(/未知字段/)

    const oldSchema = record(structuredClone(lightConfig))
    oldSchema['schemaVersion'] = 1
    expect(() => normalizeSystemTemplateConfig(oldSchema)).toThrow(/schemaVersion/)
  })
})
