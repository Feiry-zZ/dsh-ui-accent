# Design

## Context

- 运行基线 DSH `0.4.0-rc.2`（本机 `app.asar` 中 `dsh/package.json`）。动机与范围见 proposal.md。
- `dsh-cua/src/client/actions/ActionRow.tsx` 的 `CuaActionRow` 根节点输出 `<div data-tool={toolName} data-state=…>`（`toolName` 为 `cua`），内部使用共享 `DisclosureRow`；标题与前置图标落在 CSS Modules 类名（实际如 `WnIAvG_title`、`WnIAvG_leading`，均含 `_title` / `_leading`）上。
- 图标来自 `dsh-client-ui-primitives`：`productIcon(glyph, weight)` 渲染 `<svg data-icon={iconSymbolId(glyph, weight)}>`，而 `iconSymbolId()` 返回 `dsw-icon-${glyph}-${weight}`（`dsh-client-ui-primitives/src/client/icons/artwork.ts`）。CUA 使用 `IconCursorOutlineRegular` / `IconKeyboardOutlineRegular` / `IconScreenshotOutlineRegular` / `IconWindowOutlineRegular` / `IconSparkleRegular`，weight 均为 `regular`，真实属性值是 `dsw-icon-cursor-outline-regular` 等。
- 据此，0.5.0 中调用头规则（`[data-program-call='cua_run_code'] > div > [data-disclosure-header]`）与源代码行规则（`[data-tool='cua_run_code']`）能命中：对用户截图做像素采样，调用头 `#ceb5ee`（≈`#d6b3f2`）、源代码 `#b3c6f6`（≈`#a8c7fa`），均生效；而指针/键盘/截图三条 `:has([data-icon='cursor-outline'])` 等规则因精确值缺少 `dsw-icon-` 前缀与 `-regular` 后缀而永不命中，对应行保持 DSH 原色灰 `#afb2b7`。
- 为何未在 0.5.0 被发现：预览面板在 `AccentPreview.tsx` 用内联 `style={{ color: previewColor(id) }}` 直接渲染样例行，不经过会话选择器；`test/render.spec.tsx` 只断言 `theme.css` 源码“包含”选择器字符串；`preview/cua-theme-demo.html` 是手写静态模拟，使用 `.pointer/.keyboard/.shot` 等类名，同样不经过真实选择器。
- `SourceCodeRow`（`dsh-client-ui-tool/src/client/tool/toolviews/source-code-row.tsx`）对 `run_code` 与 `cua_run_code` 注册同一个 `ToolRow`，`tool-call-model.ts` 把 `cua_run_code` 的 variant 映射为 `code`，因此根节点是 `data-tool="cua_run_code" data-variant="code"`。现有 `[data-variant='code']` 规则（`--dsh-accent-code`，默认 `#a3e635`）本来就能命中 CUA 源代码行，只是被后写的 `cuaSource` 专属规则覆盖。
- 存储为 delta-only 的 `v3` 信封；`loadColors()` 从 `DEFAULTS` 打底再叠加存储，`pickColorMap` 只遍历 `ACCENT_KEYS`。移除键后旧 `cuaSource` 自动被忽略，无需改存储版本或迁移链。
- 不可破坏约束：性能红线（交互期只写面板作用域，根变量只在启动恢复与点击「应用」时一次写差异键）；8 套语言键集一致；`lib/` 只能由 `pnpm run build` 生成；运行时依赖仍为空。

## Goals / Non-Goals

**Goals:**

- 让三条 CUA 动作选择器命中 DSH 真实 DOM（当前 `dsw-icon-*-outline-regular`），使指针动作、键盘输入、截图恢复按分类着色，并让回归测试能捕获此类属性值失配。
- 按用户确认的语义移除独立「源代码」分类，`cua_run_code` 源代码行复用「代码」颜色并在用户修改「代码」时同步变化；面板与预览项数稳定为 20 项 / 17 行。
- 保持调用头、观察/诊断行原色、其他工具兜底、暂存应用、持久化与性能行为不变。

**Non-Goals:**

- 不改动 DSH 上游源码或图标命名；不为任意未来 DSH 图标重命名提供兼容层。
- 不保留「源代码」取色项，也不做「源代码」与「代码」联动配置；直接移除。
- 不为「窗口/应用观察与诊断行」「准备中兜底行」新增取色项。
- 不升级存储版本，不迁移或补偿旧 `cuaSource` 自定义色。
- 不调整面板其它分类、默认色、布局或交互逻辑；不修改打包契约与 Host 入口。

## Decisions

### 1. 图标选择器匹配真实的 `data-icon` 前缀

