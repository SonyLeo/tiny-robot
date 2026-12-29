# Sender 迁移进度与交接

更新于 2026-12-29。维护分支为 `refactor/sender-core-state`，远端为 SonyLeo/tiny-robot 的同名分支。

每次阶段交接、验收或合入后更新本文件并提交、推送。当前交接随阶段替换，验收历史按阶段追加，旧版交接可通过 Git 历史恢复。

## 1. 资料入口

| 资料                                                                                     | 内容                                      |
| ---------------------------------------------------------------------------------------- | ----------------------------------------- |
| [分阶段验收契约](./sender-migration-plan.md)                                             | P1–P8 范围、依赖、兼容边界与验证矩阵      |
| [Sender Spec](../../packages/core/src/sender/SPEC.md)                                    | 组件行为、IME、模型同步、提交、结构化内容 |
| [Sender Actions Spec](../../packages/core/src/sender-actions/SPEC.md)                    | 动作状态、计数、清空、上传及语音契约      |
| [Attachments Spec](../../packages/core/src/attachments/SPEC.md)                          | 附件行为及载荷契约                        |
| [DEC-0004](../decisions/0004-layered-cross-framework-testing-and-public-entry-guards.md) | 测试分层与公开入口约束                    |
| [DEC-0006](../decisions/0006-remove-sender-compat-from-vue-baseline.md)                  | SenderCompat 退出迁移基线                 |
| [DEC-0008](../decisions/0008-sender-shared-editor-and-framework-adapters.md)             | 共享编辑器与各框架生命周期职责            |
| [多框架开发技能](../../.agents/skills/multi-framework-component-dev/SKILL.md)            | 实施顺序和跨包验证要求                    |

## 2. 当前状态

### 阶段总表

