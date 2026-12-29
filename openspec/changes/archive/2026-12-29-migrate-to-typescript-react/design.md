# Design

## Context

当前实现集中在 `src/client.js`（单文件、`React.createElement`、模块级配色状态与 8 套字典），Host 逻辑直接手写在 `lib/index.js`，构建由 `build.mjs` 做一次 CSS 字符串替换，5 个自测通过 `window.__ModuleLoader__` 加载产物并注入手写 React 替身。现有 `accent-colors` 规范定义了 15 个分类、暂存与应用分离、持久化迁移、8 语言与性能红线；本次迁移不得改变这些运行时行为。

DSH 的实际加载契约是：Host 入口为 ESM `lib/index.js`，客户端入口为经典脚本 `lib/client.js`（`window.__ModuleLoader__.load({ id, factory })`），浏览器模块表提供 `react` 与 `react/jsx-runtime`。DSH 自身的 `clientBundle()` 是 monorepo 内部工具，依赖工作区脚本与内部包，不是可独立安装的公共构建 API。

## Goals / Non-Goals

**Goals:**

- 让仓库中的手写源码、测试、脚本与工具配置全部成为严格的 TypeScript（`.ts` / `.tsx`），并让类型约束可被 `tsc` 与类型感知 lint 验证。
- 对齐 DSH 根 `package.json` 的有效工具链基线（pnpm、Node、TypeScript、tsdown、tsx、Vitest、oxlint、React 19），同时不引入其 monorepo 专用工具。
- 用最少的本地配置生成与 DSH 契约一致的 Host/Client 产物，保持 React 从模块表获取、CSS 单一真源、打包路径与导出不变。
- 用真实 React 测试与可执行门禁替代手写替身和口头约定，使源码语言、类型、构建、打包与文档规则长期可校验。

**Non-Goals:**

- 不改变任何用户可见功能、文案、配色默认值、CSS 选择器、交互流程、HTML 结构语义或无障碍行为。
- 不改变插件 ID、`dsh` 清单字段、`exports` / `files` 的运行时路径、存储键、v1/v2 迁移链与 stale 默认逻辑。
- 不引入新的运行时依赖、状态管理库、UI 组件库或 CSS 处理流水线。
- 不发布公共 `.d.ts` 类型声明，不做版本号升级、npm 发布、GitHub Release 或 CI 工作流新增。
- 不修改 DSH 源码或其内部构建 preset。

## Decisions

### 1. 只禁止手写 JS，生成物 `lib/**/*.js` 是唯一例外

**决策**：`src/`、`test/`、`scripts/`、`preview/` 与工具配置只允许 `.ts` / `.tsx`，纯类型声明允许 `.d.ts`；禁止手写 `.js` / `.mjs` / `.cjs` / `.jsx`。`lib/index.js`、`lib/client.js` 及 source map 由 tsdown 生成、保留在仓库中并禁止手改，文件头带生成标记。

**理由**：DSH 的 Host/Client 加载路径与 `exports` 明确指向 `lib/index.js` / `lib/client.js`，DSH 官方包也采用这些路径。若连生成物也禁止 `.js`，将无法同时满足“对齐 DSH 契约”；若删除 `lib/` 改为安装时构建，则会破坏 DSH 直接链接本地目录或 git 包的加载方式。把例外限定在生成物，才能既守住“插件源码必须使用 TS/TSX”，又保持 DSH 兼容。

**备选**：

- 仓库内完全禁止 `.js`：需要重命名产物或改变加载方式，与 DSH 契约冲突，否决。
- 只禁止源码、不约束生成物：无法防止产物被手改，因此增加生成标记与 `verify:source` / bundle 测试。

### 2. 对齐 DSH 的工具链基线，但不复制 monorepo 专用设施

**决策**：开发工具版本对齐 DSH 根 `package.json`：TypeScript `^6.0.3`、`tsdown ^0.22.2`、`tsx ^4.23.13`、`vitest ^4.1.11`、`oxlint 1.81.0`、`oxlint-tsgolint 7.0.2001`、React `^19.3.1`；测试配套 `@testing-library/react ^16.3.3`、`@testing-library/dom ^10.4.1`、`jsdom 29.1.1`；类型配套 `@types/node ^22.20.1`、`@types/react ~19.3.2`、`@types/react-dom ~19.3.0`。宿主运行时沿用当前系统已有版本，不安装额外 Node/pnpm：`packageManager: pnpm@12.18.0`、`engines.node: >=24.20.0`。提交 `pnpm-lock.yaml`，并声明 `engines.dsh: ^0.4.0-rc.1`。

