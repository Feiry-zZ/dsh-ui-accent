import { readFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'

import type { TsdownPlugin } from 'tsdown'

const INLINE_QUERY = '?inline'
const VIRTUAL_PREFIX = '\0ui-accent-css:'
const VIRTUAL_SUFFIX = '.inline'

/**
 * 把 `*.css?inline` 导入编译为 CSS 文本字符串模块；不压缩、不改写，仅统一为 LF 行尾，保证跨平台构建产物一致。
 * @returns tsdown 插件实例。
 */
export function cssInlinePlugin(): TsdownPlugin {
  return {
    name: 'ui-accent-css-inline',
    resolveId(source, importer) {
      if (!source.endsWith(`.css${INLINE_QUERY}`) || importer === undefined) {
        return null
      }
      const cssSource = source.slice(0, -INLINE_QUERY.length)
      return VIRTUAL_PREFIX + resolve(dirname(importer), cssSource) + VIRTUAL_SUFFIX
    },
    async load(id) {
      if (!id.startsWith(VIRTUAL_PREFIX)) {
        return null
      }
      const file = id.slice(VIRTUAL_PREFIX.length, -VIRTUAL_SUFFIX.length)
      this.addWatchFile(file)
      const css = (await readFile(file, 'utf8')).replace(/\r\n?/g, '\n')
      return `export default ${JSON.stringify(css)};`
    },
  }
}
