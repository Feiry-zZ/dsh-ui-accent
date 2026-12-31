# Tasks

## 1. 单主题领域与系统模板配置

- [x] 1.1 重构 `src/client/types.ts`、`template-domain.ts`、`template-labels.ts`：移除主题范围、双色板、`PaletteKey` 与通用模板，改为每个模板保存唯一 `theme` 与一份 `ColorMap`，默认 ID 改为 `system.default.light` / `system.default.dark`，名称与系统覆盖都按单模板处理；同步重写 `test/templates-domain.spec.ts` 覆盖合并、差异、名称按主题唯一与默认解析，验证 `pnpm exec vitest run test/templates-domain.spec.ts` 通过。
- [x] 1.2 将系统模板配置升级为 `schemaVersion: 2`，把 `templates/system/default.json` 拆为 `default-light.json` 与 `default-dark.json`（保持现有浅/深 20 项色值），更新 `build/system-templates.ts`、`build/generate-system-templates.ts` 与 `src/client/template-config.ts` 的严格校验；重新生成 `src/client/generated/system-templates.json`，同步更新 `test/system-templates.spec.ts`，验证 `pnpm run generate:system-templates`、`pnpm run check:system-templates` 与 `pnpm exec vitest run test/system-templates.spec.ts` 均通过。
- [x] 1.3 更新 `AGENTS.md` 中的领域类型、唯一真源、系统模板配置与生成物说明为单主题模型，验证人工对照设计文档检查不再把 `follow`/`any`/双色板描述为现行能力，并确认 `git diff -- openspec/changes/simplify-theme-templates` 未包含计划外修改。

## 2. `v5` 存储与迁移

- [x] 2.1 更新 `src/client/constants.ts` 与 `template-storage.ts`：存储键改为 `dsh-accent.templates.v5`、版本升为 5，实现单主题 `v5` 信封的解析、校验、默认状态与写入（名称/别名按主题唯一、覆盖按模板 ID），保留 `v4` 与旧颜色键作为只读备份；同步更新 `test/template-storage.spec.ts`，验证 `pnpm exec vitest run test/template-storage.spec.ts` 通过。
- [x] 2.2 在 `template-storage.ts` 实现 `v4 → v5` 无损迁移：拆分 `system.default` 的浅深覆盖、选择与别名，复制 `theme: 'any'` 自定义模板为浅深两个独立 ID 并映射位置选择，处理 ID 冲突、失效项与损坏 `v4` 语义；新增/扩展迁移测试覆盖默认模板拆分、通用模板拆分、选择/覆盖/别名映射及损坏 `v4` 不回退，验证 `pnpm exec vitest run test/template-storage.spec.ts test/migration.spec.ts` 通过。
- [x] 2.3 让没有 `v4` 的旧颜色迁移直接写入 `v5`（差异进入默认深色模板覆盖，保留旧默认剔除规则，浅色不继承），并补充“存在损坏 `v5` 不回迁 `v4`/旧颜色”的用例；验证 `pnpm exec vitest run test/migration.spec.ts test/stale-default.spec.ts test/template-storage.spec.ts` 通过。
- [x] 2.4 更新 `AGENTS.md` 的存储与迁移章节、唯一真源表中的版本与恢复说明，验证人工核对其中不再把 `v4` 描述为现行存储键，并列出 `v5`、`v4`/旧颜色只读迁移与回滚限制。

## 3. DSH 主题联动与状态层

