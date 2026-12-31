# AGENTS.md

面向 AI 编码助手与维护者的工程说明：源码规范、类型约束、构建、测试、打包契约与发布流程。
面向用户的功能说明、配色表、安装与卸载步骤在 [README.md](./README.md)（[English](./README.en.md)），本文件不重复。

## 1. 项目性质

- DSH（DeepSeek Harness）的**客户端 UI 插件**，以 **DSH 组合包（bundle）** 形式发布到 npm：`@feiry-zz/dsh-ui-accent`。
- 客户端使用 **TypeScript + React 19**，Host 使用 TypeScript + Node 标准库，包管理使用 pnpm，构建使用 tsdown；**没有任何运行时依赖**，React 由 DSH 浏览器模块表提供。
- `lib/` 是**提交进仓库的构建产物**（DSH 直接从仓库/包里加载它），所以改完 `src/` 必须执行 `pnpm run build` 并一起提交，否则源码与产物会脱节。
- Host 入口 `lib/index.js` 为 ESM；客户端 bundle `lib/client.js` 走 DSH 经典脚本契约：`window.__ModuleLoader__.load({ id, factory })`，`id` 必须等于包名。
- 当前声明的兼容基线：`engines.node >=24.20.0`、`engines.dsh ^0.4.0-rc.1`，包管理器固定为 `pnpm@12.18.0`。

## 2. 源码语言与类型规范

- **手写源码只允许 `.ts` 与 `.tsx`**。`src/`、`test/`、`scripts/`、`preview/`、`build/` 与工具配置全部遵守。
- **禁止手写 `.js`、`.mjs`、`.cjs`、`.jsx`**。不要通过改后缀保留无类型代码。
- 纯类型声明允许 `.d.ts`；`JSON`、`YAML`、`CSS`、`Markdown`、`SVG` 作为非代码资源允许。
- **唯一例外**：`lib/**/*.js` 与 source map 是 `pnpm run build` 生成的 DSH 加载产物，文件头带生成标记，**禁止手改**，必须与 `src/` 的改动在同一次提交里。
- `pnpm run verify:source` 会扫描仓库，发现 `lib/` 之外的手写 JS 家族文件立即失败；该门禁已纳入 `pnpm run check` 与 `prepublishOnly`。
- 编译按面拆分为 `tsconfig.client.json`（`src/client/`，DOM + `react-jsx`，不注入 Node 类型）与 `tsconfig.node.json`（Host、脚本、测试、预览、配置）；`pnpm run typecheck` 同时检查两面。
- 严格选项遵循 DSH 基线：`strict`、`noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`、`noImplicitOverride`、`noFallthroughCasesInSwitch`、`noUnusedLocals`、`noUnusedParameters`、`isolatedModules`、`allowImportingTsExtensions`。
- **明确类型要求**：
  - 导出函数、导出组件、组件 Props、状态结构、事件处理器、DSH 上下文与持久化结构必须有显式类型。
  - 禁止 `any`；禁止 `as unknown`、无理由的类型断言、无理由的非空断言与无说明的 `@ts-ignore`；局部变量可以由类型明确的表达式推断。
  - `localStorage`、JSON、旧存储等外部输入先按 `unknown` 读取，再用类型守卫或校验函数收窄。