- 将三条规则改为前缀匹配 DSH sprite id 的载体部分：

  - `[data-tool='cua']:has([data-icon^='dsw-icon-cursor-outline-']) :is([class*='_title'], [class*='_leading'])`
  - `[data-tool='cua']:has([data-icon^='dsw-icon-keyboard-outline-']) :is([class*='_title'], [class*='_leading'])`
  - `[data-tool='cua']:has([data-icon^='dsw-icon-screenshot-outline-']) :is([class*='_title'], [class*='_leading'])`

- 理由：真实值为 `dsw-icon-<glyph>-<weight>`；用 `^=` 匹配 `dsw-icon-<glyph>-` 既能命中当前 `-regular`，也能在 DSH 改用 `-medium` 时继续工作，同时不会误命中 `window-outline` / `sparkle`（它们没有对应规则，仍回落 DSH 原色）。`[data-tool='cua']` 限定只作用于 CUA 动作行，`:has()` 相对根节点匹配后代图标；`window-outline` 与 `sparkle` 不写规则。
- 备选方案：
  - 精确匹配 `[data-icon='dsw-icon-cursor-outline-regular']`：与当前版本一一对应，但 DSH 一改字重或后缀就再次静默失效；不选。
  - 按动作标题文本（如“点击”“截图”）匹配：受 8 种语言与措辞变化影响，且标题与图标可能同时出现在嵌套行中；不选。
  - 在插件中用 MutationObserver 读 DOM 并打标记：引入运行时观察与性能成本，违背性能红线；不选。
- 保留 `[data-tool]:where(:not([data-tool='cua']))` 兜底与 `:where()` 零特异性约定；调用头规则与顺序不变。

### 2. 移除 `cuaSource`，复用现有「代码」规则

- 删除 `AccentKey` / `ACCENT_KEYS` / `DEFAULTS` 中的 `cuaSource`，删除 `catalog.ts` 中 CUA 分组的 `cuaSource` 项与 `PREVIEW_ROWS` 的对应行；8 套字典删除 `item.cuaSource.label`、`item.cuaSource.hint`、`preview.cuaSource.summary`，并更新 `group.cua.desc` 中“源代码”相关描述为「源代码行跟随『代码』颜色」。
- 删除 `src/theme.css` 中 `[data-tool='cua_run_code']` 的 `--dsh-accent-cua-source` 专属规则（当前位于普通「代码」规则之后、用于覆盖 `[data-variant='code']`）。删除后 `cua_run_code` 源代码行由现有 `[data-variant='code']` 规则命中并取 `--dsh-accent-code`（默认 `#a3e635`），普通 `run_code` 行仍由 `[data-tool='run_code']` / `[data-variant='code']` 命中，二者天然同色同步。
- 面板计数：`ACCENT_KEYS` 21 → 20；`GROUPS` 中 `cua` 组 5 → 4 项（`cuaHeader`、`cuaPointer`、`cuaKeyboard`、`cuaCapture`）；`PREVIEW_ROWS` 18 → 17。
- 备选方案：
  - 保留独立「源代码」项但把默认色改为 `#a3e635`：两者之后可分别调色而不再一致，不满足用户确认的「跟随代码」；不选。
  - 保留 `cuaSource` 键，通过 `--dsh-accent-cua-source: var(--dsh-accent-code)` 联动：残留无用面板项、存储差异键与已失效文案，增加理解成本；不选。

### 3. 存储兼容：旧 `cuaSource` 静默忽略，`code` 继续生效

- 不改 `STORAGE_KEY`、`STORAGE_VERSION`、迁移链与 `STALE_DEFAULTS`。`pickColorMap` 只遍历新的 `ACCENT_KEYS`，旧存储里的 `cuaSource` 键在加载时被丢弃，下次保存按新键集合重写 delta。
- 0.5.0 是 delta-only 存储，未改过的 `cuaSource` 默认值本就不落盘；用户自定义过的 `cuaSource` 将不再生效，这是移除该项的必然结果，不需要也不应该补偿。已有 `code` 自定义值继续生效，并自动作用于 CUA 源代码行。
- 无需迁移版本；不登记 `STALE_DEFAULTS`（被移除的键已不参与默认值计算）。

### 4. 回归测试与验证策略

