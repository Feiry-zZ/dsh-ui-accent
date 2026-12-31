# Design

## Context

当前实现的关键状态与约束：

- `src/client/types.ts` 的模板模型包含 `TemplateTheme = 'follow' | 'light' | 'dark' | 'any'`、双色板 `PairedPalettes` 与单色板 `SingleTemplateBody`；系统覆盖按 `templateId -> paletteKey -> PartialColorMap` 存放；`DraftOrigin` 带 `paletteKey` 与 `scheme`，以便 DSH 主题变化时保留跨主题草稿。
- `state.ts` 保存一个全局草稿，DSH 主题变化且草稿有修改时不切换草稿来源；预览底色是独立的 `previewScheme`；`ThemeSource` 只提供 `getView()` 与订阅。系统模板 `default.json` 是 `theme: 'follow'`，同时包含浅色、深色两套原始色板。
- `ThemeSource` 的生产适配器读取 DSH `active.colorScheme` 并订阅 `theme/change`。本机运行 DSH 0.4.0-rc.2 的客户端主题服务提供 `ctx.theme.setTheme(id)`：对内置 `light`/`dark` 会写入 DSH 的 `ui-theme.preference` 设置并触发 `theme/change`；未知 ID 抛错，偏好未变化时不写入也不发事件。现有 `ThemeHost` 尚未声明写入能力，`engines.dsh` 仍声明 `^0.4.0-rc.1`，实现前需核对最低版本是否提供 `setTheme`，否则提高兼容基线。
- 插件仍是零运行时依赖、仅从模块表加载 React 的经典脚本 bundle；客户端已声明 `theme` 注入。所有样式来自 `src/theme.css`，`lib/` 由 `pnpm run build` 生成。

## Goals / Non-Goals

**Goals:**

- 以单一、可校验的“模板 = 主题 + 一份色板”模型替换现有范围/双色板模型，并让模板选择与 DSH 主题切换形成一条清晰、可测试的状态转换。
- 用 `v5` 迁移已有 `v4` 数据（含默认模板拆分、通用自定义模板拆分、选择/覆盖映射；默认模板不可改名，旧默认改名不迁移），同时保留旧数据为只读备份。
- 按规格完成界面精简与英文排版修复，保持键盘可访问、拖取色零根写入、应用一次写入等既有红线。

**Non-Goals:**

- 不改变 DSH 自身的主题定义、CSS 令牌或字体设置；插件只调用主题服务切换内置 `light`/`dark` 偏好，不注册、定制或管理 DSH 主题。
- 不提供模板导入导出、云同步、拖拽排序、运行时模板加载或自定义 DSH 主题选择器。
- 不把 `v5` 反向同步回 `v4`；损坏 `v5` 不回退迁移旧数据。

## Decisions

### 1. 单主题领域模型

```ts
type TemplateScheme = 'light' | 'dark' // 复用 ResolvedScheme
interface SystemTemplate { id: string; names: Readonly<Record<string, string>>; theme: TemplateScheme; colors: ColorMap }
interface CustomTemplateRecord { id: string; name: string; theme: TemplateScheme; colors: ColorMap }
interface DraftOrigin { templateId: string }
type SystemOverrides = Readonly<Record<string, PartialColorMap>>
interface TemplateStorageEnvelopeV5 {
  version: 5
  selection: Readonly<Record<TemplateScheme, string>>
  customTemplates: readonly CustomTemplateRecord[]
  systemOverrides: SystemOverrides
  aliases: Readonly<Record<string, string>>
}
```