不引入 DSH monorepo 的 `tsc-compat`、`typescript7` 别名、`tsdown.client.ts`、`jscpd` 或其他与本插件无关的根依赖；这些设施依赖工作区布局或承担整套仓库级职责，直接复制会制造脆弱的伪对齐。

**理由**：开发工具选型、主版本与严格检查规则需要与 DSH 一致，才能让插件开发体验和产物契约可预期；但 monorepo 专用工具不是独立包的稳定公共 API，宿主 Node/pnpm 版本也以当前系统为准，不因对齐工具链而要求额外安装运行时。通过 `engines.node: >=24.20.0` 与 `engines.dsh: ^0.4.0-rc.1` 明确当前验证基线。

**备选**：

- 继续使用 npm + `node` 脚本：无法获得 DSH 同级的打包、类型感知 lint 与测试基线，否决。
- 逐项复制 DSH 根 `devDependencies`：引入大量无关依赖与 monorepo 路径，否决。
- 要求与 DSH 根完全相同的 Node/pnpm 版本：需要安装额外运行时，与当前“只使用系统 Node/pnpm”的环境约束冲突，否决。
- 不声明 `engines.dsh`：运行时兼容范围不明确，否决；若未来需要支持更早 DSH，应在验证后显式放宽并记录。

### 3. TypeScript 按编译面拆分，并明确领域与 DSH 契约类型

**决策**：采用 `tsconfig.base.json` + `tsconfig.client.json` + `tsconfig.node.json` 的编译面拆分：

- Client 配置包含 `src/client/`，启用 DOM 类型与 `jsx: react-jsx`，不注入 Node 类型，防止浏览器代码意外使用 Node API。
- Node 配置包含 Host、工具配置、脚本、测试与预览，启用 Node 环境类型；测试文件可同时使用 DOM 类型。
- 共享基线采用 DSH 的严格选项：`strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`、`noFallthroughCasesInSwitch`、`noUnusedLocals`、`noUnusedParameters`、`target: es2024`、`moduleResolution: bundler`。

领域类型集中在 `src/client/types.ts`：

- `AccentKey` 由分类键常量推导，`ColorValue = string | null`，`ColorMap = Record<AccentKey, ColorValue>`。
- 存储信封显式声明 `version: 3` 与 `Partial<ColorMap>`，历史存储读取结果用判别式结构表示“已迁移/未迁移”。
- 组件定义 `HexFieldProps`、`ColorRowProps`、`AccentPreviewProps`、`AccentSectionProps` 等显式 Props，事件使用 React 的 DOM 事件类型，ref 使用 `useRef<HTMLDivElement | null>(null)`。
- 字典以 `zh.ts` 的 `MessageKey` 为真源，其余语言用 `satisfies Record<MessageKey, string>` 约束；通过 DSH `LocaleNamespaceMap` 模块增补让 slot 注入的 `t` 也带键类型。
- Context、locale 与 slots 优先使用 DSH 官方类型包（`@deepseek-ai/cordis`、`@deepseek-ai/dsh-client-locale`、`@deepseek-ai/dsh-client-ui-slots`、`@deepseek-ai/dsh-client-ui-settings` 等），全部只作为 `devDependencies` 与 `import type` 使用，运行期擦除。官方类型未覆盖的可选内部服务用本地窄接口并在注释中注明来源。

外部边界（`localStorage`、JSON、旧存储）先按 `unknown` 读取，使用类型守卫与校验函数收窄；禁止 `any`、`as unknown`、无理由的非空断言与无说明 `@ts-ignore`。导出函数、导出组件、Context 与公共数据结构必须有显式类型；局部变量允许由类型明确的表达式推断。

**理由**：Client/Node 分面能在编译期阻止 Node API 进入浏览器 bundle；领域类型与 `MessageKey` 把关键不变量前移到编译期，减少仅靠运行时断言维护的契约。

