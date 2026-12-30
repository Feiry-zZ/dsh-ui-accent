# Design

## Context

- 运行基线为 DSH `0.4.0-rc.2`。核对源码后确认：
  - **上下文消息行**：`ContextMessageNodeView` 渲染 `ContextInjectionRow`（基于共享 `DisclosureRow`），外层会话座位带 `data-chat-flow-kind="context"`；标题用 `_title`、图标用 `_leading`。同一组件承载「上下文注入」「上下文回忆」以及工具清单新增/移除通知。
  - **`cua` 动作行**：`dsh-cua` 注册的 `CuaActionRow` 根节点带 `data-tool="cua"`。DSH 为 49 种动作标题只使用五种前置图标，图标 SVG 带 `data-icon`：`cursor-outline`（27 种：点击/双击/右键/按住、鼠标按下松开、移动/拖动/滚动、执行操作、选中文本、光标定位）、`keyboard-outline`（6 种：输入文本、粘贴文本、按键、按住按键、松开按键、设置值）、`screenshot-outline`（1 种：截图）、`window-outline`（15 种：检查访问状态、列出/搜索/选择/启动/激活应用、显示/列出窗口、读取窗口或应用内容与变化、列出元素操作、查看操作参数）、`sparkle`（准备中或未知动作的兜底）。
  - **程序调用头**：`ProgramCallRow` 根节点带 `data-program-call="<程序工具名>"`，其自身 header 是根节点内 `div` 子节点下的 `[data-disclosure-header]`；展开后的源代码行与动作行都在同一 `DisclosureRow` 根节点下面。
  - **源代码行**：`cua_run_code` 的 `SourceCodeRow` 根节点带 `data-tool="cua_run_code"`、`data-variant="code"`；普通 `run_code` 仍由现有「代码」规则着色。
- 上一版实现曾把「操作电脑」做成单一青绿色 `computer` 分类；该分类是本次开发中的临时设计，未发布。现在按方案 A 改为「独立 CUA 主题分组」。
- 存储为 delta-only 的 `v3` 信封；`loadColors()` 从 `DEFAULTS` 打底再叠加存储。新增分类不需要迁移。
- 性能红线不变：交互期只写面板作用域，根变量只在启动恢复或点击「应用」时一次写差异键。

## Goals / Non-Goals

**Goals:**

- 用 5 个分类覆盖 CUA 的调用头、源代码与三类高频动作，默认色为方案 A：`#d6b3f2` / `#a8c7fa` / `#ff9e80` / `#ffd479` / `#f59ad2`。
- 窗口/应用观察与诊断动作（15 种）和兜底行动画/准备行回落到 DSH 主题原色，不参与取色。
- 与现有分类、分组、预览、暂存应用、持久化、8 语言和测试体系保持一致。
- 选择器都限定到目标行自身，不误伤展开后的子行、普通代码行或其它工具兜底。

**Non-Goals:**

- 不为「系统提示」行或其它 `ProgramCallRow` 分组头新增规则。
- 不逐项为 49 种动作分别配色。
- 不改变已发布分类的默认色与既有数据；不升级存储版本，不引入运行时依赖。
- 不做深浅主题自适应默认色；本次仍沿用「固定默认色、可单项覆盖」的模式。

## Decisions

### 1. 分类键与默认色（方案 A · 暮光分层）

| key | CSS 变量 | 默认色 | 位置 |
| --- | --- | --- | --- |
| `contextInjection` | `--dsh-accent-context-injection` | `#fdba74` | `ACCENT_KEYS` / `DEFAULTS` 中排在 `question` 之后 |
| `cuaHeader` | `--dsh-accent-cua-header` | `#d6b3f2` | 新分组「操作电脑（cua）」第 1 项 |
| `cuaSource` | `--dsh-accent-cua-source` | `#a8c7fa` | 第 2 项 |
| `cuaPointer` | `--dsh-accent-cua-pointer` | `#ff9e80` | 第 3 项 |
| `cuaKeyboard` | `--dsh-accent-cua-keyboard` | `#ffd479` | 第 4 项 |
| `cuaCapture` | `--dsh-accent-cua-capture` | `#f59ad2` | 第 5 项 |