- 删除 `TemplateTheme`、`CustomTemplateTheme`、`TemplateBody`、`SingleTemplateBody`、`PairedPalettes`、`PaletteKey` 与 `TemplateStorageEnvelopeV4` 的现行用途；`TemplateSource` 仅作为内部只读属性，决定删除/重置入口。统一解析一份色板只需 `template.colors`，系统模板再合并该模板 ID 的覆盖，不再有 `resolvePaletteKey` / `templateSupportsScheme` 等分支。
- 系统模板与自定义模板各只保存一个 `theme` 与一份完整 20 项 `ColorMap`。名称在同一主题内唯一，不同主题允许同名；重名校验使用“主题 + 名称”，系统别名也遵循该规则。原生选择器以名称后的主题标签消歧，因此默认浅色与默认深色都可以叫“默认模板”。
- 默认 ID 固定为 `system.default.light` 与 `system.default.dark`；`selection.light` 必须引用浅色模板，`selection.dark` 必须引用深色模板，失效时分别回退到对应默认 ID。模板主题与 ID 创建后不可修改。

### 2. 系统模板配置改为每文件一个单主题模板

- 配置格式升级为 `schemaVersion: 2`：`{ schemaVersion: 2, id, source: 'system', names, theme: 'light' | 'dark', colors }`，拒绝 `follow`、`any`、`palettes`、未知字段和 `theme` 缺失。
- `templates/system/default.json` 拆为 `default-light.json` 与 `default-dark.json`，沿用现有两套色板与 20 项默认值；目录校验必须同时包含两个默认 ID 且主题分别匹配。
- `build/system-templates.ts` 与 `build/generate-system-templates.ts` 的加载/校验同步升级，`src/client/generated/system-templates.json` 只由生成脚本产出。`src/client/template-config.ts` 输出单主题 `SystemTemplate`，加载函数不再构造双色板主体。

### 3. 主题服务：读写分离的最窄端口

把 `ThemeSource` 扩展为只围绕“最终方案”的端口，不再携带 `followsSystem`；该字段原本只用于已删除的界面提示，保留只会留下无消费者状态。

```ts
interface ThemeSource {
  getScheme(): ResolvedScheme
  setScheme(scheme: ResolvedScheme): void
  subscribe(listener: (scheme: ResolvedScheme) => void): () => void
}
```

- 生产适配器仍以 `host.theme.getTheme().active.colorScheme` 为唯一读取来源，`theme/change` 只按最终方案去重通知；`setScheme` 调用 `host.theme.setTheme(scheme)`。`ThemeHost` 增加 `theme.setTheme(id: string): void`，不引入 DSH 运行时依赖，只依赖现有类型声明与窄接口。
- 静态测试源 `setScheme` 为空操作（或由测试可注入回调的测试源实现），生产环境注入真实适配器。`createThemeSource` 的生产测试断言 `setTheme('light' | 'dark')` 被调用、最终方案变化才通知、取消订阅有效。
- 偏好语义由调用规则保证：目标模板主题与当前最终主题不同时才调用 `setScheme`，因此不会因为选择同主题模板而把“跟随系统”固定成显式值，也不会覆盖同方案的自定义 DSH 主题；需要真正换方案时，DSH 偏好被切换为对应内置 `light`/`dark` 并持久化到 DSH 用户设置。

### 4. 选择、草稿与根写入的状态转换

- `state.ts` 通过一个窄回调（初始化时由客户端入口注入主题切换函数）调用 `ThemeSource.setScheme`，不直接接触 DOM 或 DSH 上下文。流程：
  1. 校验目标模板存在且其 `theme` 与目标位置匹配；当前模板就是目标且无切换需求时直接返回。
  2. 有未应用草稿时，`selectTemplate` 返回 `confirm-required`；对话框沿用“应用修改并切换 / 丢弃修改并切换 / 取消”。应用分支先写回旧模板，丢弃分支先清草稿，取消不改任何状态（包括 DSH 主题）。
  3. 目标主题等于当前 `activeScheme`：只更新该主题位置选择、持久化并立即应用；不调用 `setScheme`。
  4. 目标主题不同：先更新并持久化 `selection[target.theme]`，再调用 `setScheme(target.theme)`。DSH 发出 `theme/change` 后，`syncResolvedScheme` 将 `activeScheme` 切到新主题，读取新位置已选模板并应用。若 `setScheme` 抛错，恢复切换前的存储与内存状态（不留下半切换）；不直接改 `activeScheme` 来伪造切换成功。
