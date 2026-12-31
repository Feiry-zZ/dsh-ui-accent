# Proposal

## Why

0.5.0 的「操作电脑（cua）」主题中，指针动作、键盘输入、截图的样式用 `[data-icon='cursor-outline']` 等值做精确匹配，但 DSH 0.4.0-rc.2 的图标组件实际输出 `data-icon="dsw-icon-<glyph>-<weight>"`（如 `dsw-icon-cursor-outline-regular`），三条 `:has()` 规则永远命中不到，导致点击、拖动、滚动、键盘输入与截图行保持 DSH 原色，而面板预览因使用内联样式仍显示正确颜色，形成“配置会变色但实际不变”的错觉。

同时，用户确认「源代码」不应作为独立的 `#a8c7fa` 分类，而应与「代码」分类保持一致（默认 `#a3e635`）：`cua_run_code` 的源代码行直接跟随「代码」颜色，普通 `run_code` 与 CUA 源代码行始终同步。

## What Changes

- 修复三条 CUA 动作选择器，使其匹配 DSH 真实图标属性值（`dsw-icon-cursor-outline-regular`、`dsw-icon-keyboard-outline-regular`、`dsw-icon-screenshot-outline-regular`），指针动作、键盘输入、截图按分类正确着色。
- **BREAKING** 移除独立的「源代码」取色分类：删除 `cuaSource` 键、`--dsh-accent-cua-source` 变量与专属规则、面板项、预览行和 8 套语言文案；`cua_run_code` 源代码行改由「代码」分类（`--dsh-accent-code`，默认 `#a3e635`）着色，并跟随用户对「代码」的取色。
- 面板分类从 21 项变为 20 项，预览行从 18 行变为 17 行；「操作电脑（cua）」分组保留调用头、指针动作、键盘输入、截图 4 项。
- 旧存储中的 `cuaSource` 键（含用户自定义色）在加载时被忽略；`code` 的既有自定义色继续生效并自动作用于 CUA 源代码行。不提升存储版本、不做迁移。
- 补齐回归保障：用真实 DSH 图标值（`dsw-icon-…-regular`）的 DOM 夹具验证三条动作规则能命中，并在可用时用无头 Chrome 核对真实 `theme.css` 的计算颜色；不再只断言 CSS 源码包含某段字符串。
- 同步更新计数、默认色与变量断言，以及 README、预览演示页和配图的颜色说明（源代码改为跟随代码 `#a3e635`）。

## Capabilities

### New Capabilities

无

### Modified Capabilities

- `accent-colors`: 调整分类数量与 CUA 分组构成；源代码行改为跟随「代码」分类颜色；指针动作、键盘输入、截图按 DSH 真实图标标识着色；同步默认色板、面板/预览展示与相关验收场景。

## Impact

- 样式与配色逻辑：`src/theme.css`、`src/client/colors.ts`、`src/client/types.ts`、`src/client/catalog.ts`。
- 文案与文档：`src/client/i18n/*`（8 套）、`README.md`、`README.en.md`、`preview/cua-theme-demo.html`、`preview/*.png`、`AGENTS.md`。
- 测试：`test/colors.spec.ts`、`test/render.spec.tsx`，以及必要的真实 DOM/浏览器色彩回归用例。
- 构建产物：`lib/client.js` 及 source map 由 `pnpm run build` 重新生成，与源码同次提交。
- 不涉及：存储版本与迁移链、Host 入口、运行时依赖、打包契约。
- 兼容性：移除「源代码」取色项属于用户可见的行为变更；0.5.1 修复需重新发布，无法复用已发布的 0.5.0 版本号。