- 单元测试更新：
  - `test/colors.spec.ts`：断言 CUA 四个默认值与变量名、`cuaSource` 不再是 `ACCENT_KEYS` / `DEFAULTS` 成员（或等价断言）、`code` 默认 `#a3e635`；旧 `v3` 存储出现 `cuaSource` 时加载结果不含该键且不影响 `code`。
  - `test/render.spec.tsx`：`.dsh-accent-row` 20、`.dsh-accent-pv-row` 17；CUA 分组顺序为调用头、指针动作、键盘输入、截图，且不存在「源代码 颜色」控件与 `cuaSource` 预览行；`preview.cuaSource` 相关断言删除；CSS 断言从旧 `:has([data-icon='cursor-outline'])` 字符串改为真实前缀选择器，并断言不再包含 `--dsh-accent-cua-source` / 旧的 `[data-tool='cua_run_code']` 专属覆盖规则。
- 真实 DOM 匹配回归：在测试中用与 DSH 0.4.0-rc.2 输出同形的 DOM 夹具（`div[data-tool='cua']` → `div[class*='_root']` → `div[data-disclosure-header]` → `div[data-disclosure-row]` → `span[class*='_leading'] > svg[data-icon='dsw-icon-cursor-outline-regular']` + `span[class*='_title']`）配合真实 `theme.css`，断言选择器对 `cursor-outline` / `keyboard-outline` / `screenshot-outline` 三类真实图标值命中、对 `window-outline` / `sparkle` 不命中，从而覆盖“CSS 文本存在但选择器不匹配”的缺口。jsdom 对 `:has()` 样式级联支持有限，测试以 `element.matches(selector)` 或真实浏览器验证为准。
- 真实浏览器色彩核对：在可用环境用无头 Chrome 加载真实 `src/theme.css` 与上述夹具，核对计算颜色：指针 `#ff9e80`、键盘 `#ffd479`、截图 `#f59ad2`、调用头 `#d6b3f2`、CUA 源代码与普通 `run_code` 同为 `#a3e635`、`window-outline`/`sparkle` 保持默认原色、普通兜底工具仍为 `#ded7e5`。若本机无 Chrome，则以 DSH 运行态验证替代并在任务中记录。
- 运行态验证：在本机 DSH 打开含 `cua` 动作行的会话，确认点击/滚动/截图行使用对应主题色，源代码与普通代码同色 `#a3e635`；设置面板显示 20 项、`cua` 组 4 项；做一次可恢复的「代码」取色/应用/恢复默认验证（结束后回到默认）。
- 文档与配图：`README.md` / `README.en.md` 分类数 21→20、预览行 18→17、配色表删除源代码行并注明 CUA 源代码跟随代码色 `#a3e635`；`preview/preview.html`（演示页）与 `preview/cua-theme-demo.html` 更新静态样例；`pnpm run preview` 后重拍 `preview/*.png`；`AGENTS.md` 若有旧计数同步修正。两份 README 保持逐节对齐。

## Risks / Trade-offs

- **[依赖 DSH 图标 id 命名] DSH 未来重命名 glyph 时前缀仍会失配** → 选择器与回归测试明确绑定 `dsw-icon-<glyph>-`；测试夹具使用真实值，升级 DSH 时变更会暴露在匹配断言与浏览器验证中，而不是静默失效。
- **[移除「源代码」项丢失用户旧自定义色] 已设置 `cuaSource` 的用户不再看到该颜色** → 这是用户确认的语义（与代码一致）；旧值静默忽略，存储不损坏；README 发布说明中说明。
- **[`:has()` 依赖] 需要现代 Chromium** → DSH 桌面端为现代 Chromium，现有实现已使用 `:has()`；若未来 WebView 不支持，应由 DSH 提供动作类型属性而非插件引入 DOM 观察。
- **[默认色 `#a3e635` 在浅色主题对比度]** → 与现有「代码」分类同一取舍；用户可统一通过「代码」取色。
- **[测试环境限制] jsdom 对 CSS `:has()` 级联支持不足** → 以 `matches()` 选择器匹配断言 + 可用时的无头 Chrome 计算色验证 + 真机 DSH 运行态核对三层保障，不依赖单一 jsdom 层。

## Migration Plan

- 代码合并前：`pnpm run check` 全绿；`lib/` 产物由 `pnpm run build` 重新生成并与 `src/` 同次提交。
- 发布：修复版本升至 `0.5.1`（已发布的 0.5.0 不可复用），`pnpm publish` 触发 `prepublishOnly` 全量检查；GitHub 创建 `v0.5.1` Release（中文说明修复内容与「源代码」项移除）。
- 用户侧：升级后在插件管理更新即可；无需清缓存或改配置。旧 `cuaSource` 存储键被忽略；如需统一改代码颜色，在「工具行 → 代码」取色并应用。
- 回滚：回退到 0.5.0 会恢复旧缺陷（指针/键盘/截图不生效且「源代码」项回归），存储结构未变、无数据损坏风险；可重新发布修复版本。