- `syncResolvedScheme` 在最终方案变化时无条件丢弃草稿：清除视觉计时器与待刷新键集合，重设 `activeScheme`，`rebaseDraftToCurrent()`，批量写根元素并刷新预览作用域。删除 `wasDirty` 保留分支、`editingOtherTarget`、草稿来源中的 `scheme`/`paletteKey` 和所有跨主题提示。`setInitialScheme` 只接收最终方案，不再维护 `followsSystem`。
- 移除 `previewScheme` 与 `setPreviewScheme`；预览组件、根写入与 `AccentStateSnapshot` 统一用 `activeScheme`。删除 `useNativeColor` 独立动作，清空十六进制输入通过 `setColor(id, null)` 进入同一草稿写入路径（仍只更新预览，不写根）。
- 系统模板应用：用草稿相对该模板配置原始色板求 `paletteDiff`，空差异删除该模板覆盖，否则保存单一 `PartialColorMap`；自定义模板应用：完整替换其 `colors`。系统重置：删除该模板 ID 的覆盖。删除自定义模板：对应主题选择回退到该主题默认 ID，当前生效或草稿来源为该模板时重置草稿；另一主题位置不受影响。所有根写入仍只在启动恢复、应用、立即切换模板、确认重置/删除及 DSH 最终主题变化时发生，一次任务内批量完成。

### 5. 存储 `v5` 与迁移

- `constants.ts`：`STORAGE_KEY = 'dsh-accent.templates.v5'`、`STORAGE_VERSION = 5`；新增 `LEGACY_V4_STORAGE_KEY = 'dsh-accent.templates.v4'`，保留 `LEGACY_STORAGE_KEYS`（`v3/v2/v1`）与 `v4` 的只读备份语义。
- `template-storage.ts` 新增 `TemplateStorageOrigin`：`v5`、`migrated-v4`、`migrated-legacy`、`invalid-v5`、`invalid-v4`、`default` 等，并实现：
  1. 存在 `v5`：只解析 `v5`；损坏或版本不符直接使用默认状态，绝不回退读 `v4`/旧颜色。
  2. 不存在 `v5`、存在合法 `v4`：迁移为 `v5` 后保存；`v4` 保留不动。`v4` 损坏时按既有原则使用默认状态，不回退迁移旧颜色。
  3. 不存在 `v5`/`v4`：沿用旧颜色读取与旧默认剔除规则，直接写入 `v5`（旧差异进入 `system.default.dark` 覆盖，浅色位置选 `system.default.light`）。
- `v4` 迁移映射：
  - `system.default` 旧覆盖的 `light`/`dark` 分别迁到 `system.default.light` / `system.default.dark`；旧默认模板别名丢弃（默认模板固定显示「默认」，不可改名）。旧位置选择 `system.default` 按位置映射到对应新默认 ID。
  - 自定义 `theme: 'any'` 复制为 `theme: 'light'` 与 `theme: 'dark'` 两条记录，保留名称与完整色板。使用稳定、合法且经冲突检测的派生 ID（如 `<oldId>-light` / `<oldId>-dark`，若占用则追加序号），并记录映射，把浅色、深色位置对旧 ID 的选择分别改为对应副本。两个副本以后完全独立。
  - `light`/`dark` 自定义模板 ID、名称、颜色与主题保持不变；其他系统模板按当前目录能识别的单主题配置保留，无法识别或主题不匹配的条目丢弃，对应位置回退默认。
  - `v5` 校验逐项丢弃默认模板别名、损坏自定义模板、非法覆盖与无效别名，并回退失效选择；非默认系统模板的别名按主题校验唯一性。未知 `v5` 版本同样视为损坏。
- 更新既有解析/容错函数签名与测试：`parseTemplateStorage` 输出 `v5`，`saveTemplateStorage` 只写 `v5`；旧的 `v4` 类型仅作为迁移输入存在，不进入渲染路径。`v3` 与 `v4` 均保留为回滚备份。

