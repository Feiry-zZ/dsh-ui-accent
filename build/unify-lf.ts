import type { TsdownPlugin } from 'tsdown'

/** 判断外部输入是否为普通对象。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** 把 sourcemap 的 sourcesContent 统一为 LF 行尾，保留其余字段与原始结尾换行。 */
function normalizeMapLineEndings(raw: string): string {
  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    return raw
  }
  if (!isRecord(parsed) || !Array.isArray(parsed.sourcesContent)) {
    return raw
  }
  const normalized = parsed.sourcesContent.map((entry: unknown) =>
    typeof entry === 'string' ? entry.replace(/\r\n?/g, '\n') : entry,
  )
  const trailingNewline = raw.endsWith('\n') ? '\n' : ''
  return `${JSON.stringify({ ...parsed, sourcesContent: normalized })}${trailingNewline}`
}

/**
 * 在产物写出前统一 sourcemap 内嵌源码的行尾：Windows 上以 CRLF 检出的源文件
 * 会让 `sourcesContent` 带入 CRLF，导致同一份源码在不同平台构建出的 map 字节不一致。
 * @returns tsdown 插件实例。
 */
export function unifySourceMapLfPlugin(): TsdownPlugin {
  return {
    name: 'ui-accent-unify-sourcemap-lf',
    generateBundle(_options, bundle) {
      for (const output of Object.values(bundle)) {
        if (output.type !== 'asset' || !output.fileName.endsWith('.map')) {
          continue
        }
        const raw =
          typeof output.source === 'string'
            ? output.source
            : new TextDecoder().decode(output.source)
        output.source = normalizeMapLineEndings(raw)
      }
    },
  }
}