- 配色与模板领域类型集中在 `src/client/types.ts`：`AccentKey`、`ColorValue = string | null`、`ColorMap`、`PartialColorMap`、`ResolvedScheme`、`TemplateScheme`、`SystemTemplate`、`SystemTemplateConfig`、`CustomTemplateRecord`、`TemplateStorageEnvelopeV5` 等；每个模板只属于浅色或深色一个主题并保存一份完整色板。模板配置校验在 `template-config.ts`，最终主题端口与 DSH 适配在 `theme-source.ts`，持久化与迁移在 `template-storage.ts`。
- 国际化使用 `src/client/i18n/zh.ts` 的 `MessageKey = keyof typeof zh` 作为真源；其余语言用 `satisfies Record<MessageKey, string>` 约束键集。`src/client/dsh.d.ts` 把 `'settings.uiAccent'` 增补进 DSH `LocaleNamespaceMap`。
- Context、locale、slots、Client 模块图、主题服务与设置页槽位使用 DSH 官方类型包（`@deepseek-ai/cordis`、client-modules、locale、ui-slots、ui-settings、ui-renderer、ui-theme 等），只放在 `devDependencies` 并以 `import type` 引入；运行期不打包它们。插件内部只保留测试可构造的窄接口 `AccentClientContext`、`ThemeSource` 与 `ThemeHost`，并让 `apply(ctx: Context)` 把官方上下文适配后传给实现。最终配色只读主题服务的 `active.colorScheme` 并订阅 `theme/change`，不得以 `data-ds-theme-source` 或“跟随系统”偏好本身判断最终主题。
- React 规范：函数组件 + Hooks，使用 `.tsx` 与自动 JSX 运行时；事件使用 `ChangeEvent<HTMLInputElement>`、`KeyboardEvent<HTMLInputElement>`；ref 使用 `useRef<HTMLDivElement | null>(null)`；不要把翻译结果缓存在组件里。
- 运行期只能从 DSH 模块表请求 `react` 与 `react/jsx-runtime`；禁止打包 React、引入第二份 React 或从 CDN 加载 React。
- 样式通过本地 `?inline` 插件从 `src/theme.css` 导入为字符串，保持单一来源。

## 3. 仓库结构

```
dsh-ui-accent/
├─ package.json              # dsh.bundle（组合包补丁）+ dsh.client（platform / inject）+ 工具链配置
├─ pnpm-lock.yaml            # pnpm 锁文件（入库）
├─ pnpm-workspace.yaml       # pnpm 12 配置：仅放行 esbuild 安装脚本
├─ cordis.patch.yml          # 组合包补丁：把自己注册成插件条目
├─ locale/                   # 插件管理里展示的标题与描述（8 种语言 meta）
├─ icon.svg                  # 插件图标（≤ 256 KiB）
├─ tsconfig.base.json        # 共享严格编译选项
├─ tsconfig.client.json      # Client 编译面（DOM + React JSX）
├─ tsconfig.node.json        # Host、脚本、测试、预览、配置编译面
├─ tsconfig.json             # solution 引用与编辑器入口
├─ tsdown.config.ts          # Host ESM 与 Client 经典脚本双配置
├─ vitest.config.ts          # Vitest + jsdom 配置
├─ .oxlintrc.json            # 类型感知 lint、React、风格与重复度规则
├─ build/
│  ├─ css-inline.ts          # *.css?inline tsdown 插件（统一 LF 行尾）
│  ├─ generated.ts           # 构建产物生成标记
│  ├─ system-templates.ts    # 系统模板配置目录加载与严格校验
│  ├─ generate-system-templates.ts # 生成客户端系统模板目录（--check 校验新鲜度）
│  └─ unify-lf.ts            # sourcemap sourcesContent 统一 LF 行尾插件
├─ templates/
│  └─ system/
│     ├─ default-light.json  # 默认浅色系统模板的原始色板（模板色板唯一来源）
│     └─ default-dark.json   # 默认深色系统模板的原始色板（模板色板唯一来源）
├─ src/
│  ├─ index.ts               # Host 入口：激活日志与启动图自检
│  ├─ theme.css              # 会话区选择器与设置面板样式（样式唯一来源）
│  └─ client/
│     ├─ index.tsx           # Client 入口：apply / inject / 样式 / locale / slot
│     ├─ constants.ts        # 插件 ID、命名空间、存储键、变量前缀与延迟常量
│     ├─ types.ts            # 配色、单主题模板与 v5 存储类型
│     ├─ colors.ts           # 20 分类、颜色校验与完整色板读取（不含默认色值）
│     ├─ template-domain.ts  # 模板色板合并、差异、默认 ID 与名称校验纯函数
│     ├─ template-config.ts  # 系统模板配置 schemaVersion 2 校验与目录转换
│     ├─ template-storage.ts # v5 读写、外部输入容错与 v4/旧颜色迁移
│     ├─ theme-source.ts     # ThemeSource 窄端口与 DSH 最终主题适配器
│     ├─ template-labels.ts  # 主题标签文案键与占位符格式化
│     ├─ state.ts            # 模板选择、主题、草稿来源、模板动作与根写入调度
│     ├─ generated/system-templates.json # 由配置生成的客户端目录（禁止手改）
│     ├─ catalog.ts          # 分组与预览行定义
│     ├─ assets.d.ts         # *.css?inline 模块声明
│     ├─ dsh.d.ts            # DSH LocaleNamespaceMap 类型增补
│     ├─ i18n/               # zh/en/ja/es/fr/de/ru/pt 字典与索引
│     └─ components/         # HexField / ColorRow / ColorPreview / AccentPreview / TemplateSection / TemplateDialogs / AccentSection
├─ scripts/
│  ├─ install.ts             # 本地链接安装/卸载脚本
│  └─ verify-source.ts       # 手写 JS 与生成物标记门禁
├─ lib/                      # 仅由 pnpm run build 生成
│  ├─ index.js               # Host ESM 入口
│  ├─ index.js.map
│  ├─ client.js              # DSH 客户端经典脚本 bundle
│  └─ client.js.map
├─ test/                     # Vitest 测试（真实 React + jsdom + Testing Library）
│  ├─ setup.ts
│  ├─ render.spec.tsx
│  ├─ template-state.spec.ts
│  ├─ template-storage.spec.ts
│  ├─ templates-domain.spec.ts
│  ├─ system-templates.spec.ts
│  ├─ theme-source.spec.ts
│  ├─ theme-integration.spec.ts
│  ├─ colors.spec.ts
│  ├─ migration.spec.ts
│  ├─ stale-default.spec.ts
│  ├─ schedule.spec.ts
│  ├─ i18n.spec.ts
│  ├─ package.spec.ts
│  ├─ bundle.spec.ts
│  └─ source-policy.spec.ts
└─ preview/                  # 文档配图工具与截图
   ├─ preview.html           # 效果预览页（?lang=en 切换英文）
   ├─ build-panel.ts         # 渲染真实面板为静态页（输出 panel*.html，不入库）
   └─ *.png                  # README 配图（入库）
```

