# Tasks

## 1. 环境与工具链基线

- [x] 1.1 使用当前系统已有的 Node `24.20.0` 与 pnpm `12.18.0`，不安装额外 Node/pnpm；验证 `node --version` 为 `v24.20.0`、`pnpm --version` 为 `12.18.0`，并记录降低后的 engines 基线为 Node `>=24.20.0`
- [x] 1.2 更新 `package.json` 的 `packageManager`（`pnpm@12.18.0`）、`engines`（`node: >=24.20.0`、`dsh: ^0.4.0-rc.1`）、`scripts` 与按 `design.md` 选定的开发依赖，保持运行时 `dependencies` 为空；验证 `pnpm install` 成功、`pnpm-lock.yaml` 生成、`pnpm exec tsc --version`、`pnpm exec tsdown --version`、`pnpm exec vitest --version` 可执行
- [x] 1.3 清理旧 npm 锁文件并检查 `.gitignore`；验证仓库根存在 `pnpm-lock.yaml`、不存在 `package-lock.json`，`node_modules` 与预览生成 HTML 仍被忽略而 `lib/` 不被忽略
- [x] 1.4 新增 `tsconfig.base.json`、`tsconfig.client.json`、`tsconfig.node.json` 与 `tsconfig.json`，落实 DSH 严格选项与 Client/Node 编译面拆分；验证 `pnpm exec tsc --showConfig -p tsconfig.client.json` 与 `pnpm exec tsc --showConfig -p tsconfig.node.json` 均能解析配置，后续源文件通过 `pnpm run typecheck` 检查
- [x] 1.5 新增 `.oxlintrc.json`、`vitest.config.ts` 与 `test/setup.ts`；验证 `pnpm exec oxlint .` 在当前基线通过、`pnpm exec vitest run --passWithNoTests` 成功

## 2. Host 入口与打包契约

- [x] 2.1 将 `lib/index.js` 的逻辑迁入 `src/index.ts`，为 Host 上下文、可选 `clientModules` 服务与日志函数声明明确类型；验证 `pnpm exec tsc -p tsconfig.node.json --noEmit` 与 `pnpm run lint` 通过，且 Host 逻辑不再位于手写 JS
- [x] 2.2 新增 Host 侧 `tsdown.config.ts` 配置并加入生成文件头标记，由 `src/index.ts` 生成 `lib/index.js`（ESM、Node、ES2024）；验证 `pnpm run build` 成功，`node --input-type=module -e "import('./lib/index.js').then(m => ...)"` 可读取 `name` 与函数 `apply`，且 `lib/index.js` 带生成标记
- [x] 2.3 将打包契约测试迁移为 `test/package.spec.ts`（Vitest），覆盖 `dsh.bundle.patch`、`dsh.client`、`exports`、`files`、locale、icon、`prepublishOnly` 与插件包名；验证 `pnpm exec vitest run test/package.spec.ts` 通过

## 3. Client 类型化、React 组件与行为测试

- [x] 3.1 新增 `src/client/types.ts` 与 `src/client/colors.ts`，迁入分类键、默认色、stale 默认、颜色校验、存储信封、v1/v2 迁移与保存逻辑，并全部使用显式类型与 `unknown` 边界校验；新增 `test/migration.spec.ts` 与 `test/stale-default.spec.ts`，验证 `pnpm exec vitest run test/migration.spec.ts test/stale-default.spec.ts` 通过
- [x] 3.2 新增 `src/client/state.ts`，迁入 `applied` / `draft` 状态、订阅、`applyDraft`、重置、逐帧视觉刷新、160ms 延迟定位与作用域写入，保留既有导出名称；新增 `test/schedule.spec.ts`，验证拖动零根写入、应用一次写差异键、关闭丢弃 draft 的断言全部通过
- [x] 3.3 新增 `src/client/i18n/` 下的 `zh.ts`、其余 7 套字典与 `index.ts`，用 `MessageKey` 与 `satisfies Record<MessageKey, string>` 约束键集，并增补 DSH locale 命名空间类型；新增 `test/i18n.spec.ts` 验证 8 套语言键集一致、无空文案与零宽字符，且 `pnpm exec tsc -p tsconfig.client.json --noEmit` 通过
- [x] 3.4 新增 `src/client/catalog.ts` 与 `src/client/components/` 下的 `HexField.tsx`、`ColorRow.tsx`、`AccentPreview.tsx`、`AccentSection.tsx`，使用函数组件、Hooks、显式 Props、DOM 事件类型与 ref 类型，保留原 CSS 类名、文案键与无障碍属性；验证 `pnpm run typecheck` 与 `pnpm run lint` 通过
- [x] 3.5 将面板交互测试迁移为 `test/render.spec.tsx`，使用真实 React、`@testing-library/react` 与 jsdom，覆盖面板文案、全部语言抽查、应用按钮启用/禁用、暂存与应用、预览作用域、样式注入、持久化、无障碍播报与初始状态；验证 `pnpm exec vitest run test/render.spec.tsx` 通过
- [x] 3.6 新增 `src/client/index.tsx`，实现 `apply`、`inject`、样式注入、locale 注册与设置页注册，并保留现有 `AccentSection`、`AccentPreview`、`SETTINGS_NS`、`DICTS`、`SUPPORTED_LOCALES`、`COLOR_DEFAULTS`、状态与纯函数导出；验证 `test/render.spec.tsx` 中插件注册、样式注入与 locale 断言通过
- [x] 3.7 在 `tsdown.config.ts` 增加 Client 配置与本地 `*.css?inline` 插件，新增 `src/client/assets.d.ts`，输出 `lib/client.js` 经典脚本包装、source map 与生成标记，并将 `react` / `react/jsx-runtime` 保持为 DSH 模块表外部依赖；验证 `pnpm run build` 成功且 `lib/client.js` 含 `window.__ModuleLoader__.load` 与插件 ID
- [x] 3.8 新增 `test/bundle.spec.ts`，在隔离环境执行构建后的 `lib/client.js`，断言注册 ID、factory 返回值、仅请求 React 相关模块、样式内联与导出函数完整；验证 `pnpm exec vitest run test/bundle.spec.ts` 通过
- [x] 3.9 删除 `src/client.js` 并清理其旧引用；验证上述 Client 行为测试与 `pnpm run typecheck` 仍通过，且 `src/` 下不存在手写 JS 文件

