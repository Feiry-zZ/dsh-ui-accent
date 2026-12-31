# AGENTS.md

## 定位与完成标准

- 本仓库是 DSH 客户端 UI 插件，以组合包发布为 `@feiry-zz/dsh-ui-accent`。客户端使用 TypeScript 与 React 19，包管理使用 pnpm；运行期没有依赖，React 由 DSH 模块表提供。
- 交付前运行 `pnpm run check`。`lib/` 与 `src/client/generated/system-templates.json` 是入库构建产物，禁止手改；修改 `src/` 或系统模板配置后运行 `pnpm run build`，让产物与源文件在同一次提交中更新。

## 高影响约束

- 客户端保持 `window.__ModuleLoader__.load({ id, factory })` 经典脚本包装，注册 `id` 等于包名；只有 Host 入口使用 ESM。客户端只能向外部请求 `react` 与 `react/jsx-runtime`；DSH 客户端包只用于类型，不得进入运行时依赖或打包结果。
- 打包契约由 `test/package.spec.ts` 与 `test/bundle.spec.ts` 守住：保留 `dsh.bundle.patch` 和 `dsh.client.inject` 中的主题服务，不能以 `pnpm pack --dry-run` 代替测试。
- 最终主题只认 DSH 解析后的 `active.colorScheme`，并订阅 `theme/change`；不得用“跟随系统”偏好或 `data-ds-theme-source` 推断。
- 颜色交互只改草稿与面板作用域；未应用草稿不得进入模板、`localStorage` 或页面根元素。根写入、模板切换、存储迁移与旧默认的处理只能按规格和测试执行。
- 历史命名与数据是兼容契约：`--dsh-accent-*`、`html[data-dsh-accent-think]`、旧颜色键 `dsh-accent.colors.v3/v2/v1`、`dsh-accent.templates.v4` 及旧默认只作兼容读取；当前存储是 `dsh-accent.templates.v5`，改动前必须有迁移方案。
- 客户端模块导入不得读写存储、操作 DOM 或启动调度，也不要恢复模块级可变状态。每次插件激活创建一个状态实例，由入口持有，UI 只经上下文使用它。
- 状态与领域模块不得直接访问 `document`、`window`、`localStorage` 或全局计时器；浏览器副作用经适配器注入并由 `ctx.effect` 拥有。停用时清理本实例的样式与根元素输出，但不得删除用户持久化数据。
- 客户端发布入口只导出 DSH 需要的 `apply` 与 `inject`；测试、预览和工具直接使用内部模块，必要时用内存夹具构造实例，不依赖发布入口的内部导出，也不保留生产测试后门。

## 按任务读取

- 颜色分类、原色、预览与应用、可访问性、交互性能：先读 [accent-colors 规格](./openspec/specs/accent-colors/spec.md)，以及 [schedule.spec.ts](./test/schedule.spec.ts)、[render.spec.tsx](./test/render.spec.tsx)、[colors.spec.ts](./test/colors.spec.ts)。
- 模板模型、最终主题、选择切换与主题服务：先读 [color-templates 规格](./openspec/specs/color-templates/spec.md)，以及 [theme-integration.spec.ts](./test/theme-integration.spec.ts)、[theme-source.spec.ts](./test/theme-source.spec.ts)。
- 模板存储、迁移、系统模板配置与旧默认：先读 [color-templates 规格](./openspec/specs/color-templates/spec.md)，以及 [migration.spec.ts](./test/migration.spec.ts)、[stale-default.spec.ts](./test/stale-default.spec.ts)、[template-storage.spec.ts](./test/template-storage.spec.ts)、[system-templates.spec.ts](./test/system-templates.spec.ts)。
- 打包、模块契约、DSH API 或升级：以上述打包测试、当前安装的 DSH 类型包和官方文档为准，不从旧摘要冻结 API。
- 测试、文案、README、配图、提交与发布：按 [CONTRIBUTING.md](./CONTRIBUTING.md) 操作；项目命令和依赖以 [package.json](./package.json) 为准。

## 决策优先级

- 机械约束以类型、lint、配置与测试为准；DSH 平台事实以当前安装的版本、类型包与官方文档为准。
- 用户可见行为以 OpenSpec 为意图来源、以测试为可执行证据。两者冲突或需要新行为时，先澄清并更新规格与测试，不在本文件另立规则。
- 本文件只保留高影响、难以自动检查且动手前必须知道的事实，以及上述入口；普通维护流程归 `CONTRIBUTING.md`，产品行为归 OpenSpec。