## 4. 工具链与版本基线

- 运行时沿用当前系统版本：Node `24.20.0`（要求 `>=24.20.0`）、pnpm `12.18.0`；不要为对齐 DSH 额外安装 Node/pnpm。
- 开发工具与 DSH 根 `package.json` 的主流版本对齐：TypeScript `^6.0.3`、tsdown `^0.22.2`、tsx `^4.23.13`、Vitest `^4.1.11`、React `^19.3.1`、`@types/react ~19.3.2`、`@types/react-dom ~19.3.0`、jsdom `29.1.1`、`@testing-library/react ^16.3.3`、`@testing-library/dom ^10.4.1`、oxlint `1.81.0`、`oxlint-tsgolint 7.0.2001`。
- DSH 官方类型相关开发依赖固定到 `0.4.0-rc.1`（具体清单见 `devDependencies`），全部只用于类型；主题类型包 `@deepseek-ai/dsh-client-ui-theme` 固定 `0.4.0-rc.2`，已核对 `0.4.0-rc.1` 源码同样提供 `ThemeRuntime`、`active.colorScheme`、`theme/change` 与 `setTheme` 接口，兼容基线仍为 `^0.4.0-rc.1`。运行期仍为零 `dependencies`。
- 不引入 DSH monorepo 专用的 `tsc-compat`、`typescript7` 别名、内部 `tsdown.client.ts` 或无关根依赖。
- 依赖管理只用 pnpm；`pnpm-workspace.yaml` 只声明 esbuild 安装脚本放行。不要在仓库内新增 npm 锁文件。