| 阶段   | 状态                           | 分支或交付                                                                                | 下一门槛                                      |
| ------ | ------------------------------ | ----------------------------------------------------------------------------------------- | --------------------------------------------- |
| 阶段 0 | 集成参考已整理，联合验证有缺项 | refactor/sender-core-state                                                                | 按各阶段重新拆分与验收                        |
| P1     | 独立验收通过，已合入上游       | refactor/sender-p1-core-rules，[PR #642](https://github.com/opentiny/tiny-robot/pull/642) | P2 基线已同步                                 |
| P2     | 上游基线已同步，待实施         | refactor/sender-p2-editor-core                                                            | 用户手动派发单个实现者                        |
| P3     | 待 P2                          | 结构化编辑与 Vue                                                                          | 模板事务、节点身份、有序序列化与结构化 CT/E2E |
| P4     | 待 P2，可与 P3 并行            | 共享样式与 Vue 布局                                                                       | 统一 DOM/CSS 契约，与 P3 联验                 |
| P5     | 待 P3、P4                      | React Sender                                                                              | 回调参数、StrictMode、SSR 与公开产物          |
| P6     | 待 P3、P4，可与 P5 并行        | Angular Sender                                                                            | 修正换行断言，验证 Zoneless、Forms 和公开产物 |
| P7     | 待 P5、P6                      | 注册、上传与附件                                                                          | 三端外部载荷和实例隔离                        |
| P8     | 待 P5、P6，可与 P7 并行        | 共享语音与三端接入                                                                        | 共享 handler 所有权、模板事务与卸载联验       |

### 分支与恢复信息

- 各机器通过 `git rev-parse --show-toplevel`、`git rev-parse --git-common-dir` 和 `git worktree list --porcelain` 查询实际仓库与工作树路径。
- `robot` 指向 `git@github.com:opentiny/tiny-robot.git`，`origin` 指向 `git@github.com:SonyLeo/tiny-robot.git`。
- 集成工作树目录名为 `tiny-robot-sender-core-state`，归档前 HEAD 为 `4ae24a894ce984477a60f2cc252924e138c42762`。阶段 0 集成提交为 `0a2d051d951b7b28cdde4f9c626e315fd526215b`。
- P1 工作树目录名为 `tiny-robot-sender-p1`，原基线为 `a940306456b7f61d1c0f52790b74b3705bb09e13`，实现提交为 `671d5827f36c27726e99c64b1813fcd5f58a6c67`。
- P1 于 `2026-12-29T09:03:33Z` 合入，上游合入提交及本次核对的 develop 均为 `3f73174af4418a19026f6cba8206ea90fb69af57`。GitHub 显示评审通过且 PR 已合并。
- P2 工作树目录名为 `tiny-robot-sender-p2`，分支为 `refactor/sender-p2-editor-core`，基线与 HEAD 均为 `3f73174af4418a19026f6cba8206ea90fb69af57`，已同步 P1 合入后的上游 develop，工作区干净、实现差异为空。
- 原 P1 提取参考为 `e3bf49080379c8365e75366b5b2a290b6cae1dbb`。原共享编辑器提交为 `92d6dd10ee68fdbc1af86a5502f7fb58cdab0c4d`，其 37 个改动路径同时包含 React、Angular 等后续范围。按路径与代码块提取 P2。

以上工作树均放在主仓库同级目录。换机器后按本机工作区选择路径，先查询现有分支和 worktree，再通过 `git worktree add <本机绝对路径> <分支>` 创建所需工作树并核对注册。文中仓库文件路径均相对其所属工作树根目录解析。集成参考通过 `origin/refactor/sender-core-state` 获取，其中文档也可通过 `git show origin/refactor/sender-core-state:<仓库内路径>` 读取。

本文件和已提交的 Spec、决策、实现可从远端恢复。原始完整日志保存在各 worktree 的 `.temp` 中，本文件持久保存命令、观测结果、失败记录、必要摘录及 GitHub CI 链接。完整本地日志另行备份的状态为待处理。

## 3. 当前交接 · P2

P2 开工基线已同步至 P1 合入后的上游 develop。实施前重新查询上游提交和实际工作区，记录实际 BASE。用户手动派发单个实现者，负责人随后独立复审完整差异与证据。

### P2 实施与验证提示词

你是 P2 的唯一实现者。只在下列工作树编码与验证，交付未提交差异及实际日志，由主负责人复审。

- Worktree 使用本机 `git worktree list --porcelain` 中对应分支的路径，目录名参考 `tiny-robot-sender-p2`。
- 分支：refactor/sender-p2-editor-core
- 当前基线与 HEAD 为 3f73174af4418a19026f6cba8206ea90fb69af57，已包含 P1 #642 合入结果。开工先重新检查实际状态，记录实际 BASE，再开始实现及验证。
- P2 基于最新 robot/develop，未来 PR 目标为上游 develop。上游后续变化时由负责人协调同步并复验。
- 保留用户已有编辑和注释。禁止自行 commit、push、merge、reset、rebase、删分支、创建 PR 或派发其他 Agent。

#### 开工资料

- 阅读 P2 worktree 的 AGENTS.md、.agents/skills/multi-framework-component-dev/SKILL.md、Sender 和 Sender Actions SPEC.md。按当前会话的技能目录定位 `vue-best-practices` 与 `tiny-robot-workflow` 并读取，跨机器恢复时以仓库 AGENTS.md、Spec、决策及本交接记录恢复实施约束。
- 集成分支 refactor/sender-core-state 为只读实现参考。读取其中 engineering/specs/sender-migration-plan.md 的 PR2 和验证矩阵、engineering/specs/sender-migration-progress.md，以及 engineering/decisions 的 DEC-0004、DEC-0006、DEC-0008。相关文档在 P2 基线缺失时从集成工作树或远端跟踪引用读取。
- 对照当前 P1 与集成分支 4ae24a894ce984477a60f2cc252924e138c42762。检查原提交 92d6dd10ee68fdbc1af86a5502f7fb58cdab0c4d 的路径清单与相关完整差异。该提交同时包含 React、Angular、Demo 和测试守卫改动，按行为筛选代码块，不整体 cherry-pick 或复制。

#### 实施范围

1. 在 packages/core/src/sender/editor/ 下抽取基础 Tiptap 扩展工厂、IME guard、纯文本粘贴归一化与插入。参考 extensions.ts、ime.ts、paste.ts、types.ts、index.ts。保留基础扩展顺序、自定义扩展追加顺序、Grapheme 计数，以及 IME 插件优先级和单实例清理。避免导出仅后续阶段需要的类型和能力。
2. Vue 在 packages/components/src/sender/composables/useEditor.ts 实际消费新子入口。extensions/ime.ts 可作为薄转发，或同步改 useSenderCore.ts、useKeyboardShortcuts.ts 的 import，避免双实现。Vue 负责 Editor 实例、响应式占位符、事件、外部值同步、销毁与待执行任务清理。保留 P1 的提交规则和 Vue 公开 Props、事件顺序、插槽、命令及类型。
3. 核对 packages/core/package.json、tsup.config.ts 的嵌套入口和必要依赖，按当前仓库版本对齐 Tiptap。核对 Vue package.json 依赖的实际使用，保留直接导入仍需要的依赖。只公开 @opentiny/tiny-robot-core/sender/editor，验证 ESM/CJS 及对应声明。现有 Core 根入口和 /sender 不引入 Tiptap、DOM 声明或框架运行时。沿用 P1 现有的无 DOM 与 Node16 编译、运行校验，给编辑器子入口单独加消费断言。
4. 允许修改对应 Sender Spec、Core 单测、Vue Sender CT 及 fixture、共享 browser E2E 与最小 Vue Demo 接线、入口验证脚本。仅当既有守卫需要识别新增共享用例时做定向更新。保留基线上游的 Mention、Suggestion、Template、附件、语音行为；P2 不迁移这些实现，不引入共享样式、React/Angular Sender、附件注册器、上传或语音改动。兼容已有模板字段内的粘贴，不迁移模板节点或序列化实现。

#### 行为验收

- IME 覆盖 view.composing、KeyboardEvent.isComposing、keyCode 229。组合 Enter 不触发提交，也不阻断输入法的原生行为。结束后下一次合法提交读取当前 Editor，且只触发一次。保留组合 Backspace、连续两次组合、插件销毁和多实例隔离。
- 组合期间外部值延迟，连续外部更新只取最新值，覆盖父组件回写、组合无新输入、空串和再次组合。同步使用 emitUpdate: false，等值同步保留选区，卸载清理待处理任务并防止访问已销毁实例。保留原有 Vue 的 composition 事件、计时和 watcher 接线，除行为修复所必需的改动。
- 纯文本粘贴覆盖 LF、CRLF、CR，单行模式把换行转为空格，多行保留连续、首尾空段落。保留空/无纯文本时的既有回退和模板块内文本换行及节点身份。按 #631 保留粘贴撤销边界、跨段落选区替换和撤销/重做后的选区。读取、复制、modelValue 回写和普通文本提交统一使用单个换行分隔段落，覆盖多行切单行。HTML 剪贴板内容不得抢占有纯文本时的既有优先级。
- 复用已有 CT 与公开入口场景。新增用例用语义定位或稳定 testid，避免内部样式类定位或跨包源码相对导入。确认 Vue 实际从新子路径加载，纯规则入口的运行时与声明仍可在无 DOM 环境消费。

#### 实际验证

1. 按仓库脚本安装和构建依赖。独立 worktree 使用自己的 node_modules，复用 pnpm store。若已安装但新增依赖，重新执行 pnpm install --no-frozen-lockfile --package-import-method=copy。先构建依赖链，再执行依赖 dist 的类型和消费验证。Vue 构建用 pnpm build，跑共享 E2E 前准备 Demo 产物。现有 Playwright 配置会启动三套 webServer，使用 --project=vue 仍须让配置所需服务可启动，核对 demo 产物、端口归属与测试是否实际执行。
2. 执行 pnpm -F @opentiny/tiny-robot-core test:coverage（全 Core，四项各至少 85%，并记录 editor 模块覆盖）、pnpm -F @opentiny/tiny-robot-core type-check、pnpm type-check、pnpm -F tiny-robot-test type-check:ct。
3. 执行 pnpm -F tiny-robot-test test:ct component/sender/SenderEditor.spec.ts component/sender/SenderKeyboard.spec.ts component/sender/SenderModelSync.spec.ts component/sender/SenderModeAndAutoSize.spec.ts component/sender/SenderIsolation.spec.ts --reporter=list。检查关联模板粘贴覆盖，按涉及范围追加 SenderTemplateBlock、SenderCore 与其他直接受影响的 CT。
4. 在 packages/test/multi-framework 增补或复用基于公开入口的 Sender editor、IME/sync、多行粘贴 E2E（可参考集成 sender-editor.e2e.spec.ts 的 SE-06/07）。使用 pnpm -F tiny-robot-test test:multi-framework --project=vue 加实际文件路径运行，记录用例数和跳过原因。P2 专属场景仅要求 Vue，保留已有跨框架项目对其他场景的覆盖。
5. 构建 tarball 校验脚本实际消费的包后执行 pnpm test:multi-framework:tarballs、pnpm test:release-scripts、pnpm test:package-install。涉及共享测试守卫时执行 pnpm test:multi-framework:guards。校验编辑器子入口的 ESM/CJS 运行时、声明与实际依赖解析，并独立校验 Core 根入口和 /sender 在无 DOM 的运行时与编译。按 AGENTS 判定视觉、文档构建及其他专项检查的适用性。
6. 执行 git status --short --untracked-files=all、git diff --check、git diff --cached --check、git diff --check <实际BASE>...HEAD。完整检视 git diff <base>、暂存差异及新增未跟踪文件。HEAD 仍等于基线时，提交间 diff 为空，单独统计实际改动并计入未跟踪文件。记录试验性服务身份并清理本任务拥有的临时服务。

#### 交付

在 P2 的 .temp/sender-p2 下保留实现后的逐命令日志及结果清单（命令、工作目录、真实退出码、文件数、通过/失败/跳过数、日志路径）。明确区分开工基线与实现结果。报告分支、worktree、基线、HEAD、索引状态、改动文件和行数、范围偏差、失败根因及复验条件、未验证项。所有缺项如实保留，不以 P1 或集成分支 CI 代替。将实现与证据交回主负责人独立复审。

## 4. 验收历史

### P1 · 2026-12-28 至 2026-12-29

#### 交付与复审

- Core 提取 Grapheme 计数、编辑器与外部内容有效性、长度限制、提交资格、动作状态。Vue Sender 和 Actions 实际调用规则，并保留响应式、Editor 读取、事件、清空及生命周期接线。
- 交付包含规则、公开出口、运行时依赖、两份 Spec、单测、CT 和 tarball 消费检查，最终为 19 文件、+500 / −80。早期未提交快照为 +496 / −80，后续包含测试定位调整。
- 负责人完整审查交付差异与文件快照，独立复跑 Core coverage、Core/Vue 类型、SenderCore 与 SenderActions CT、tarball 和受影响源码 eslint，完成范围、行为、类型与消费检查，结论为 P1 独立验收通过。
- SenderActions 新增用例曾依赖私有样式类定位。后续改为稳定 testid 与独立状态断言，定向 CT 16/16 及 CT 类型检查通过，调整后提交至 P1 PR。

#### 实际命令与观测

以下为实施与复审期间的归档结果。普通命令在 P1 仓库根目录运行，特别标明的 Playwright 命令在 packages/test 运行。测试列为文件数及通过/失败/跳过，非测试命令按退出码记录。

| 命令                                                                                                                                     | 实际结果                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `pnpm build`                                                                                                                             | 退出 0                                                                                       |
| `pnpm -F @opentiny/tiny-robot-react -F @opentiny/tiny-robot-angular -F demo-vue -F demo-react -F demo-angular build`                     | 退出 0                                                                                       |
| `pnpm -F @opentiny/tiny-robot-core test:coverage`                                                                                        | 退出 0，13 文件，148/0/0                                                                     |
| `pnpm -F @opentiny/tiny-robot-core type-check`                                                                                           | 退出 0                                                                                       |
| `pnpm type-check`                                                                                                                        | 退出 0                                                                                       |
| `pnpm -F tiny-robot-test type-check:ct`                                                                                                  | 退出 0                                                                                       |
| `pnpm -F tiny-robot-test test:ct component/sender --reporter=list --workers=4`                                                           | 退出 0，21 文件，349/0/0                                                                     |
| `pnpm -F tiny-robot-test test:ct component/sender/SenderCore.spec.ts component/sender/SenderActions.spec.ts --reporter=list --workers=2` | 独立复跑退出 0，2 文件，40/0/0                                                               |
| `pnpm -F tiny-robot-test test:ct component/sender/SenderActions.spec.ts --reporter=list --workers=2`                                     | 定位调整后退出 0，1 文件，16/0/0                                                             |
| `pnpm test:multi-framework:guards`                                                                                                       | 退出 0，1 文件，5/0/0                                                                        |
| `pnpm test:release-scripts`                                                                                                              | 退出 0，5 文件，32/0/0                                                                       |
| `pnpm test:package-install`                                                                                                              | 退出 0，npm/pnpm 安装验证                                                                    |
| `pnpm test:multi-framework:tarballs`                                                                                                     | 实施与独立复跑均退出 0，Core 根入口与 sender 子入口、ESM/CJS、Node16 声明、无 DOM 及框架隔离 |
| `git diff --check`、`git diff --cached --check`、`git diff --check a940306456b7f61d1c0f52790b74b3705bb09e13...HEAD`                      | 退出 0，未提交阶段的提交间差异为空，另行审查工作区及新增文件                                 |

共享 Vue E2E 实际命令如下，退出 0，5 文件、13 通过、0 失败、0 跳过。

```sh
pnpm exec playwright test -c playwright-multi-framework.config.ts --project=vue multi-framework/sender.e2e.spec.ts multi-framework/submit-button.e2e.spec.ts multi-framework/clear-button.e2e.spec.ts multi-framework/word-counter.e2e.spec.ts multi-framework/default-action-buttons.e2e.spec.ts --reporter=list
```

应用冒烟最终复验命令如下，退出 0，3 文件、4 通过、0 失败、0 跳过。

```sh
pnpm exec playwright test src/sender/specs/smoke/basic-submit.spec.ts src/sender/specs/smoke/ime-submit.spec.ts src/sender/specs/smoke/attachments-submit.spec.ts --reporter=list --workers=1
```

覆盖率原始摘要如下，sender/rules.ts 四项均为 100%。

```text
Statements   : 97.66% (1589/1627)
Branches     : 92.45% (1312/1419)
Functions    : 98.67% (297/301)
Lines        : 98.96% (1428/1443)
```

#### 失败记录与证据

- 应用 E2E 首轮 workers=2 时为 0 通过、4 失败，退出 1。第二轮 workers=1、timeout=90000 时为 3 通过、1 失败，退出 1。CT 结束后使用正常超时串行复验 4/4 通过。早期超时根因尚未确定，原始失败日志保留。
- Prettier 原始复审退出 1，定位为 Windows core.autocrlf=true 产生的 CRLF。对 19 个文件仅在内存中归一化 LF 后，内容格式检查通过。
- 本地原始证据位于 P1 的 `.temp/sender-p1/validation.json`、`snapshot.json`、`core-coverage.log`、`ct.log`、`vue-e2e.log`、`app-e2e*.log`、`locator-adjustment/validation.json`。归档时重新读取结果清单、关键日志摘要与定位调整记录。
- P1 PR 中保留中文行为边界与公开验证说明。本地环境、工作树和协作角色信息保存在本进度记录中。
- 已查询 P1 PR 的 GitHub 检查，build、verify、docs、组件两个分片、应用及跨框架 E2E 汇总、Docker 视觉、预览发布、Continuous Releases 均成功，合并后 cleanup 成功。[PR #642](https://github.com/opentiny/tiny-robot/pull/642) · [CI 运行记录](https://github.com/opentiny/tiny-robot/actions/runs/52477627323)

### P2 开工基线 · 2026-12-29

以 P1 实现提交 671d582 为起点，通过 git worktree add 创建同级 worktree，注册检查通过。以下检查均在 P2 源码实施前执行。

| 命令                                                                                                                                                                                 | 实际结果                                | 本地日志                             |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- | ------------------------------------ |
| `pnpm install --no-frozen-lockfile --package-import-method=copy`                                                                                                                     | 退出 0                                  | .temp/sender-p2/baseline-install.log |
| `pnpm -r --filter '@opentiny/tiny-robot...' build`                                                                                                                                   | 退出 0                                  | .temp/sender-p2/baseline-build.log   |
| `pnpm -F tiny-robot-test test:ct component/sender/SenderEditor.spec.ts component/sender/SenderKeyboard.spec.ts component/sender/SenderModelSync.spec.ts --reporter=list --workers=2` | 退出 0，3 文件，60 通过、0 失败、0 跳过 | .temp/sender-p2/baseline-ct.log      |
| `git diff --check` 与 `git diff --check 671d5827f36c27726e99c64b1813fcd5f58a6c67...HEAD`                                                                                             | 退出 0                                  | 开工工具执行记录                     |

必要日志摘录为 `60 passed (1.7m)`。构建生成的 defaults.css 曾出现仅换行状态变化，核对工作区过滤后 blob、索引与 HEAD 一致后恢复，最终工作区干净。

随后执行 `git fetch robot develop` 和 `git rebase --onto robot/develop 671d5827f36c27726e99c64b1813fcd5f58a6c67`，均退出 0，P2 HEAD 更新为 3f73174af4418a19026f6cba8206ea90fb69af57。迁移前后 tree 均为 b6cb0357cc22157a3f3eca17868661e884e13800，文件内容完全相同。本次检查工作区干净、相对 robot/develop 的差异为空、两个 diff --check 通过，并核对 worktree 注册。测试沿用上述旧 SHA 的开工记录，本次迁移后的测试执行数为 0。

当前 P2 待完成实现、实现后的 Core coverage/type-check、Vue/CT 类型、受影响 CT、Vue E2E、发布安装和 tarball 检查，以及完整差异独立复审，验证证据绑定实际实现与基线。

### 阶段 0 集成参考 · 2026-12-28

集成提交 0a2d051d9 将 f14cfcb06 与 a94030645 整合。以下为旧阶段记录归档，来源与缺项保留。

| 检查                        | 观测结果与来源                                                                                                         |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Core coverage               | 记录为 18 文件、255/255，语句 92.83%、分支 86.63%、函数 94.23%、行 94.16%，替代旧记录的分支 84.36%                     |
| React/Angular 依赖链构建    | 记录为通过，命令为 `pnpm -r --filter "@opentiny/tiny-robot-react..." --filter "@opentiny/tiny-robot-angular..." build` |
| Vue/Core/React/Angular 类型 | 阶段 0 复跑记录为通过                                                                                                  |
| Vue CT                      | 历史日志 239/239，其中 Sender 185、Attachments 54，原命令和运行 SHA 待核对                                             |
| React                       | 15 文件、66/66，旧日志两项失败复跑未复现                                                                               |
| Angular                     | 25/26，构建后单独复跑仍有 1 项失败                                                                                     |
| Styles、guards              | 阶段 0 记录为通过                                                                                                      |
| Tarball                     | 交接报告记为通过，当轮复审未复跑，原始证据待补                                                                         |
| 三端联合及视觉              | 完整套件待执行，阶段 0 环境未发现 Docker                                                                               |

阶段 0 旧日志路径为集成 worktree 的 `.temp/sender-stage0/`。归档时保留的长期待办如下。

- PR3 联验 #632 的模板零宽字符修复、节点身份和事务 metadata，PR8 复验转写会话对此事务的识别。
- PR5 核对集成 React Sender 纯文本回调只传 text 与 SE-12 两参数要求的差异，结合类型、调用方与测试确定实现。
- PR6 核对集成 Angular 测试以默认 editor.getText() 产生双换行期望、实际提交单换行的差异，用明确期望复验快捷键、读取、回写和提交，随后运行全套及共享 E2E。
- P3+P4、P5+P6、P7+P8 分别完成联合验收，最终以同一上游基线核对累计差异与集成参考实现。

规模参考为原 51830ce82..f14cfcb06 的 137 文件、+10,762 / −3,815，整合后 a94030645...0a2d051d9 的 139 文件、+10,390 / −3,678。使用了不同基线，拆分后的实际规模以各阶段 diff 为准。

### 进度归档 · 2026-12-29

本次将本地阶段记录和当前提示词汇总到本文件，更新 P1 合入信息与 P2 开工条件，并在规格目录索引增加入口。工作树按分支在本机查询，仓库内文档使用相对路径，个人技能通过当前会话定位。归档前核对分支、远端、P1 PR、上游 SHA、P2 工作区及历史验证结果。原始本地资料继续保留。

文档检查包括 Markdown 格式、相对链接、完整暂存差异与 git diff --check。engineering 文档按目录说明独立于 VitePress，本次验证范围为文档内容与链接。实现验证沿用上述明确标注日期、阶段和提交的历史结果。