## 4. 脚本、预览与旧工程文件清理

- [x] 4.1 将 `install.mjs` 迁移为 `scripts/install.ts` 并为路径检查、链接、备份、patch 操作补充明确类型，保持 CLI 行为；更新 `package.json` 的 `install:local` / `uninstall:local` 命令，验证 `pnpm run typecheck` 与 `pnpm run lint` 通过且源码中不再存在 `install.mjs`
- [x] 4.2 将 `preview/build-panel.mjs` 迁移为 `preview/build-panel.ts`，使用真实 React 与 `react-dom/server` 渲染 `AccentSection`，移除手写 React 替身与元素树渲染器；验证 `pnpm run preview` 成功生成 `preview/panel.html` 与 `preview/panel-en.html`，其中包含中英文面板文案和预期类名
- [x] 4.3 删除 `build.mjs`、`install.mjs`、`preview/build-panel.mjs` 及 5 个旧 `test/*-test.mjs` 文件；验证 `pnpm run build`、`pnpm exec vitest run` 仍通过，且仓库手写源码中不再有旧脚本或旧测试文件
- [x] 4.4 更新 `README.md` 与 `README.en.md` 的本地安装/卸载命令、Node/pnpm 前置要求与说明，保持两份文档逐节对齐；验证文中不再出现 `install.mjs`，所有文档命令均能在 `package.json` 的 scripts 中找到
- [x] 4.5 更新 `AGENTS.md` 的仓库结构、唯一真源、构建与自测命令、测试文件表及脚本说明，使其不再引用旧 `.mjs` 文件、`npm test` 或 `node build.mjs`；验证 `Select-String` 检查上述旧引用无残留，且新的 `pnpm` 命令可直接执行

## 5. 源码规范、类型门禁与文档收口

- [x] 5.1 新增 `scripts/verify-source.ts` 与 `test/source-policy.spec.ts`，扫描手写 `.js` / `.mjs` / `.cjs` / `.jsx`，仅允许 `lib/**/*.js` 生成物、依赖目录与 OpenSpec 目录，并用临时目录测试拦截与放行两种情况；验证 `pnpm exec vitest run test/source-policy.spec.ts` 与 `pnpm run verify:source` 通过
- [x] 5.2 由 `scripts/verify-source.ts` 的测试补齐生成物标记检查，并扩展 `package.spec.ts` / `bundle.spec.ts` 断言 `lib/index.js`、`lib/client.js` 均带生成标记且不是手写入口；验证相关 Vitest 用例全部通过
- [x] 5.3 重写 `AGENTS.md` 的源码语言与类型规范章节，写明只允许 `.ts` / `.tsx`、禁止手写 `.js/.mjs/.cjs/.jsx`、`lib/**/*.js` 生成物例外与禁止手改、禁止 `any`/`as unknown`/无理由断言、导出与边界的显式类型要求、DSH 官方类型与 React 规范；验证章节包含可执行的 `pnpm verify:source`、`pnpm typecheck`、`pnpm lint`、`pnpm test`、`pnpm check` 命令说明
- [x] 5.4 更新 `AGENTS.md` 的打包契约、国际化键类型、存储迁移、性能红线、发布与 Windows 说明，使其与最终目录、脚本和工具链一致；验证文档中不再存在旧文件名/旧命令，并核对两份 README 与 AGENTS 的命令一致

## 6. 集成验收

- [x] 6.1 在干净安装依赖后运行 `pnpm check`，确认 `verify:source`、`typecheck`、`lint`、`build` 与全部 Vitest 测试均通过；记录实际输出与任何环境限制
- [x] 6.2 运行 `pnpm pack --dry-run`，确认发布包包含 `lib`、`src`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、两份 README 与 `package.json`，不包含手写 JS、旧锁文件或预览生成物；同时检查 `lib/index.js` 为 ESM、`lib/client.js` 为带生成标记的 `__ModuleLoader__.load` 包装
- [x] 6.3 在可用的真实 DSH 环境中安装本插件并打开设置页，验证插件加载、取色面板展示、拖动预览、点击应用、关闭丢弃、8 种语言切换与重启后配色恢复；记录验证结果或明确记录无法现场验证的限制（已确认本地 link 安装成功、Host 日志 `client bundle ready` 与 `settings.section` 槽位 `accent` 为 active；界面点击/截图因桌面权限申请超时未能执行）
- [x] 6.4 核对运行时不变项：插件 ID、存储键 `dsh-accent.colors.v3`、v1/v2 迁移与 stale 默认、15 个分类、8 套字典、CSS 类名/变量名、`dsh.bundle.patch` 与 `dsh.client` 清单均未被改变；验证方式为现有测试断言加改动清单人工核对

## Workflow follow-up

- 实施完成并通过上述验收后，按 OpenSpec 归档流程归档本变更。