- [x] 3.1 核对最低兼容 DSH 版本的 `ctx.theme.setTheme` 能力：检查已安装类型与运行版本；若 `0.4.0-rc.1` 不提供则提升 `package.json#engines.dsh` 与相关兼容说明并验证 `pnpm exec vitest run test/package.spec.ts`，确保没有用 DOM 或私有字段绕过。
- [x] 3.2 将 `src/client/theme-source.ts` 改为只围绕最终方案的端口（`getScheme`/`setScheme`/订阅），给 `ThemeHost.theme` 增加 `setTheme(id)` 适配，静态源补空操作；重写 `test/theme-source.spec.ts`，验证读取 `active.colorScheme`、`setScheme('light'|'dark')` 调用 `setTheme`、方案去重通知与取消订阅测试通过。
- [x] 3.3 重构 `src/client/state.ts` 为单主题状态：移除 `previewScheme`、`editingOtherTarget`、草稿来源的色板键与跨主题保留逻辑，改为按主题位置选择单主题模板、系统覆盖按模板 ID、应用/重置/创建/改名/删除按新模型处理；有草稿时主动选模板保留“应用/丢弃/取消”确认，DSH 主题变化无条件丢弃草稿；同步更新 `test/template-state.spec.ts`，验证 `pnpm exec vitest run test/template-state.spec.ts` 通过。
- [x] 3.4 在 `src/client/state.ts` 接入主题切换回调并在 `src/client/index.tsx` 的 `applyClientPlugin` 注入：选中另一主题模板时先持久化选择再调用 `setScheme`，同主题模板不调用，调用失败恢复原状态，`theme/change` 由 `syncResolvedScheme` 统一应用；删除 `useNativeColor`/`setPreviewScheme` 导出并同步 `test/bundle.spec.ts` 的预期导出（构建与完整 bundle 校验放在第 5 组），同时更新 `test/schedule.spec.ts` 覆盖拖动零根写入、应用一次写入、主题变化丢弃草稿并批量写根，验证 `pnpm exec vitest run test/template-state.spec.ts test/schedule.spec.ts test/theme-source.spec.ts` 通过。
- [x] 3.5 更新 `AGENTS.md` 的性能红线、草稿绑定与主题服务说明（选择模板切换 DSH 主题、同主题不改偏好、主题变化丢弃草稿），人工核对不再出现“草稿来源保护/跨主题保留草稿”等旧描述。

## 4. 界面、颜色输入、排版、文案与预览

- [x] 4.1 重做 `src/client/components/TemplateSection.tsx` 与 `TemplateDialogs.tsx`：模板区标题“主题模板”，选择器展示全部模板且选项仅为“名称 · 浅色/深色标签”，删除来源/范围徽标、当前主题/摘要/保存目标等文案；改名与新建使用紧邻选择器的编辑、加号图标按钮，删除/重置按条件显示为带可读名称、`title` 与键盘操作的图标按钮；新建对话框选名称与归属主题并按目标主题预览；同步更新 `test/render.spec.tsx` 的对应渲染与交互用例，验证 `pnpm exec vitest run test/render.spec.tsx` 通过。
- [x] 4.2 修改 `AccentSection.tsx`、`AccentPreview.tsx`、`ColorRow.tsx`、`HexField.tsx`：移除预览底色切换并统一使用 `activeScheme`，移除“使用原色”按钮，`HexField` 提交空值回调 `null`、合法色归一化、非法非空回滚，分组描述带完整 `title`；同步扩展 `test/render.spec.tsx` 覆盖无预览切换、清空输入回到原色、无“使用原色”按钮与描述完整提示，验证 `pnpm exec vitest run test/render.spec.tsx test/schedule.spec.ts` 通过。
- [x] 4.3 更新 `src/theme.css` 与 8 套 `src/client/i18n/*.ts` 字典：描述单行省略并保证控件不换行、工具行图标按钮样式、选择器自适应宽度；清理不再使用的文案键（使用原色、预览底色、来源/范围、摘要/保存目标、模板说明、重复页脚等），将模板标题改为“主题模板”、选项格式改为名称加主题标签，删除顶部 `desc` 的保存句尾；更新 `test/i18n.spec.ts` 并验证 `pnpm exec vitest run test/i18n.spec.ts test/render.spec.tsx` 通过。
- [x] 4.4 适配 `preview/build-panel.ts` 的新状态/组件接口，运行 `pnpm run preview` 并重新生成 `preview/panel.png`、`panel-en.png`、`preview.png`、`preview-en.png`；人工检查英文截图确认模板工具行单行、无预览切换、无原色按钮、描述省略（悬停内容由渲染测试的 `title` 断言覆盖），验证 `git diff --stat -- preview` 包含预期图片变化。
- [x] 4.5 更新 `README.md` 与 `README.en.md` 中模板模型、选择模板切换 DSH 主题、预览/原色交互、`v5` 迁移与回滚限制，以及 `AGENTS.md` 的组件/测试/文档说明；验证两份 README 对应章节表格/命令一致（人工对照 diff），且文档不再把“跟随主题/通用/双主题预览/使用原色按钮”描述为现行行为。