## 5. 唯一真源与生成物

| 内容 | 位置 | 规则 |
| --- | --- | --- |
| 会话着色选择器、面板样式与预览表面令牌 | `src/theme.css` | 唯一来源；只允许 DSH 原生令牌回退与预览令牌，禁止写模板色板默认十六进制 |
| 系统模板配置、初始色板与重置基准 | `templates/system/*.json` + `src/client/generated/system-templates.json` | 配置是唯一来源；新增系统模板只改配置并运行 `pnpm run generate:system-templates`（`pnpm run build` 会先执行），禁止手改生成目录 |
| 当前配色状态、自定义模板与系统覆盖 | `src/client/state.ts` + `dsh-accent.templates.v5` | 系统模板按模板 ID 存差异覆盖，自定义模板存单主题完整快照；外部存储先按 `unknown` 校验 |
| 旧版存储迁移与 stale 默认 | `src/client/template-storage.ts` 的冻结旧深色常量 | `v4` 与 `v3` 及更早存储只作为迁移输入与只读备份，不得用于当前渲染或重置 |
| 构建产物 | `lib/index.js`、`lib/client.js` | 只能由 `pnpm run build` 生成，**禁止手改** |
| 打包契约 | `package.json` + `cordis.patch.yml` | 见第 7 节 |
| 文案字典 | `src/client/i18n/*.ts` | `zh.ts` 是键集真源 |
| 文档配图 | `preview/*.png` | 由 `pnpm run preview` + 无头 Chrome 生成，入库 |

## 6. 构建与自测

```powershell
pnpm install                  # 安装开发依赖
pnpm run generate:system-templates # 扫描 templates/system 校验并生成客户端模板目录
pnpm run check:system-templates    # 校验生成目录与配置一致
pnpm run build                # 先校验/生成模板目录，再由 tsdown 生成 lib/index.js 与 lib/client.js
pnpm run typecheck            # Client / Node 两份 tsconfig 检查
pnpm run lint                 # oxlint 类型感知检查
pnpm run verify:source        # 手写 JS 与生成物标记门禁
pnpm run test                 # 先构建，再运行全部 Vitest
pnpm run check                # verify:source + 模板生成校验 + typecheck + lint + test
pnpm run preview              # 生成 preview/panel*.html 供截图
pnpm run install:local        # 本地链接安装（需要已有 desktop profile）
pnpm run uninstall:local      # 本地链接卸载
```

- `prepublishOnly` 执行 `pnpm run check`，保证发布前重新构建并跑完所有门禁。
- 测试使用真实 React、jsdom 与 `@testing-library/react`，**不要再为测试手写 React 替身或元素树渲染器**。
- 测试文件分工：

| 测试 | 守住什么 |
| --- | --- |
| `render.spec.tsx` | 主题模板图标工具栏与对话框、无来源/范围标签、无预览底色切换、清空输入设为原色、描述省略与完整提示、真实 React 交互、样式注入与旧默认色清理 |
| `template-state.spec.ts` | 单主题模板按主题位置选择、跨主题选择请求切换与失败回滚、选中即应用与三选一保护、主题变化丢弃草稿、系统模板差异与单色板重置、自定义模板生命周期 |
| `template-storage.spec.ts` | `v5` 单主题信封读写、显式 null 覆盖、名称按主题唯一、部分损坏容错、存储不可用降级 |
| `templates-domain.spec.ts` | 单主题默认模板 ID、色板合并、差异、系统覆盖解析与名称校验纯函数 |
| `system-templates.spec.ts` | 配置扫描、默认浅/深色板与对比度、非法配置拒绝、生成目录一致性 |
| `theme-source.spec.ts` | DSH 最终 `colorScheme` 读取、`setTheme` 写入适配、方案去重通知与订阅释放 |
| `theme-integration.spec.ts` | 真实 `createThemeSource` 与 `applyClientPlugin` 联动：跨主题模板触发 `setTheme`、同主题不改偏好、DSH 外部主题变化丢弃草稿并同步根元素 |
| `colors.spec.ts` | 20 个分类、颜色归一化与未知/非法分类处理 |
| `migration.spec.ts` / `stale-default.spec.ts` | `v4 → v5` 默认/通用模板拆分与选择映射、`v1/v2/v3 → v5` 深色差异进入默认深色模板、旧默认剔除、旧数据只读备份保留、损坏 v5 不回迁 |
| `schedule.spec.ts` | 拖动只写面板作用域（根写入为 0）、应用一次写差异键、关闭丢弃 draft、DSH 主题变化丢弃草稿并批量写根、模板覆盖落盘 |
| `i18n.spec.ts` | 8 套字典键集一致、无空文案与零宽字符 |
| `bundle.spec.ts` | DSH 经典脚本包装、注册 ID、只请求 React 模块、CSS 内联、导出面完整 |
| `package.spec.ts` | 组合包契约（patch / files / exports / locale / icon / prepublishOnly / 无运行时依赖） |
| `source-policy.spec.ts` | 禁止手写 JS、生成物标记与放行规则 |

