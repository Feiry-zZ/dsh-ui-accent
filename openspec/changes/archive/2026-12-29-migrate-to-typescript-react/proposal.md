# Proposal

## Why

当前仓库的插件源码、脚本与测试全部是手写 JS/MJS，缺少静态类型和可机械执行的工程门禁，React 组件测试也依赖手写替身。DeepSeek Harness（DSH）已经提供成熟的 TypeScript、React、tsdown、Vitest 与 oxlint 工程基线，但本仓库尚未对齐。现在迁移可以在保持插件现有行为与 DSH 加载契约不变的前提下，把类型明确、构建可复现和规范可校验固化为长期约束。

## What Changes

- 手写代码全面迁移到 TypeScript：`src/`、`test/`、`scripts/`、`preview/` 与工具配置只使用 `.ts` / `.tsx`；禁止手写 `.js` / `.mjs` / `.cjs` / `.jsx`。DSH 加载所需的 `lib/**/*.js` 是唯一生成物例外，禁止手改，保留在仓库并随源码同次提交。
- 引入严格类型体系：拆分领域类型、配色状态、存储迁移、字典与 React 组件；使用 DSH 官方类型包描述 Context、locale 与 slot；启用 `strict` 及 DSH 的额外严格选项；禁止 `any`、`as unknown`、无理由断言与无说明 `@ts-ignore`；外部输入先按 `unknown` 校验。
- 开发工具版本对齐 DSH 根 `package.json` 的主流选择：TypeScript 6、tsdown、tsx、Vitest、oxlint、React 19 等；运行时环境沿用当前系统已有的 Node `24.20.0` 与 pnpm `12.18.0`，不安装额外 Node/pnpm；新增 `pnpm-lock.yaml`；声明 `engines.node: >=24.20.0` 与 `engines.dsh: ^0.4.0-rc.1`。
- 构建：使用 tsdown 生成 Host ESM `lib/index.js` 与客户端经典脚本 `lib/client.js`（`window.__ModuleLoader__.load` 包装）；React 与 `react/jsx-runtime` 从 DSH 模块表外部获取；CSS 通过 `?inline` 插件内联，`src/theme.css` 仍为样式唯一来源。
- 测试：5 组现有行为测试迁移为 Vitest + jsdom + `@testing-library/react`，使用真实 React；新增 bundle 契约测试与源码扩展名门禁；统一到 `pnpm check`。
- 脚本与文档：`build.mjs`、`install.mjs`、`preview/build-panel.mjs` 迁为 TS 并由 tsdown/tsx 执行；更新 `AGENTS.md` 固化源码语言、类型、构建、测试与打包规范；同步更新中英文 README 的安装与脚本命令。
- **BREAKING（仅开发与安装环境）**：开发命令统一到当前系统 pnpm `12.18.0`（Node 基线降为 `>=24.20.0`，不要求额外升级运行时）；插件开始声明支持的 DSH 范围为 `^0.4.0-rc.1`。插件运行时的取色、存储、国际化、样式与性能行为不变。
- 明确不改：插件 ID、存储键 `dsh-accent.colors.v3`、v1/v2 迁移与 stale 默认逻辑、15 个分类、8 套字典、CSS 类名与变量名、暂存与应用分离、拖动零根写入等。

## Capabilities

### New Capabilities

无。

### Modified Capabilities

无。本次是工程基线、构建工具链与源码语言迁移，不改变插件对用户或 DSH 暴露的运行时行为；现有 `accent-colors` 规范继续作为回归约束，因此不生成 specs 增量，变更在 `.openspec.yaml` 中声明 `skip_specs: true`。

## Impact

- 源码：`src/client.js` 拆分为 `src/client/` 下的 `.ts` / `.tsx` 模块；新增 `src/index.ts` 作为 Host 入口。
- 构建产物：`lib/index.js` 与 `lib/client.js` 改为 tsdown 生成，继续入库并保持在 `files` / `exports` 中。
- 依赖与工具链：新增 TypeScript、tsdown、tsx、Vitest、Testing Library、jsdom、oxlint、React 19 与 DSH 类型相关开发依赖；运行时仍为零 `dependencies`；以 `pnpm-lock.yaml` 取代 npm 锁文件。
- 脚本与测试：`build.mjs`、`install.mjs`、`preview/build-panel.mjs` 与 5 个旧测试文件被 TS 版本替换；新增 bundle 契约与源码策略测试。
- 文档：更新 `AGENTS.md`、`README.md`、`README.en.md` 及相关注释中的命令、文件路径与工程规范。
- 兼容性：插件运行时 API 与用户配置不变；开发环境统一到 Node `>=24.20.0` 与 pnpm `12.18.0`，并通过 `engines.dsh` 明确 DSH 支持范围。