**备选**：

- 单一 tsconfig 同时开放 DOM 与 Node 类型：配置简单，但无法防止 Client 代码依赖 Node，否决。
- 手写宽泛的结构化 Context 接口：实现简单，但与 DSH 契约重复且容易漂移；仅作为官方类型缺口的最小补充。
- 允许局部 `any` 换取迁移速度：与本变更目标冲突，否决。

### 4. 用 tsdown 生成两份产物，并在本地实现最小 DSH 包装

**决策**：

- `tsdown.config.ts` 包含两个配置：Host 从 `src/index.ts` 生成 `lib/index.js`（ESM、Node、ES2024）；Client 从 `src/client/index.tsx` 生成 `lib/client.js`（CJS 格式、browser、ES2024、自动 JSX）。
- Client 使用 `banner/footer` 生成 `window.__ModuleLoader__.load({ id, factory })`，`factory` 内通过 `intro` 建立 `module` / `exports` 并返回 `module.exports`，与 DSH 的加载约定一致。
- 外部依赖仅包含 `react` 与 `react/jsx-runtime`；不打包 React，不引入第二份运行时；不声明额外的非基线 `dsh.client.external`。
- 样式通过本地 tsdown 插件处理 `*.css?inline`：`import themeCss from '../theme.css?inline'` 返回原始 CSS 字符串，并新增 `assets.d.ts` 声明该模块；`src/theme.css` 仍为唯一来源。不引入 lightningcss 或完整 CSS 构建链，避免改变现有 CSS 文本与行为。
- 产物带 source map 与生成标记，提交进仓库并保持在 `files` / `exports` 中。`test` 脚本先执行 `pnpm build`，确保 bundle 契约测试针对最新产物；`prepublishOnly` 统一执行 `pnpm check`。

**理由**：DSH 的 `clientBundle()` 依赖 monorepo 内部模块，本插件无法稳定复用；只复刻其必要的闭包工厂格式，配合 bundle 契约测试验证，比整段复制或依赖内部路径更可控。保留 `lib/` 入库可继续支持 DSH 的本地链接与 git 安装路径。

**备选**：

- 直接 import DSH 的 `tsdown.client.ts`：依赖工作区相对路径与内部包，不可作为独立包依赖，否决。
- 继续手写 `build.mjs` 做 CSS 替换：无法产出类型安全的 React 组件与统一 source map，且与 DSH 工具链不一致，否决。
- 删除 `lib/` 改为安装时构建：破坏 DSH 直接加载仓库目录的行为，否决。

### 5. 保持模块级配色控制器，作为 React 组件与测试的单一状态源

**决策**：

- 将 `src/client.js` 拆为 `colors.ts`（默认值、校验、存储与迁移）、`state.ts`（`applied` / `draft`、订阅、应用与重置、视觉刷新与延迟定位）、`catalog.ts`（分组与预览行）、`i18n/`（8 套字典与键类型）、`components/`（React 组件）与 `index.tsx`（插件入口和既有导出）。
- 保留现有模块级控制器与导出名称（`AccentSection`、`AccentPreview`、`SETTINGS_NS`、`DICTS`、`SUPPORTED_LOCALES`、`COLOR_DEFAULTS`、状态与纯函数等），它们是当前 preview 与测试使用的兼容面；`apply` / `inject` 继续作为 DSH 插件入口。
- 组件使用函数组件与 Hooks，`AccentSection` 通过既有订阅函数获取颜色变化；不引入外部状态库。
- 严格保留性能结构：取色事件只修改 `draft` 与面板作用域变量；根元素只在启动恢复或 `applyDraft()` 时按差异键批量写入；拖动事件不做同步布局查询或 `localStorage` 写入；预览自动滚动仍延迟约 160ms。

**理由**：当前状态模型已经满足“暂存/应用分离”和性能红线，直接改写为组件本地状态会改变关闭面板丢弃、跨组件订阅和根元素写入时机。按职责拆分文件可以提升可读性与类型边界，同时不改变行为模型。

**备选**：