## 7. 不可破坏的打包契约

1. **名字三处一致**：`package.json#name`、bundle 注册的 `id`、`src/index.ts` 与 `src/client/constants.ts` 的 `PLUGIN_ID`（构建后写入 `lib/`）都必须是 `@feiry-zz/dsh-ui-accent`。
2. **必须声明 `dsh.bundle.patch`**：缺少时 DSH 插件管理会直接拒绝安装（提示「这个包没有声明组合包」）。
3. **`cordis.patch.yml` 里的 `name` 要加引号**：YAML 中 `@` 是保留字符，不加引号解析失败。
4. **`files` 必须覆盖** `lib`、`src`、`templates`、`cordis.patch.yml`、`locale/*.json`、`icon.svg`、两份 README；`exports` 另需 `./client`、`./icon`、`./locale/*.json`、`./cordis.patch.yml`、`./package.json`。
5. **图标上限 256 KiB**，格式限 SVG / PNG / JPEG / WebP。
6. **客户端外部依赖只能是 React**：`lib/client.js` 的 `factory` 只允许请求 `react` 与 `react/jsx-runtime`；React 必须留在 `devDependencies`，不能成为运行时依赖或被打包进 bundle。
7. **客户端包装不能改成 ESM 导出**：必须保持 `window.__ModuleLoader__.load({ id, factory })` 经典脚本格式；Host 才是 ESM `lib/index.js`。
8. 以上由 `test/package.spec.ts` 与 `test/bundle.spec.ts` 校验——改完跑 `pnpm run check`，不要只靠 `pnpm pack --dry-run`。
9. **客户端声明主题服务依赖**：`package.json#dsh.client.inject` 与客户端导出的 `inject` 都必须包含 ui-theme / `theme`，生产适配器只从 `ctx.theme.getTheme().active.colorScheme` 读最终方案；不得在运行期引入 ui-theme 或其他 DSH 包。

## 8. 国际化

- 8 套字典 `zh / en / ja / es / fr / de / ru / pt` 位于 `src/client/i18n/`，**`zh.ts` 是键集真源**，其余 7 套必须逐键对齐。
- 其余语言文件使用 `satisfies Record<MessageKey, string>`；缺键、多键会在 `pnpm run typecheck` 阶段失败，运行时测试还会检查空文案与零宽字符。
- 注册方式：`ctx.locale.register(SETTINGS_NS, DICTS)`，一次传整套；`zh` 与 `en` 必填，其余语言 DSH 侧回落到 `en`。
- 新增文案键时，同一次提交里补齐 8 种语言 + `locale/<lang>.json` 的 `meta`（插件管理的标题与描述）。
- 技术名词保留原文、不翻译：`bash`、`pwsh`、`run_code`、`ask_user_question`、`cordis_*`、`strong` / `b` 等。
- 语言切换靠 slot 的 `t` 随 locale 修订重渲染，不要在组件里缓存翻译结果；组件内的 `t` 类型来自 `MessageKey`。