- `contextInjection` 与技能 `#fb923c` 同处橙色系，靠明度差形成「被动注入更轻、技能加载更主动」的层次。
- 移除临时 `computer` 键与其 `#5eead4` 默认色。
- CUA 主题的冷色骨架（调用头淡紫、源代码雾蓝）代表程序与结构，三种动作色（珊瑚、暖金、玫粉）代表真正作用在屏幕上的操作；灰阶观察行自然退到背景。
- 备选方案 B（全暖色）层次较模糊，方案 C（调用头与源代码同色）颜色更少但区分度低；方案 A 在两者之间，是用户确认的选择。

### 2. 选择器设计：按图标分组，不按 49 个动作标题

- **上下文行**：保留现有规则，`[data-chat-flow-kind="context"] [data-disclosure-header] :is([class*='_title'], [class*='_leading'])` 使用 `--dsh-accent-context-injection`。只染标题与图标，来源、摘要、正文不覆盖。
- **CUA 动作行**：按 DSH 自带的图标属性分组，用 `:has()` 把根节点限定到动作类型：
  - `[data-tool='cua']:has([data-icon='cursor-outline']) :is([class*='_title'], [class*='_leading'])` → `--dsh-accent-cua-pointer`
  - `[data-tool='cua']:has([data-icon='keyboard-outline']) :is(...)` → `--dsh-accent-cua-keyboard`
  - `[data-tool='cua']:has([data-icon='screenshot-outline']) :is(...)` → `--dsh-accent-cua-capture`
  - `window-outline` 与 `sparkle` 不写规则，自动继承 DSH 主题原色。
- **`cua_run_code` 程序调用头**：保留子代限定选择器 `[data-program-call='cua_run_code'] > div > [data-disclosure-header] :is([class*='_title'], [class*='_leading'])` → `--dsh-accent-cua-header`。不能写成后代选择器，否则展开后的源代码行、动作行都会被染成调用头颜色。
- **`cua_run_code` 源代码行**：新增 `[data-tool='cua_run_code'] :is([class*='_title'], [class*='_leading'])` → `--dsh-accent-cua-source`，放在现有「代码」规则之后覆盖 `[data-variant='code']`；普通 `run_code` 不受影响。
- **「其他工具」兜底排除 `cua`**：把兜底选择器写成 `[data-tool]:where(:not([data-tool='cua'])) :is(...)`。用 `:where()` 把排除条件的特异性保持为零，避免兜底规则（原本与专属工具规则同特异性、靠顺序覆盖）反过来压过 `bash`、`edit` 等已有专属规则；`cua` 的窗口/诊断与兜底行因此不再命中「其他工具」，自然回落到 DSH 原色。
- `cua` 动作行的 `title`/`_leading` 只会命中该行自身 header；展开的 IN/OUT 卡内没有 disclosure 行，不会串色。

### 3. 面板、预览与文案顺序

- `catalog.ts` 的 `GROUPS` 增加 `id: 'cua'`，排在 `tools` 之后；`tools` 组移除 `computer`，CUA 组包含 `cuaHeader`、`cuaSource`、`cuaPointer`、`cuaKeyboard`、`cuaCapture`。
- `PREVIEW_ROWS` 同序增加五条 CUA 样例行（在 `other` 之后），预览从 12 行变为 18 行（文字类 3 项不进入行预览）；总分类数为 21。
- 新文案键进入 `zh.ts` 并同步 7 套语言；CUA 分组描述明确「窗口/应用观察与诊断行保留 DSH 原色」。`locale/*.json` 的插件 meta 描述不涉及分类清单，可不改。
- CSS 注释、`AccentPreview` 注释、README 中英文计数全部随 21 项 / 18 行更新；README 配色表由单个「操作电脑」行改为五个 CUA 主题条目。

### 4. 存储与状态