## 5. 集成校验与构建产物

- [x] 5.1 在完整源码可构建后更新并运行 `test/bundle.spec.ts`、`test/package.spec.ts`、`test/source-policy.spec.ts`，确认经典脚本包装、注册 ID、只请求 React、CSS 内联、导出面（不再含 `useNativeColor`/`setPreviewScheme`）、主题注入声明与无手写 JS 门禁均通过，验证 `pnpm exec vitest run test/bundle.spec.ts test/package.spec.ts test/source-policy.spec.ts` 通过。
- [x] 5.2 依次运行 `pnpm run generate:system-templates`、`pnpm run build`、`pnpm run check`，确认模板生成物一致、Client/Node typecheck、oxlint、全部 Vitest 与源策略门禁全绿，并核对 `lib/index.js`、`lib/client.js` 由构建生成且与 `src/` 改动一致（检查文件头生成标记与 `git status`）。
- [x] 5.3 在预览页或本机 DSH 中做运行态验证：切换另一主题模板会切换 DSH 主题、同主题模板保留跟随系统/自定义 DSH 主题、DSH 外观切换时丢弃草稿并改用新主题位置模板、清空十六进制输入可回原色、英文工具行与颜色行不换行且描述有悬停完整文本、`v4` 数据可迁移到 `v5`；记录验证结果并确认没有控制台错误或额外根元素写入。
- [x] 5.4 最终审阅 `git diff` 与产物：确认没有改动 `v4` 只读备份逻辑之外的旧数据、没有引入运行时依赖或图标库，所有新增/修改的测试、文档、`preview/*.png` 与生成的 `lib/` 都在同一变更中；验证 `git status --short` 只包含预期的源码、生成物、测试、文档与规划文件。

## 6. 追加修正：默认模板名称锁定

- [x] 6.1 将 `templates/system/default-light.json` 与 `default-dark.json` 的本地化名称改为「默认」/对应语言的 Default，并重新运行 `pnpm run generate:system-templates` 更新生成目录；验证 `pnpm exec vitest run test/system-templates.spec.ts test/templates-domain.spec.ts` 通过。
- [x] 6.2 在 `template-domain.ts` 增加默认模板 ID 判定，`templateDisplayName` 忽略默认模板别名；`TemplateSection` 对默认模板隐藏重命名按钮，状态层 `renameTemplate` 拒绝默认模板；`template-storage.ts` 在 v5 读取与 v4 迁移中丢弃默认模板别名，保留非默认模板改名与默认模板配色编辑/重置。验证 `pnpm exec vitest run test/template-state.spec.ts test/template-storage.spec.ts test/migration.spec.ts test/render.spec.tsx` 通过。
- [x] 6.3 同步更新中英文 README、AGENTS、静态预览页与四张配图、进行中的 OpenSpec 规格/设计，并运行 `pnpm run check` 与 `openspec validate simplify-theme-templates --strict`；验证全部门禁通过且截图显示「默认」、工具栏无重命名图标。

## Workflow follow-up

- 实现、完整门禁与运行态验证通过后，按 OpenSpec 流程归档本变更，并把归档后的规格与实现对应检查一遍。
- 发布前按仓库约定确认版本号与发布说明（含 `v4 → v5` 迁移与回滚限制）。