## 9. 存储与迁移

- 当前存储键 `dsh-accent.templates.v5`，结构为 `TemplateStorageEnvelopeV5`：`selection`（浅/深各选一个主题匹配的模板 ID）、`customTemplates`（名称、唯一主题与单份完整 20 项快照）、`systemOverrides`（按系统模板 ID 保存单份差异覆盖，显式 `null` 是有效覆盖）、`aliases`（非默认系统模板本地改名；默认模板固定显示配置名称「默认」，不可改名，其别名一律忽略）。名称与别名只在同一主题内唯一。
- **颜色草稿不落盘**：取色、十六进制输入、清空输入设为原色与单项还原只改草稿或预览；只有点「应用」才写回当前模板及 `v5`。模板选择（包括按需切换 DSH 主题偏好）、新建、改名（默认模板不可改名）、删除和系统模板重置是显式模板级操作，按各自规则立即保存，不属于颜色草稿。
- 迁移顺序固定：存在 `v5` 就只读 `v5`，损坏或版本不符时回退默认且不再迁移旧数据；没有 `v5` 时，合法的 `v4` 无损迁移为 `v5`（默认双主题模板拆为默认浅色/默认深色，通用自定义模板复制为浅色/深色两个独立模板，并映射位置选择与覆盖；旧默认模板改名丢弃）；没有 `v4` 时，旧 `dsh-accent.colors.v3/v2/v1` 按冻结的深色旧默认解释并剔除 stale 默认，写入默认深色模板覆盖，浅色不继承，不自动新建自定义模板。`v4`、`v3` 等旧键均保留为只读回滚备份，不再更新。
- **改默认/历史规则时**：只能调整 `templates/system/*.json` 配置（单主题 `schemaVersion: 2`，每份一份完整色板），或在 `template-storage.ts` 的冻结迁移常量中新增历史版本；不要把旧默认写回当前渲染路径。存在但损坏的 `v5` 不回退迁移 `v4`/旧颜色，损坏的 `v4` 不回退迁移旧颜色。
- 迁移链与 stale 逻辑由 `test/migration.spec.ts` / `test/stale-default.spec.ts` / `test/template-storage.spec.ts` 守着，改了行为就补用例。

## 10. 历史命名（不要改）

`--dsh-accent-*` 变量前缀、`html[data-dsh-accent-think]` 开关、旧颜色键 `dsh-accent.colors.v3/v2/v1` 都是包名改成 `@feiry-zz/...` 之前的遗留命名，与包名不同属正常。旧颜色键与 `dsh-accent.templates.v4` 只作迁移读取/回滚备份；当前模板与配色用 `dsh-accent.templates.v5`。改动这些命名会同时影响主题变量和用户已存配置，除非有迁移方案，否则保持原样。

## 11. 性能红线

- 取色器的 `input` 事件里**禁止**同步布局查询（`offsetTop`、`getBoundingClientRect`、`scrollTo`）、写 `localStorage` 或写页面根元素。
- 交互（拖动、十六进制输入、清空输入设为原色、单项还原）只改 `draft` 与面板作用域变量（`setPreviewScope` / `applyDraftToScope`）；不得写模板库和根元素。
- 根元素 `--dsh-accent-*` **只能**由以下已应用状态转换写入：启动恢复、点击「应用」、选中模板立即切换、确认系统模板重置/删除模板，以及 DSH 最终 `colorScheme` 变化。所有路径统一经 `writeRootColors` 按差异键在一次任务内批量写入，不能各写一套零散更新。
- DSH 主题变化（包括用户通过 DSH 外观设置切换，或插件选中另一主题模板触发 `setTheme` 后收到 `theme/change`）不得把未应用草稿写入当前模板，必须直接丢弃草稿并改用新主题位置的已选模板；预览统一跟随 `activeScheme`，没有独立预览底色状态。用户主动从下拉框选择另一个模板且存在草稿时，仍先走“应用修改并切换 / 丢弃修改并切换 / 取消”确认。
- 选择模板的写入规则：模板唯一主题与当前 `activeScheme` 相同时只更新该主题位置选择，不调用 `setTheme`；主题不同时先把新选择保存到该模板所属位置，再经注入的窄回调调用 `ThemeSource.setScheme`（内部调用 DSH `ctx.theme.setTheme('light' | 'dark')`），主题变化统一由 `theme/change` 与 `syncResolvedScheme` 应用；调用失败必须恢复切换前的选择与存储。
- 预览自动滚动走 `schedulePreviewReveal`：取色停顿约 160ms 后才查布局并滚动。
- `test/schedule.spec.ts` 断言「拖动零根写入 + 应用一次写差异键 + 关闭丢弃 draft + 主题变化丢弃草稿并批量写根」，`test/template-state.spec.ts` 断言同主题不调 `setTheme`、跨主题选择与失败回滚、弃用草稿确认与主题切换，`test/render.spec.tsx` 断言真实 React 交互；不要绕过它们直接写根样式或 `localStorage.setItem`。

