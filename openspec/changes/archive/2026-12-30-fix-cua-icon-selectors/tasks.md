# Tasks

## 1. CSS 修复与源代码统一着色

- [x] 1.1 `src/theme.css`：把三条 CUA 动作规则改为匹配 DSH 真实图标值的前缀选择器 `[data-tool='cua']:has([data-icon^='dsw-icon-cursor-outline-'])`、`^='dsw-icon-keyboard-outline-'`、`^='dsw-icon-screenshot-outline-'`；保留 `window-outline`/`sparkle` 不写规则与 `[data-tool]:where(:not([data-tool='cua']))` 兜底排除不变。验证：`pnpm run build` 成功，`lib/client.js` 内联 CSS 含三条新选择器且不再含旧的 `:has([data-icon='cursor-outline'])` 等裸值。
- [x] 1.2 `src/theme.css`：删除 `[data-tool='cua_run_code']` 的 `--dsh-accent-cua-source` 专属覆盖块及注释，让 `cua_run_code` 源代码行回到 `[data-variant='code']` 的 `--dsh-accent-code` 规则；同时把 `AccentPreview` 样式注释中的“21 项”改为“20 项”。验证：`pnpm run build` 成功，构建产物不含 `--dsh-accent-cua-source` / `#a8c7fa`，且 `[data-variant='code']` 仍取 `var(--dsh-accent-code, #a3e635)`。

## 2. 分类、目录、文案与单元测试

- [x] 2.1 `src/client/types.ts`、`src/client/colors.ts`：从 `AccentKey`、`ACCENT_KEYS`、`DEFAULTS` 删除 `cuaSource`（并更新注释中的“源代码雾蓝”），保留 `code: '#a3e635'`；不改 `STORAGE_KEY`、`STORAGE_VERSION`、`STALE_DEFAULTS` 与迁移链。验证：`pnpm run typecheck` 通过，`ACCENT_KEYS` 共 20 项且不含 `cuaSource`。
- [x] 2.2 `src/client/catalog.ts`：`cua` 分组删除 `cuaSource` 项（保留并依次为调用头、指针动作、键盘输入、截图），`PREVIEW_ROWS` 删除 `cuaSource` 行（共 17 行）；`src/client/components/AccentPreview.tsx` 注释“21 项”改“20 项”。验证：`pnpm run typecheck` 通过。
- [x] 2.3 更新 8 套字典 `src/client/i18n/*.ts`：删除 `item.cuaSource.label`、`item.cuaSource.hint`、`preview.cuaSource.summary`；更新 `group.cua.desc`，例如中文改为“调用头与三类实际动作；`cua_run_code` 源代码跟随「代码」颜色；列出窗口、读取内容、检查权限等观察与诊断行保留 DSH 原色。”，其余 7 套同步语义；不改 `locale/*.json`。验证：`pnpm exec vitest run test/i18n.spec.ts` 与 `pnpm run typecheck` 通过。
- [x] 2.4 `test/colors.spec.ts`：断言 CUA 四个默认值与变量名、`cuaSource` 不再是 `ACCENT_KEYS`/`DEFAULTS` 成员、`code` 默认 `#a3e635`；新增或扩展用例：v3 存储含旧 `cuaSource` 自定义值时加载结果不含该键、`code` 自定义仍生效，且 `saveColors` 重写后不再落盘 `cuaSource`。验证：`pnpm exec vitest run test/colors.spec.ts` 通过。
- [x] 2.5 `test/render.spec.tsx`：计数断言改为 `.dsh-accent-row` 20、`.dsh-accent-pv-row` 17；CUA 分组顺序与 aria-label 移除“源代码 颜色”；移除 `getColors().cuaSource` 与 `cuaSource` 预览断言、移除 `var(--dsh-accent-cua-source, #a8c7fa)` 断言；CSS 断言改用新前缀选择器并断言不含旧裸值选择器；新增真实 DSH DOM 夹具回归：按 DSH 0.4.0-rc.2 结构（`div[data-tool='cua']` → 含 `_root` 的 `div` → `[data-disclosure-header]` → `[data-disclosure-row]` → `[class*='_leading'] > svg[data-icon='dsw-icon-…-outline-regular']` 与 `[class*='_title']`）构造三种动作行及 `window-outline`/`sparkle` 行，用 `element.matches(selector)` 或等价方式断言指针/键盘/截图选择器命中真实图标值、`window-outline`/`sparkle` 不命中。验证：`pnpm exec vitest run test/render.spec.tsx` 通过。