- 不修改 `STORAGE_KEY`、`STORAGE_VERSION`、迁移链与 `STALE_DEFAULTS`。
- 旧 `v3` 存储缺少新键 → `loadColors()` 从 `DEFAULTS` 得到新默认色；只有用户改了新分类才写入差异键。
- 临时的 `computer` 键未发布：旧存储里如果存在 `computer`，`pickColorMap` 不在 `ACCENT_KEYS` 中，会自动忽略；下次保存时按新键集合重写 delta，不影响其它颜色。
- `state.ts` 已按 `ACCENT_KEYS` 驱动，预览作用域、根变量写入与「是否可应用」比较会自动包含新分类；不改变写入策略，性能红线由现有 `schedule.spec.ts` 继续守住。

### 5. 测试与验证策略

- 更新计数断言：`render.spec.tsx` 的 `.dsh-accent-row` 21、`.dsh-accent-pv-row` 18；`colors.spec.ts` 断言五个 CUA 默认值与变量名、旧 `v3` 缺键回落、差异键只写改动项。
- 补充 CUA 行为用例：CUA 分组顺序与五项默认色、单项修改/恢复默认/应用、预览样例行和自动定位、CSS 中 `:has()` 与 `:where(:not(...))` 规则及变量回退色。
- 选择器属于样式层，用无头 Chrome 加载真实 `theme.css` 与 DSH 同结构 DOM 夹具核对计算颜色：指针/键盘/截图行使用对应主题色，`window-outline` 与 `sparkle` 行保持默认色，调用头使用调用头色，嵌套源代码行使用源代码色，普通 `run_code` 仍为代码色，普通兜底工具仍为其他工具色。
- 运行态人工验证：在本机 DSH 0.4.0 打开含 `cua` 动作行、`cua_run_code` 程序调用头与上下文注入的会话，确认五种颜色、灰色观察行、嵌套源代码与普通代码行互不串色；确认面板出现独立分组与 21 项预览，并做一次可恢复的取色/应用/恢复默认测试。
- 文末校验：`pnpm run check`、`pnpm run preview` 并按更新后的窗口尺寸重新无头截图，确认中英文配图完整无裁切。

## Risks / Trade-offs

- **默认色在浅色主题对比度偏低**：`#fdba74`、`#ff9e80`、`#ffd479`、`#f59ad2` 在白底上对比度较低，与现有琥珀/黄绿等固定默认色同一取舍。缓解：用户可单项覆盖；后续若改默认需登记 `STALE_DEFAULTS`。
- **依赖 DSH 图标 `data-icon` 标识**：分组依据 `cursor-outline` / `keyboard-outline` / `screenshot-outline` / `window-outline` / `sparkle` 这些 SVG 属性；DSH 升级若改图标 id 需要同步调整。缓解：仅在 0.4.0 基线验证并保留运行态回归。
- **`:has()` 的浏览器支持**：DSH 桌面端为现代 Chromium，支持 `:has()`；若未来要兼容旧 WebView，需要由 DSH 提供动作类型属性，避免在插件里做 DOM 观察。
- **兜底规则特异性**：`[data-tool]:where(:not([data-tool='cua']))` 必须保留 `:where()`；若去掉，`:not()` 会提升特异性并压过已有专属工具规则。测试中保留对兜底选择器与工具选择器的断言。
- **分类数增加**：面板从 15 项变为 21 项，预览行从 12 行变为 18 行；固定 220px 滚动区域继续承载，不改变交互性能，只需更新配图窗口高度与文档计数。
- **观察/诊断行不提供取色**：这是有意克制；若后续用户希望调整窗口操作颜色，可把 `window-outline` 增为一个可选项，但不影响本方案结构。

## Migration Plan

- 无用户数据迁移：旧存储自动补默认色，无需提升版本号。
- 临时 `computer` 键未发布，直接移除；遗留键在读取时被未知键过滤忽略。
- 发布时 `lib/` 由 `pnpm run build` 重新生成并与 `src/` 同次提交；回滚时旧版本会忽略新键，不损坏其余颜色。