- 保持单文件仅改后缀为 `.tsx`：迁移风险表面较低，但类型与组件耦合、难以维护，也不符合企业级可维护性目标。
- 引入 Zustand/Redux 等状态库：增加运行时依赖并改变生命周期语义，收益不足，否决。
- 把 `applyDraft` 下沉到每个组件事件：会破坏批量写入与根元素唯一写入路径，否决。

### 6. 用真实 React + Vitest 测试行为，用独立测试守住构建契约

**决策**：

- 5 组现有行为迁移为 `test/render.spec.tsx`、`migration.spec.ts`、`stale-default.spec.ts`、`schedule.spec.ts`、`package.spec.ts`，使用 Vitest + jsdom + `@testing-library/react` + 真实 React。行为测试直接导入源码模块，使用 `vi.resetModules()` 与可控的 `localStorage` / `window` 替身隔离状态；组件与 DOM 断言使用真实 React 渲染。
- 新增 `bundle.spec.ts`：在隔离上下文中执行构建后的 `lib/client.js`，断言 `__ModuleLoader__.load` 的 `id`、factory 返回、外部 `require` 只含 React 相关模块、样式内联与导出函数完整。
- 新增 `source-policy.spec.ts` 与 `scripts/verify-source.ts`：扫描仓库中手写的 `.js` / `.mjs` / `.cjs` / `.jsx`，允许生成物 `lib/**/*.js`、依赖目录和 OpenSpec 目录；失败的提示直接指向迁移规范。
- `schedule.spec.ts` 继续用假动画帧/定时器与写入记录验证“拖动零根写入、应用一次写差异键、关闭丢弃 draft”；`render.spec.tsx` 继续验证按钮状态、预览作用域、样式注入、无障碍播报与 8 套字典。

**理由**：真实 React 能发现替身无法暴露的组件/Hook 行为问题；源码行为测试与产物契约测试分层，既能快速定位逻辑，又能守住 DSH 加载入口。

**备选**：

- 保留手写 React 替身：无法验证真实 React 的事件与渲染语义，与“React + 企业级测试”目标冲突，否决。
- 所有测试都加载编译后的 bundle：测试反馈慢且难以定位源码模块，保留一个 bundle 契约测试即可覆盖构建边界。
- 用 `node --test` 逐个运行：与 DSH 的 Vitest 基线不一致，且 jsdom/React 集成成本更高，否决。

### 7. 脚本、预览与文档共同迁移，门禁收敛到单一入口

**决策**：

- `build.mjs` 被 `tsdown.config.ts` 替换；`install.mjs` 迁为 `scripts/install.ts`；`preview/build-panel.mjs` 迁为 `preview/build-panel.ts`，使用 `react-dom/server` 渲染真实 `AccentSection`，不再维护手写元素树渲染器。
- 脚本入口统一为 `pnpm run build`、`pnpm run typecheck`、`pnpm run lint`、`pnpm run verify:source`、`pnpm run test`、`pnpm run check`、`pnpm run preview`、`pnpm run install:local` / `uninstall:local`。
- `AGENTS.md` 增加“源码语言与类型规范”作为工程约束：`.ts` / `.tsx` only、生成物例外、禁止手改、`any`/断言限制、类型与 DSH 契约、测试与构建命令；同步重写仓库结构、唯一真源、构建自测、打包契约与发布流程中的旧文件名和旧命令。
- `README.md` / `README.en.md` 同步更新本地安装/卸载命令与前置依赖说明，保持两份文档逐节对齐。
- 实现完成后先运行 `pnpm check` 与 `pnpm pack --dry-run`，再在真实 DSH 中安装并验证设置面板；环境固定使用当前系统 Node `>=24.20.0` 与 pnpm `12.18.0`，不安装额外 Node/pnpm，也不通过临时切换运行时来绕过验证。

**理由**：迁移后的规范和脚本必须一起可执行，否则文档会迅速与真实工程脱节；将全部检查收口到一个 `pnpm check`，便于本地和未来 CI 使用。

**备选**：

- 只迁移 `src/`，保留 `.mjs` 脚本与旧测试：违反“禁止手写 JS”约束，否决。
- 在 AGENTS 只写原则、不落地门禁：规则无法防止回退，否决。