## 3. 真实浏览器色彩与集成验证

- [x] 3.1 在真实浏览器（无头 Chrome 或等效 Chromium）加载真实 `src/theme.css` 与会话夹具，夹具沿用 `data-tool='cua'`、`data-icon='dsw-icon-cursor-outline-regular'` 等真实值，以及 `[data-program-call='cua_run_code']`、`[data-tool='cua_run_code'][data-variant='code']` 与普通 `run_code`、`window-outline`/`sparkle`、普通兜底工具行；断言计算颜色：指针 `#ff9e80`、键盘 `#ffd479`、截图 `#f59ad2`、调用头 `#d6b3f2`、CUA 源代码与普通代码同为 `#a3e635`、`window-outline`/`sparkle` 保持 DSH 原色、兜底其他工具 `#ded7e5`。验证：脚本/断言输出全部符合预期；若本机无可用 Chromium，改用 DSH 运行态验证并在任务中记录所用方式与结果。
- [x] 3.2 构建并全量校验：`pnpm run build` 重新生成 `lib/index.js`、`lib/client.js` 及 source map（不得手改），确认 `lib/client.js` 含新选择器且无 `--dsh-accent-cua-source`/`#a8c7fa`；执行 `pnpm run check`。验证：`pnpm run check`（verify:source + typecheck + lint + test）全绿，`lib/` 与 `src/` 改动同次提交。

## 4. 文档、预览配图与发布准备

- [x] 4.1 更新 `README.md` 与 `README.en.md`：总分类 21→20、特性列表去掉独立“源代码”分类并注明 `cua_run_code` 源代码跟随「代码」颜色 `#a3e635`、预览 21 项→20 项且 18 行→17 行、配色表删除“操作电脑·源代码”独立行或改为代码色说明；保持两份 README 标题层级、表格行数、代码令牌一致。验证：逐节对照两份文档，搜索确认无残留 `21`/`18 行`/`a8c7fa`/“不跟随普通代码色”等旧描述。
- [x] 4.2 更新静态预览与演示页：`preview/preview.html` 与 `preview/cua-theme-demo.html` 移除 `--dsh-accent-cua-source`/`c-cua-source` 或改为代码色 `#a3e635`；演示中的源代码样例行改为跟随「代码」颜色并更新对应说明/页脚（不再声称 `data-icon` 值为 `cursor-outline`，改为 `dsw-icon-cursor-outline-regular` 等真实值）；`preview/build-panel.ts` 与 `AGENTS.md` 如含旧计数或说明一并修正。验证：`pnpm run preview` 成功，两份静态页无旧变量/旧颜色/旧 `data-icon` 说明。
- [x] 4.3 重拍文档配图 `preview/panel.png`、`preview/panel-en.png`、`preview/preview.png`、`preview/preview-en.png`（如 `cua-theme-demo.png` 保留则同步重拍），使用 `AGENTS.md` 记录的窗口尺寸；确认面板完整显示 20 项、`cua` 组四项（无“源代码”项）、预览 17 行且源代码样例为代码色。验证：查看四张图无裁切、无旧配置项。
- [x] 4.4 发布准备：`package.json` 版本升至 `0.5.1`（已发布的 0.5.0 不可复用），执行 `pnpm pack --dry-run` 核对包含新 `lib/` 产物与更新后的文档/源码。验证：`npm pkg get version` 为 `0.5.1`，`pnpm pack --dry-run` 文件清单符合 `files` 契约。

## Workflow follow-up

- 执行 `pnpm publish`（`prepublishOnly` 触发 `pnpm run check`）发布 `0.5.1`，并在 GitHub 创建 `v0.5.1` Release（中文说明修复内容与「源代码」项移除）。
- 实现完成并经审查后归档本变更（`openspec archive fix-cua-icon-selectors`），确认主规范 `openspec/specs/accent-colors/spec.md` 同步为 20 项并包含源代码跟随代码颜色的要求。