### 6. 界面结构与交互

- `TemplateSection` 改为精简的“主题模板”区域：只有一个工具行（原生 `<select>` + 图标按钮组），无标题说明段落、无元信息、无徽标。`<option>` 文本为“模板名 · 浅色/深色标签”（标签继续走 8 语言文案），不附加来源、范围或“不可用”文字，也不禁用任何模板。`<select>` 的可见 label 不渲染，使用本地化 `aria-label`。
- 图标按钮使用内联 SVG（不引入图标库）：非默认模板显示改名（编辑），新建（加号）紧随选择器；默认模板固定显示名称「默认」且不显示改名按钮；删除/重置按当前模板来源条件显示。全部按钮为 `type="button"`、固定方形点击区，并带本地化 `title` 与 `aria-label`；删除、重置确认对话框继续复用现有焦点管理与 Esc 处理。`TemplateSection` 不再依赖 `sourceLabelKey`/`themeLabelKey`/双主题摘要/保存目标拼装。
- 删除 `AccentPreview` 的底色切换组与 `onPreviewScheme` 属性，`ColorPreview` 使用 `snapshot.activeScheme`；主预览无切换控件。`TemplateDialogs` 的创建表单保留名称输入与归属主题单选（浅色/深色），预览组件以所选归属主题渲染（复用 `ColorPreview` 的 `scheme` 参数），不提供自由切换预览底色，也不触发 DSH 主题切换；创建其他主题模板只保存。删除 `switch` 对话框逻辑不变，只更新文案。
- `ColorRow` 移除“使用原色”按钮。`HexField` 的 `onCommit` 接受 `string | null`：提交 `trim()` 后为空时回调 `null`，合法三位/六位色归一化后回调字符串，其他非法非空输入回滚；`placeholder` 仍显示“原色”。保留取色器、十六进制框与“还原”按钮，控件区 `flex-wrap: nowrap`。
- 排版：`.dsh-accent-row-text` 占满剩余宽度并设 `min-width: 0`，`.dsh-accent-row-controls` 不收缩、不换行；`.dsh-accent-row-hint` 与 `.dsh-accent-group-desc` 单行 `white-space: nowrap; overflow: hidden; text-overflow: ellipsis`，对应元素带 `title` 完整文案。分类标题同样保持单行。`<select>` 在工具行 `flex: 1 1 auto; min-width: 0`，避免英文长名称撑破布局。
- 文案清理：8 套字典删除 `button.useOriginal`、`preview.scheme.*`、`preview.dual.*`、`template.source.*`、`template.theme.*`（含说明）、`template.optionUnavailable`、`template.current*`、`template.summary.*`、`template.applyTarget.*`、`template.editingOtherTarget`、`template.desc`、`footer.templates` 与底部不再显示的持久化说明；顶部 `desc` 只保留取色功能描述并去掉“点应用后写入/保存”句尾。`template.title` 改为“主题模板”/“Theme templates”，`template.option` 改为 `{name} · {scheme}`，保留/更新 `template.selector.label` 作为选择器可访问名称。每个新增或修改文案键同步 8 语言与 `locale/*.json`（如插件 meta 需变化）。

### 7. 文档、测试与生成物

