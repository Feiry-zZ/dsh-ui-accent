import { defineConfig } from 'tsdown'

import { cssInlinePlugin } from './build/css-inline.ts'
import { GENERATED_BANNER } from './build/generated.ts'
import { unifySourceMapLfPlugin } from './build/unify-lf.ts'
import { PLUGIN_ID } from './src/client/constants.ts'

export default defineConfig([
  {
    name: PLUGIN_ID,
    entry: { index: 'src/index.ts' },
    outDir: 'lib',
    format: ['esm'],
    platform: 'node',
    target: 'es2024',
    tsconfig: 'tsconfig.node.json',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: true,
    minify: false,
    plugins: [unifySourceMapLfPlugin()],
    outputOptions: {
      banner: `${GENERATED_BANNER}\n`,
    },
  },
  {
    name: `${PLUGIN_ID}/client`,
    entry: { client: 'src/client/index.tsx' },
    outDir: 'lib',
    format: 'cjs',
    platform: 'browser',
    target: 'es2024',
    tsconfig: 'tsconfig.client.json',
    fixedExtension: false,
    dts: false,
    clean: false,
    sourcemap: true,
    minify: false,
    checks: { legacyCjs: false },
    deps: {
      neverBundle: ['react', 'react/jsx-runtime'],
    },
    plugins: [cssInlinePlugin(), unifySourceMapLfPlugin()],
    outputOptions: {
      entryFileNames: 'client.js',
      banner: `${GENERATED_BANNER}\nwindow.__ModuleLoader__.load({ id: ${JSON.stringify(PLUGIN_ID)}, factory: (require) => {`,
      intro: 'var module = { exports: {} }; var exports = module.exports;',
      footer: 'return module.exports; } });',
    },
  },
])
