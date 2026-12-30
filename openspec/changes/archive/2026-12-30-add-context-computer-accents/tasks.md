# Tasks

## 1. 分类数据与存储兼容

- [x] 1.1 在 `src/client/types.ts` 的 `AccentKey` 中保留 `contextInjection`（排在 `question` 后），移除临时 `computer`，在末尾加入 `cuaHeader`、`cuaSource`、`cuaPointer`、`cuaKeyboard`、`cuaCapture`；同步扩展 `src/client/colors.ts` 的 `ACCENT_KEYS` 与 `DEFAULTS`（`contextInjection: #fdba74`、`cuaHeader: #d6b3f2`、`cuaSource: #a8c7fa`、`cuaPointer: #ff9e80`、`cuaKeyboard: #ffd479`、`cuaCapture: #f59ad2`）；不改 `STORAGE_KEY`、`STORAGE_VERSION`、迁移链和 `STALE_DEFAULTS`。验证：`pnpm run typecheck` 通过，`cssVarName` 映射出 `--dsh-accent-cua-header` 等五个变量，`ACCENT_KEYS` 共 21 项。
- [x] 1.2 更新 `test/colors.spec.ts`：断言上下文注入与五个 CUA 默认色及变量名、旧 `v3` 缺少新键时回落默认色、只把改动过的新分类写入差异键；若旧存储带有未发布的 `computer` 键，加载时忽略且不报错。验证：`pnpm exec vitest run test/colors.spec.ts` 通过。

## 2. 会话区样式规则

- [x] 2.1 在 `src/theme.css` 中保留上下文消息行规则，以 `[data-chat-flow-kind="context"] [data-disclosure-header]` 限定自身 header，只给 `_title` 与 `_leading` 写入 `var(--dsh-accent-context-injection, #fdba74) !important`；来源、摘要、正文不加规则。验证：`pnpm run build` 成功，且构建产物包含该选择器与变量回退色。
- [x] 2.2 在 `src/theme.css` 中把「其他工具」兜底规则改为 `[data-tool]:where(:not([data-tool='cua']))`，并移除旧的 `[data-tool='cua']` 单色规则与 `--dsh-accent-computer` 变量；新增按 `data-icon` 分组的 `:has()` 规则：`cursor-outline` → `--dsh-accent-cua-pointer`、`keyboard-outline` → `--dsh-accent-cua-keyboard`、`screenshot-outline` → `--dsh-accent-cua-capture`；`window-outline` 与 `sparkle` 不写规则。验证：`pnpm run build` 成功，人工核对兜底规则保留 `:where()` 且位于专属工具规则之前。
- [x] 2.3 在 `src/theme.css` 中保留子代限定的 `[data-program-call='cua_run_code'] > div > [data-disclosure-header]` 规则并改用 `--dsh-accent-cua-header, #d6b3f2`；新增 `[data-tool='cua_run_code']` 的源代码行规则使用 `--dsh-accent-cua-source, #a8c7fa`，放在现有「代码」规则之后覆盖 `[data-variant='code']`；更新样式注释中的「15 项」为「21 项」。验证：`pnpm run build` 成功，产物包含调用头、源代码两条规则及对应变量回退色，普通 `run_code` 规则不变。

## 3. 面板分类、预览与本地化

- [x] 3.1 更新 8 套字典：删除 `item.computer.*` 与 `preview.computer.summary`；新增 `group.cua.title` / `group.cua.desc`（提示中说明窗口/应用观察与诊断行保留 DSH 原色）、`item.cuaHeader/Source/Pointer/Keyboard/Capture` 的 label/hint、以及五条 `preview.cua*.summary`；`group.tools.desc` 如需调整同步八语言；不改 `locale/*.json` 的插件 meta。验证：`pnpm run typecheck` 通过、`pnpm exec vitest run test/i18n.spec.ts` 通过，8 套字典无空文案。
- [x] 3.2 在 `src/client/catalog.ts` 中：从 `tools` 组移除 `computer`；新增 `id: 'cua'` 的「操作电脑（cua）」组排在 `tools` 之后，含 `cuaHeader`、`cuaSource`、`cuaPointer`、`cuaKeyboard`、`cuaCapture` 五项；同步更新 `GROUPS` 的 id 联合类型与 `PREVIEW_ROWS`（在 `other` 之后增加五行，从 14 行变为 18 行）；更新 `AccentPreview` 中「17 项」注释为「21 项」。验证：`pnpm run typecheck` 通过。
- [x] 3.3 更新 `test/render.spec.tsx`：`.dsh-accent-row` 断言 21 项、`.dsh-accent-pv-row` 断言 18 项；更新分组顺序（`tools` 不含 `computer`，新增 `cua` 组五项的排列）、默认色块、修改与恢复默认、预览样例行和自动定位；更新 CSS 选择器断言（`:has([data-icon=...])`、`:where(:not([data-tool='cua']))`、调用头规则、源代码规则），不再断言旧的 `[data-tool='cua']` 单色规则。验证：`pnpm exec vitest run test/render.spec.tsx` 通过。