## 12. 文档约定

- `README.md` 默认中文，`README.en.md` 英文；两份**逐节对齐**（标题层级、代码块、表格行数、代码令牌一致）。
- 单语版本里**不写「中文 / English」双语对照**：菜单名、按钮名只写本语言的那一个。
- README 只放用户向内容（功能、配色、使用、安装、卸载、许可）；工程流程一律放本文件。
- 占位符统一用 `<repo>` / `<DSH_HOME>`；安装示例统一用 `@latest`，不写具体版本号，避免每次发版改文档。
- 本地安装/卸载命令统一使用 `pnpm run install:local` / `pnpm run uninstall:local`，文档中的命令必须在 `package.json#scripts` 中存在。

### 重新生成配图

```powershell
pnpm run preview

# 无头截图（把 <repo> 换成本仓库绝对路径）
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=790,2220  --screenshot=preview\panel.png    "file:///<repo>/preview/panel.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=790,2220  --screenshot=preview\panel-en.png "file:///<repo>/preview/panel-en.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,840  --screenshot=preview\preview.png    "file:///<repo>/preview/preview.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,840  --screenshot=preview\preview-en.png "file:///<repo>/preview/preview.html?lang=en"
```

`preview/panel.html`、`panel-en.html` 是生成物，已在 `.gitignore` 里，不入库。

## 13. 提交与发布

- 提交信息用 `<类型>: <说明>`，类型取 `feat` / `fix` / `docs` / `chore`；本仓库为个人项目，不加 Jira 前缀。
- 提交前必须 `pnpm run check` 全绿；`lib/` 产物与 `src/` 的改动要在同一次提交里，且 `lib/` 必须由构建生成。
- 发版步骤：

```powershell
npm pkg get name version      # 确认包名与版本
pnpm pack --dry-run           # 看打包内容
pnpm publish                  # prepublishOnly 会自动执行 pnpm run check
```

- 发布后到 GitHub 建与版本同名的 tag 的 Release（`v<version>`），Release notes 用中文。
- npm 规则：发布后 **72 小时**内可 `npm unpublish`，之后只能 `npm deprecate`；**被删掉的版本号永久作废**，修正只能发新版本。
- 大陆镜像 `registry.npmmirror.com` 通常几分钟内同步；`@latest` 暂时装不到时稍后再试，或在插件管理里临时指定具体版本。

## 14. 本机环境（Windows）

- 本机开发基线：Node `24.20.0`、pnpm `12.18.0`；不安装额外的 Node/pnpm 运行时。
- PowerShell 控制台把 UTF-8 中文显示成乱码不影响文件内容；需要校验时用 `[System.IO.File]::ReadAllText($path, [System.Text.Encoding]::UTF8)`。
- **不要用 PowerShell 字符串替换改源码**，会改坏标识符；要么整文件重写，要么用 `edit` 工具精确替换。
- `.ps1` 脚本一律存为 UTF-8 with BOM。
