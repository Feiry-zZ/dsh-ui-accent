# 贡献与维护指南

本文件记录本仓库特有的维护流程。面向用户的说明在 [README.md](./README.md)（[English](./README.en.md)），常驻的工程约束与任务入口在 [AGENTS.md](./AGENTS.md)，产品行为以 [OpenSpec 规格](./openspec/specs/) 为准。

## 文案与国际化

- 简体中文是文案键集的真源，定义在 [zh.ts](./src/client/i18n/zh.ts)。其余七套字典位于 `src/client/i18n/`，新增或改名时必须在同一次修改中逐键对齐。
- 新增文案时补齐 `zh / en / ja / es / fr / de / ru / pt` 八种语言；同时更新 `locale/<lang>.json` 中插件管理展示用的 `meta` 标题与描述。文案不得为空或包含零宽字符，`pnpm run typecheck` 与国际化测试会检查键集。
- 技术名词保留原文，不翻译：`bash`、`pwsh`、`run_code`、`ask_user_question`、`cordis_*`、`strong` / `b` 等。
- 翻译由界面现有的 locale 订阅驱动；不要在组件中缓存翻译结果，具体接入方式以现有代码和 DSH 类型为准。

## 测试约定

- 测试使用真实 React、jsdom 与 `@testing-library/react`。不要为测试手写 React 替身或元素树渲染器。
- 行为变化时同步补充或调整对应测试；测试说明的是行为证据，完整需求仍以 OpenSpec 规格为准。运行全部测试使用 `pnpm run test`，交付前统一执行 `pnpm run check`。

## 用户文档

- `README.md` 默认中文，`README.en.md` 为英文；修改一份时同步另一份，保持标题层级、代码块、表格行数与代码令牌一致。
- 单语版本中不写“中文 / English”双语对照：菜单名、按钮名只写该语言使用的名称。
- README 只放用户向内容：功能、配色、使用、安装、卸载与许可。工程流程放在本文件、根指导或 OpenSpec 中。
- 占位符统一用 `<repo>` 与 `<DSH_HOME>`；安装示例使用 `@latest`，不写具体版本号，避免每次发版修改文档。
- 本地安装与卸载命令使用 `pnpm run install:local` 与 `pnpm run uninstall:local`；文档中出现的项目命令必须存在于 [package.json](./package.json) 的 `scripts` 中。

## 重新生成配图

先运行 `pnpm run preview` 生成静态预览页；`preview/panel.html` 与 `preview/panel-en.html` 是生成物，不入库。再用无头 Chrome 更新入库的配图（把 `<repo>` 换成本仓库绝对路径）：

```powershell
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=790,2220  --screenshot=preview\panel.png    "file:///<repo>/preview/panel.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=790,2220  --screenshot=preview\panel-en.png "file:///<repo>/preview/panel-en.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,840  --screenshot=preview\preview.png    "file:///<repo>/preview/preview.html"
chrome --headless=new --hide-scrollbars --force-device-scale-factor=2 --window-size=1000,840  --screenshot=preview\preview-en.png "file:///<repo>/preview/preview.html?lang=en"
```

## 提交与发布

- 提交信息使用 `<类型>: <说明>`，类型取 `feat` / `fix` / `docs` / `chore`；个人项目不加 Jira 前缀。
- 提交前运行 `pnpm run check` 并确保全部通过。`lib/` 必须由构建生成，并与对应的 `src/` 修改在同一次提交中，不能手改。
- 发版时先确认包名与版本，再检查打包内容并发布：

```powershell
npm pkg get name version
pnpm pack --dry-run
pnpm publish
```

`prepublishOnly` 会再次执行 `pnpm run check`。发布后在 GitHub 创建与版本同名的 `v<version>` Release，说明使用中文。

## 规则放在哪里

新增规则时先判断应由谁承载，避免再次把根 `AGENTS.md` 写成全集：

- 可机械检查的约束：写入测试、类型、lint 或脚本，不靠文字重复。
- 用户可见行为：写入 OpenSpec；测试提供可执行证据，规格与测试冲突时先澄清再修。
- 项目专属维护流程：写入本文件。
- 操作系统、终端或个人工具偏好：写入用户级指令，不进入仓库。
- 只有难以自动检查、违反代价高且需要动手前知道的事实，才进入根 `AGENTS.md`，并附上任务入口。

根指导以约 60 行、3500 字符为软预算。超出时先删重复、把细节归给对应来源，而不是继续补充摘要；普通功能变化不应要求反复修改它。