## 4. 文档、演示与配图

- [x] 4.1 同步更新 `README.md` 与 `README.en.md`：分类总数 15→21、特性列表、使用步骤中的预览项数（18 行）；默认配色表移除旧的单一「操作电脑」行，改为五行 CUA 主题条目（调用头 `#d6b3f2`、源代码 `#a8c7fa`、指针动作 `#ff9e80`、键盘输入 `#ffd479`、截图 `#f59ad2`），并说明观察/诊断行保留 DSH 原色；保持两份 README 标题层级、表格行数与代码令牌一致。验证：逐节对照两份文档，确认无残留的 17/15 计数与旧 `#5eead4` 描述。
- [x] 4.2 更新 `preview/preview.html`：把旧的单一「操作电脑」示例行替换为 CUA 主题结构（调用头、源代码、观察/诊断灰行、指针动作、键盘输入、截图），并同步中英文静态说明与主题变量；保留方案 A 演示文件作为设计参考。验证：打开 `preview/preview.html` 与 `?lang=en` 目视确认新树结构与颜色正确。
- [x] 4.3 执行 `pnpm run preview`，按更新后的窗口尺寸用无头 Chrome 重拍 `preview/panel.png`、`preview/panel-en.png`、`preview/preview.png`、`preview/preview-en.png`；把实际使用的窗口尺寸同步到 `AGENTS.md` 的配图生成命令。验证：四张图完整显示 21 项配置与 CUA 新示例、无裁切。

## 5. 集成验证与交付

- [x] 5.1 运行 `pnpm run build` 与 `pnpm run check`（`verify:source`、`typecheck`、`lint`、`test` 全绿），确认 `lib/index.js` 与 `lib/client.js` 由构建更新且与 `src/` 改动一致。验证：命令退出码为 0，`git diff --stat` 包含预期产物。
- [x] 5.2 用无头 Chrome 加载真实 `src/theme.css` 与 DSH 0.4.0 同结构 DOM 夹具，核对计算颜色：上下文注入 `#fdba74` 且来源/摘要/正文不变；调用头 `#d6b3f2`；源代码 `#a8c7fa`；指针动作 `#ff9e80`；键盘输入 `#ffd479`；截图 `#f59ad2`；`window-outline`、`sparkle` 与系统提示行保持默认灰；普通 `run_code` 保持代码色 `#a3e635`；普通兜底工具保持其他工具色 `#ded7e5`。验证：脚本输出的颜色值全部符合预期。
- [x] 5.3 在本机 DSH `0.4.0` 加载插件后做运行态验证：打开含 `cua` 动作行、`cua_run_code` 程序调用头、源代码行与上下文注入的会话，确认五种主题色与灰色观察行呈现正确、嵌套子行互不串色；确认面板出现独立「操作电脑（cua）」分组与 21 项预览，并完成一次可恢复的单项取色/应用/恢复默认测试（结束后回到出厂默认）。验证：界面截图与面板检查记录完整。
- [x] 5.4 运行 `openspec validate add-context-computer-accents --strict` 并检查最终 `git diff`：源码、8 语言文案、测试、两份 README、preview 源与配图、重新生成的 `lib/`、演示文件均符合预期；无运行时依赖、无手写 JS、无存储版本变更。验证：校验命令通过且 diff 审核无越界改动。

## Workflow follow-up

- 评审通过后按 OpenSpec 流程归档变更并同步 `accent-colors` 规范。
- 归档后重新运行 `pnpm run check`，再按仓库发布流程提交与发布。