- 同步更新 `README.md`/`README.en.md`：删除“跟随主题/通用/范围”、双主题预览、使用原色按钮等描述；说明选择另一主题模板会切换 DSH 主题偏好、同主题模板不改写偏好、未应用草稿在 DSH 主题变化时丢弃、数据迁移到 `v5`、回滚限制。
- 更新 `AGENTS.md` 中的领域类型、唯一真源、迁移链、性能红线与测试说明，避免继续指导旧模型；`preview/build-panel.ts` 适配新 API 后重新生成 `preview/*.png`。
- 测试按能力重写/扩展：领域配置与系统模板两个默认；`theme-source` 的 `setScheme`/`getScheme`/订阅；状态层的同主题不调 `setScheme`、跨主题调用、确认分支、主题变化丢弃草稿、应用/重置/删除写入；存储的 `v5` 读写、`v4` 默认与通用模板迁移、别名按主题校验、损坏 `v5` 不回退、旧颜色直达 `v5`；渲染的真实 React 交互（图标按钮可访问名称、无预览切换、清空输入设为原色、描述 `title`、选项名称+标签、新建目标主题预览）；调度守卫（拖动零根写入、应用一次写入、主题变化丢弃草稿并批量写根）；i18n 键集；bundle 导出移除 `useNativeColor`/`setPreviewScheme`；package 契约不变；`source-policy` 仍要求门禁通过。
- 实现完成后运行 `pnpm run generate:system-templates`、`pnpm run build`、`pnpm run check`，确认 `lib/` 重新生成并与源码一致；旧 `v4` 备份不被更新。

## Risks / Trade-offs

- **选择模板改变全局 DSH 主题偏好** → 这是需求的主动行为；用“仅方案不同才调用 `setTheme`”避免选择同主题模板时悄悄退出跟随系统或覆盖自定义 DSH 主题；文案用“主题模板”表达。选中后 DSH 偏好持久化到 DSH 用户设置，不是插件本地存储，文档需明确。
- **DSH 最低版本兼容性** → `setTheme` 已在运行中的 0.4.0-rc.2 类型与服务中确认；实现前核对 `engines.dsh ^0.4.0-rc.1` 对应的 rc.1 是否暴露该能力，缺失则提高基线，禁止以 DOM 或私有字段绕过。
- **主题事件时序与重复写入** → 先保存选择再调用 `setScheme`，让 `theme/change` 的 `syncResolvedScheme` 成为唯一应用切换点；若调用失败恢复原状态；测试同时覆盖同步事件与无变化通知，保证每次转换只批量写根一次。
- **迁移丢失既有自定义数据** → 通用模板复制两份、默认双色板拆分、别名与覆盖映射均写入迁移测试；`v4` 保留只读备份，目标为空或损坏时不回迁。派生 ID 做确定性冲突检测。
- **原生下拉框不能渲染彩色徽标** → 用“名称 · Light/Dark”文本标签，保留原生 `<select>` 的键盘与无障碍行为，接受视觉上的纯文本限制。
- **删除保存目标与主题摘要降低可发现性** → 用户已明确要求精简；保留“应用”按钮、危险操作确认及可访问名称，当前模板即应用目标由选择器直接表达。
- **`title` 悬停提示在触屏上不可用** → 完整说明仍在 DOM 文本中，辅助技术可读；鼠标用户悬停可见，符合本次需求。
- **`v5` 与旧版本不能共存回滚** → 旧版本只会看到迁移前的 `v4`，迁移后的新改动不可见；通过 README 与发布说明提示，需要导出/保留配置时在升级前记录。

## Migration Plan

1. 先落地单主题类型、系统配置 `schemaVersion: 2` 与生成目录校验，拆出默认浅色/默认深色配置；此阶段旧状态层尚不同时切换，测试以领域/配置契约先行。
2. 实现 `v5` 存储读写与 `v4`/旧颜色迁移，保留 `v4` 只读备份；更新存储与迁移测试，确认所有旧场景映射。
3. 扩展 `ThemeSource`/`ThemeHost` 写入能力与状态层选择、主题变化丢弃草稿、单一草稿来源、覆盖/重置/删除规则；更新状态、主题来源、调度与 bundle 测试。
4. 重做模板工具栏、预览、颜色行与对话框，清理 8 套文案和样式；更新渲染测试与英文预览图。
5. 更新 README、AGENTS、预览工具与打包/源策略测试；执行完整门禁并构建 `lib/`，在本机 DSH 中手工验证“选择深色模板切换整个 DSH 主题”、同主题模板不改偏好、系统主题切换丢弃草稿、清空输入回到原色和 `v4` 数据迁移。回滚策略是恢复迁移前版本并依赖保留的 `v4` 只读备份，不执行反向迁移。