## Risks / Trade-offs

- [本地 DSH 包装与官方 `clientBundle()` 细节产生偏差] → 只实现当前插件需要的 `__ModuleLoader__.load` 闭包工厂、CJS 导出与 React 外部依赖格式；用 `bundle.spec.ts` 校验注册与 `require` 清单，并在真实 DSH 页面安装验证；若未来需要 CSS Modules 或多 chunk，再评估复用更完整的构建方案。
- [DSH 类型包为预发布版本、类型声明可能缺失或不完整] → 固定 `0.4.0-rc.1` 的 devDependencies 并只做 type-only import；若官方声明不覆盖某个内部边缘，补最小本地窄接口并注明来源，不改成 `any`；在 `pnpm typecheck` 中把缺口显式暴露出来。
- [真实 React 替换替身后暴露既有组件行为差异] → 先完成 5 组行为迁移并保留相同断言，再删除替身；以现有 `accent-colors` 规范为准，差异若属于真实 bug 则在迁移内修复并补测试，若属于产品行为变更则拒绝纳入本次变更。
- [CSS `?inline` 插件改变样式文本] → 插件只读取原文件并返回字符串，不做压缩、重写或选择器转换；现有 CSS 选择器/面板规则测试与预览截图继续作为回归断言。
- [React 迁移导致拖动性能回退] → 保持模块级状态、`requestAnimationFrame` 合并与 160ms 延迟定位；`schedule.spec.ts` 继续断言根元素零写入、一次批量应用与关闭丢弃；组件渲染路径不新增同步布局查询。
- [`lib/` 产物与源码脱节] → 生成标记 + `test` 前强制构建 + `prepublishOnly` 执行完整 `pnpm check`；提交要求 `src/` 与 `lib/` 同步；后续可在 CI 增加干净构建差异检查，但本次不新增 CI 配置。
- [工具链的 Node/pnpm 版本与 DSH 根存在差异] → 开发工具主版本仍对齐 DSH，但宿主运行时沿用当前系统（Node `>=24.20.0`、pnpm `12.18.0`）；在 AGENTS 与 README 明确记录该基线，后续升级工具链时统一评估，不安装额外 Node/pnpm 掩盖环境差异。
- [`engines.dsh` 收窄安装兼容范围] → 仅声明当前已验证的 `^0.4.0-rc.1`；在 README/发布说明中提示。若需要支持旧版本，必须先用对应 DSH 版本完成验证再调整范围。

## Migration Plan

1. **环境与基线**：沿用当前系统 Node `24.20.0` 与 pnpm `12.18.0`，不安装额外运行时；更新 `package.json` 的 engines（`node: >=24.20.0`、`dsh: ^0.4.0-rc.1`）、packageManager（`pnpm@12.18.0`）、scripts 与 devDependencies，新增 `pnpm-lock.yaml`、tsconfig 分层、`.oxlintrc.json`、Vitest 与 tsdown 配置。
2. **Host 与构建骨架**：把 `lib/index.js` 的源码迁入 `src/index.ts`，建立 Host/Client 双配置 tsdown 与 CSS `?inline` 插件，先验证产出的 `lib/index.js` / `lib/client.js` 可被现有加载方式读取。
3. **Client 类型化与拆分**：按类型/配色存储/状态/目录/字典/组件拆分 `src/client/`，将 `React.createElement` 改写为 TSX 函数组件；保留 `apply`、`inject` 与既有 helper 导出。
4. **脚本与测试迁移**：将安装、预览脚本改为 `.ts`；以 Vitest + 真实 React 重写 5 组行为测试，新增 bundle 契约与源码策略测试；删除手写 React 替身与旧 `.mjs` 测试。
5. **文档与门禁**：重写 `AGENTS.md` 相关章节，更新中英文 README 命令，完成 `verify:source`、typecheck、lint、test、build 的统一入口。
6. **验收与回滚**：运行 `pnpm check`、`pnpm pack --dry-run`，并在真实 DSH 中安装验证面板与配色行为。由于不改存储 schema、不引入运行时数据迁移，回滚只需回退本次提交（含 `lib/` 产物）；若 DSH 现场验证失败，保留旧产物版本回退，不发布新版本。
