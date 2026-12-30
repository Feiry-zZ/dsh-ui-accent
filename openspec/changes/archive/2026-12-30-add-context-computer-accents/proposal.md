# Proposal

## Why

DSH 0.4.0 新增了上下文注入消息行与 `cua` 电脑操作行，而插件原有的 15 个分类都没有覆盖它们。`cua` 实际有 49 种动作标题，但全部染成同一种青绿色会让展开后的整棵操作树失去层次；`cua_run_code` 的「源代码」行又仍沿用普通代码色，没有归入 CUA 主题。用户希望把「操作电脑」做成工具行里独立的一块配色区域：只给高频动作上色，观察与诊断类动作回落到 DSH 默认色，同时让上下文注入与技能橙色系接近但有细微差别。

## What Changes

- 新增「上下文注入」分类（key `contextInjection`，默认 `#fdba74` 杏橙），覆盖上下文注入、上下文回忆与工具清单更新等 `context` 行的标题与前置图标；与技能 `#fb923c` 同属橙色系、明度更高。
- 移除临时的单一「操作电脑」`#5eead4` 分类，改为独立的 **「操作电脑（cua）」主题分组**，包含 5 个可单项取色的分类：
  - **调用头** `cuaHeader` `#d6b3f2` 淡紫：`cua_run_code` 程序调用头「操作电脑」。
  - **源代码** `cuaSource` `#a8c7fa` 雾蓝：`cua_run_code` 的「源代码」行，不再跟随普通代码黄绿。
  - **指针动作** `cuaPointer` `#ff9e80` 珊瑚橙：点击、双击、按住、拖动、滚动、移动指针、选中文本等 27 种 `cursor-outline` 动作。
  - **键盘输入** `cuaKeyboard` `#ffd479` 暖金：输入文本、粘贴、按键、按住/松开按键、设置值共 6 种 `keyboard-outline` 动作。
  - **截图** `cuaCapture` `#f59ad2` 玫粉：`screenshot` 动作。
- `cua` 的窗口/应用观察与诊断动作（`window-outline`，15 种：检查权限、列出/搜索/选择/启动/激活应用、列出/显示窗口、读取内容或变化、列出元素操作、查看操作参数）以及准备中/未知的 `sparkle` 兜底行，**保留 DSH 主题原色，不写入覆盖色**；「其他工具」的兜底颜色不得作用于 `cua`。
- 面板分类总数由 15 项扩展为 21 项：上下文注入归入「会话行」组并排在提问之后；「工具行」组移除原「操作电脑」项；新增「操作电脑（cua）」独立分组，排在工具行之后，包含上述 5 项。效果预览与自动定位覆盖这 5 项。
- 补齐 8 种语言文案、中英文 README 与配图，并同步测试与规范中的分类计数。
- 不新增运行时依赖，不改变存储格式与版本（仍为 `dsh-accent.colors.v3`，只增默认分类）。

## Capabilities

### New Capabilities

（无）

### Modified Capabilities

- `accent-colors`: 独立取色分类由 15 项扩展为 21 项；新增上下文注入与操作电脑（cua）五分项主题，定义各组动作的着色范围、默认颜色、观察/诊断行回落原色的规则，以及独立分组在面板与预览中的展示。

## Impact

- 客户端源码：`src/client/types.ts`、`src/client/colors.ts`、`src/client/catalog.ts`、`src/client/i18n/*.ts`、`src/theme.css`、`src/client/components/AccentPreview.tsx`。
- 文档与配图：`README.md`、`README.en.md`、`preview/preview.html`、`preview/*.png`，以及配图生成命令的窗口尺寸。
- 测试：`test/colors.spec.ts`、`test/render.spec.tsx` 等对分类数量、默认色、分组与选择器的断言；新增针对 CUA 五类默认色与回退规则的覆盖。
- 构建产物：`lib/index.js`、`lib/client.js` 由 `pnpm run build` 重新生成，不手改。
- 范围外：DSH 的「系统提示」行与其它 `ProgramCallRow` 分组头不在本次范围内；不改变已发布分类的默认色（`computer` 是本次开发过程中的临时分类，未发布，不保留）。
