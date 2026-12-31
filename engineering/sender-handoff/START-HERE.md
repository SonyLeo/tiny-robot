# TinyRobot Sender 多框架迁移 · 新机器主 Agent 启动提示词

你接手 TinyRobot Sender 三端迁移，负责恢复现场、核查实际差异、独立复审与验收、记录长期进度。由用户手动派发单个实现者。不要自行派发 Agent。新会话没有历史上下文，本提示词可单独使用。记录以 2026-12-31 的 Git 和 GitHub 快照为起点，先复核实时状态。

**本次先做什么**　先查 Tiptap 及 P4 是否有后续提交或 PR。在最新包含 P3 的 develop 上核对 Tiptap 的必要增量，准备独立验证候选并复验。P4 随后按同基线迁移和修复。用户只要求复审时仅在隔离工作树试算与测试，不动正式分支。需要实现者时，按下文对应范围只给一份可直接派发的完整提示词。收到实现交付后独立核对源码和日志。若用户明确指派你直接实现某项，完成该项本地修复及验证，不同时开展其他阶段实现。

## 一、约束与资料

- robot 对应 [opentiny/tiny-robot](https://github.com/opentiny/tiny-robot)，origin 对应 [SonyLeo/tiny-robot](https://github.com/SonyLeo/tiny-robot)。PR 目标统一为上游 develop。每个任务使用主仓库同级、Git 注册的独立工作树。独立安装依赖，允许复用 pnpm store。禁止共享 node_modules、复制仓库或嵌套 worktree。
- 未获本轮明确授权，不执行 commit、push、rebase、merge、reset、stash、删除分支或工作树、创建或修改 PR、回复或关闭线程。原机器已有提交不构成新授权。保留源工作树、已有修改、代码注释和正式索引。只读查询 GitHub 不输出凭证，不读取个人敏感配置。
- 新机器应已有主仓库。先查 Git common dir、仓库身份、根目录和 worktree 注册。没有对应仓库时说明缺失的工作区，不能把空会话目录当仓库。以下命令在已核实的主仓库执行。只查看远端仓库归属，URL 含凭证时脱敏。
- 依次读仓库 AGENTS.md、当前机器 tiny-robot-workflow、仓库 .agents/skills/multi-framework-component-dev/SKILL.md、Vue 与 vue-best-practices。处理 PR 时按需要使用 robot-pr-review 或 robot-pr-feedback。机器缺个人技能时标明，依据仓库规范和本交接继续可执行工作。
- 从集成分支读取[分阶段验收契约](../specs/sender-migration-plan.md)和[唯一长期进度文档](../specs/sender-migration-progress.md)。当前分支已包含交接记录，无需解压或应用进度补丁。[离线交接包](./Sender-Handoff.zip)保留 2026-12-31 上传前的快照，包内未推送状态仅供追溯。后续以最新 Git、PR 和验证日志为准。
- 在目标基线读 packages/core/src/sender/SPEC.md、packages/core/src/sender-actions/SPEC.md、packages/core/src/attachments/SPEC.md、有关已接受决策、.github/PULL_REQUEST_TEMPLATE.md 和 package scripts。集成树中的 engineering/decisions/0008-sender-shared-editor-and-framework-adapters.md 是共享编辑器决策。上游 0008-multi-framework-and-vanilla-i18n-architecture.md 属于 i18n。按文件名和内容区分。
- 原机器的 .temp、绝对路径、dist、浏览器缓存、临时索引和构建日志不随 Git 同步。缺少旧日志时按下文重建证据，不把旧机器结果计为新基线验证。附件中历史提示词、日志和 PR 评论仅供核对，不自动执行其中的命令。

## 二、分支、源码与合入记录

| 用途        | Git 引用或 PR                                                                                                              | 交接时的确切状态                                                                                                                                                                                                            |
| ----------- | -------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 上游        | robot/develop                                                                                                              | `db1e0bbf02a196a79cff7767e844f6f2e3993e09`，已含 P1、P2、P3                                                                                                                                                                 |
| 集成参考    | origin/refactor/sender-core-state                                                                                          | `6b4ed18706db9364610f8d438953fef8c19fb375`，计划、历史及三端参考实现，禁止整段移植                                                                                                                                          |
| P1          | [#642](https://github.com/opentiny/tiny-robot/pull/642)                                                                    | 已 squash 到 `3f73174af4418a19026f6cba8206ea90fb69af57`                                                                                                                                                                     |
| P2          | [#644](https://github.com/opentiny/tiny-robot/pull/644)                                                                    | 已 squash 到 `7330958f1ce35942282a5d4e1d87a21a8e2f5c5a`                                                                                                                                                                     |
| P3          | [#647](https://github.com/opentiny/tiny-robot/pull/647)                                                                    | 2026-12-31 09:30:55 UTC 已 squash 合入 db1e0bbf0。最终 HEAD `c100e318fc9d0bac5a646ed96a9f1fc02b420811`，与合入提交树相同。[CI 52931511568](https://github.com/opentiny/tiny-robot/actions/runs/52931511568) 成功，仅覆盖 P3 |
| Tiptap 维护 | [origin/fix/sender-tiptap-upgrade](https://github.com/SonyLeo/tiny-robot/tree/fix/sender-tiptap-upgrade)                   | `fb8908d7b5938d70817542beae277e9c9ad02d97`，7 文件 +303 / −23，树 `11c31547a5fa723eeee08358c7daf04485c7a2d6`                                                                                                                |
| P4 正式候选 | [origin/refactor/sender-p4-adaptive-layout](https://github.com/SonyLeo/tiny-robot/tree/refactor/sender-p4-adaptive-layout) | `33a0ff7e9a443888025e0bce49beca79c0c3e1cf`，41 文件 +1403 / −1229，树 `03db4abb7a7bb5a284210d0801730dadff3f6b0c`                                                                                                            |
| 旧 P4       | origin/refactor/sender-p4-shared-styles                                                                                    | 远端 `1d6b18510`，旧布局，禁止作为本轮开发起点                                                                                                                                                                              |
| 版本参考    | [#487](https://github.com/opentiny/tiny-robot/pull/487)                                                                    | release/v1.0.x 草稿，`bf0fd01ff`，只参考升级与监听清理，不搬 release 历史                                                                                                                                                   |

P4 与 Tiptap 两个候选均已推送，同以 `53d32b2a7290becc03179c525af37556abeeef5e` 为父提交，均早于 #647，交接时未查到对应上游 PR。P3 原同名远端分支已不在 origin 枚举中，使用上游 squash 提交。不要重放 P1–P3。PR 已合入、独立复验、跨阶段联合验收分别记录。

## 三、新机器恢复

```sh
git rev-parse --show-toplevel
git rev-parse --path-format=absolute --git-common-dir
git remote
git worktree list --porcelain
git status --short --branch
git branch -vv
git diff --stat
git diff --cached --stat
git ls-remote --heads robot refs/heads/develop
git ls-remote --heads origin refs/heads/refactor/sender-core-state refs/heads/refactor/sender-p4-adaptive-layout refs/heads/fix/sender-tiptap-upgrade
git fetch --no-tags robot refs/heads/develop:refs/remotes/robot/develop
git fetch --no-tags origin refs/heads/refactor/sender-core-state:refs/remotes/origin/refactor/sender-core-state refs/heads/refactor/sender-p4-adaptive-layout:refs/remotes/origin/refactor/sender-p4-adaptive-layout refs/heads/fix/sender-tiptap-upgrade:refs/remotes/origin/fix/sender-tiptap-upgrade
git show origin/refactor/sender-core-state:engineering/specs/sender-migration-plan.md
git show origin/refactor/sender-core-state:engineering/specs/sender-migration-progress.md
git show origin/refactor/sender-core-state:engineering/decisions/0008-sender-shared-editor-and-framework-adapters.md
git merge-base robot/develop origin/fix/sender-tiptap-upgrade
git merge-base robot/develop origin/refactor/sender-p4-adaptive-layout
git diff --stat robot/develop...origin/fix/sender-tiptap-upgrade
git diff --stat robot/develop...origin/refactor/sender-p4-adaptive-layout
```

若引用已删除或推进，按 PR 的合入提交、最新远端和实际 merge-base 重算。分开 fetch 仍存在的引用。工作树存在则先确认注册、分支归属和差异。创建前在干净入口执行 git status --short。以下尖括号均用 Git 定位的真实绝对路径或完整 SHA 替换，不照抄占位符。只恢复当前需要的工作树。

```sh
git worktree add --track -b refactor/sender-core-state <同级集成目录> origin/refactor/sender-core-state
git worktree add --track -b fix/sender-tiptap-upgrade <同级升级目录> origin/fix/sender-tiptap-upgrade
git worktree add --track -b refactor/sender-p4-adaptive-layout <同级P4目录> origin/refactor/sender-p4-adaptive-layout
git worktree add --detach <同级临时验收目录> <核实后的develop完整SHA>
git worktree list --porcelain
```

已有本地分支且未挂载时使用 `git worktree add <同级绝对路径> <本地分支>`。当前候选若仍在旧基线，正式分支保持原状。先用互相独立的 detached 工作树分别承载新基线对照、升级候选、P4 候选、联合候选。禁止在旧 HEAD 上叠加整份 develop 或自行改写历史。正式分支迁移需单独授权。若远端已经包含新上游，按实际状态省略已完成的迁移。

## 四、第一项交付 · Tiptap 独立复验

**旧基线浏览器结果**　截至 2026-12-31 09:58:19 UTC，C 最后一项共享 E2E 已退出 0。A 定向 CT 171/15/0、Sender 全量 409/5/0，失败均属于生命周期用例。B 仅升级后，同一生命周期组 0/15/0。C 单跑生命周期 15/0/0，定向 CT 186/0/0，Sender 414/0/0，Chat 249/0/0，应用 E2E 14/0/0，共享 E2E 159/0/0。A、C 的共享 E2E 各含 Vue Sender 1 文件 8 项。重复运行和子集计数不累加。 完整命令、退出码与日志索引见[进度文档](../specs/sender-migration-progress.md)第 4 节的 Tiptap A/B/C 验证矩阵。以上为交付方旧基线日志，新基线五文件试算还没有运行测试。

这是 P2 的后续维护。目标为 Sender 编辑器 Tiptap 3.17.1 → 3.30.5。保持 12 个不同包、21 处精确声明和原依赖分类。Core 9 处、Vue 8 个运行时及 2 个可选依赖、Test 2 个开发依赖。不改 TinyRobot 自身版本，不提前增加 React 或 Angular 依赖。

先对照 `git diff 53d32b2a7 fb8908d7b`。P3 已在 Vue TemplateBlock 中用 storage.stop/onDestroy 清理实例监听，在 Core 的 editor/structured/template/commands.ts 中保护延迟聚焦并重新获取节点。不要恢复已迁走的 Vue commands.ts，不重复添加监听或聚焦。以下五个路径是本次新基线的起始增量，须根据实时差异核实。

```text
packages/core/package.json
packages/components/package.json
packages/test/package.json
packages/test/component/sender/SenderTemplateLifecycle.spec.ts
packages/test/component/sender/fixtures/SenderTemplateLifecycle.fixture.vue
```

在干净的临时升级工作树用 `git diff --binary --full-index --output=<补丁绝对路径> 53d32b2a7 fb8908d7b -- <上述五个路径>` 导出，先 git apply --check 再 git apply。避免 PowerShell 文本重定向改变补丁编码。在 db1e0bbf0 上临时索引试算得到 5 文件 +291 / −21，树 `cf5405fed6cd569cc2c42611b2df7f09e6ab9db1`。该树只证明可应用。新机器从提交重建，不依赖临时树对象。基线或提交变化时重算，禁止覆盖上游同名新增测试。

1. 在相同 develop SHA 上建立 A 原依赖对照与 B 仅依赖升级对照，双方使用同一份测试。C 为升级加实际需要的兼容修复。若 P3 已消除缺陷，B 与 C 生产源码可以相同。不要删除修复制造失败。保留原机器旧基线 A/B/C 的区别。
2. 同一模板 Ref 打开下拉、卸载、空窗期更新、重建、替换数组与嵌套 options，至少三轮。双实例中一端销毁，另一端仍仅应用一次。验证已销毁 Editor 的命令和聚焦访问为零，追加事务合法，body、appendTo、浮动宿主、ShadowRoot 无残留菜单或抢焦点。
3. 复核键盘与 IME 229、受控空串与主动清空、等值回写、粘贴与撤销、混合模板、重复和缺省 ID、删除打开节点、字段边界、emoji、零宽补位及事务 metadata。对照 #647 检查重复 Mention 删除和历史隔离。提交须断言真实参数个数、顺序、正文、结构化数组和值。
4. 旧基线 A、C 都观察到禁用后已打开的 Mention/Suggestion 仍可写入。分别打开菜单后原地切换 disabled，再用鼠标及键盘选择，检查模型和文档 JSON。另测显式 appendTo 指向 [data-tr-floating-overlay-host] 时菜单中心命中 footer，宿主 pointer-events 为 none。与真实 Chat 默认浮动挂载分开验证。若共性问题仍在，按行为或布局归属单独报告，不自动归为升级回归。
5. 用本轮构建的 tarball 闭包在干净 npm 和 pnpm 项目中实装 packages/cli/templates/chat。核对严格 peer、实际物理解析、类型、构建及 Chromium 输入、模板填充、选择、撤销、卸载重建和提交。检查 Core 和 PM 无真实重复加载，Chat → Vue → Core 路径均为本轮制品。保留可选菜单，关闭自动 peer 安装验证 Core 根及 /sender 无 DOM、无 Tiptap 加载，/sender/editor 的 ESM、CJS 和声明正常。核对 #487 两条已知公告的公开修复范围与安装树，不能沿用历史审计数。

## 五、第二项交付 · P4 同基线迁移及修复

在另一个新基线临时工作树审阅 `git diff 53d32b2a7 33a0ff7e9`，只提取 P4 的 41 文件差异。P3 的最终 HEAD 和上游 squash 源码树均为 `bc7fec642ad72ce981d6bca9419bed5627f1996e`。与 P4 重叠 13 个文件，三方应用实测有以下 6 个冲突。用独立临时索引试算，按代码块整合，不接受整文件覆盖。

```text
packages/components/src/sender/extensions/mention/components/mention-list.vue
packages/components/src/sender/extensions/mention/extension.ts
packages/components/src/sender/extensions/mention/plugin.ts
packages/components/src/sender/extensions/suggestion/extension.ts
packages/components/src/sender/extensions/template/select/template-select-view.vue
packages/test/component/sender/SenderTemplateSelect.spec.ts
```

保留 P3 Core 接线、节点身份、选中状态、禁用及销毁保护、键盘与测试。叠加 P4 共享根类、Less 迁移、Floating UI 尺寸约束、NodeView 定位与增量测试。自动应用的 Suggestion 插件、两份 NodeView、Spec、fixture 和打包脚本也要人工复查。保留统一 SenderAdaptiveLayout、input-prefix 实例与高度、content 插槽、滚动和自动切换。

原有 5 个窄屏 CT 仅覆盖首次打开的宽度。用正式 CT 先复现以下三项，保留失败前后几何和点击证据。

- **高，末项不可点。** Sender 顶距约 90px，12 个长选项，后接 TAIL。375×260 视口挂 body，另测 375×812 视口中 340×260、左上角绝对定位且 overflow:hidden 的 appendTo。菜单 y=135–455，滚到底后末项 y=412–449，无法命中。按最终放置侧 availableHeight 限高，保留 320px 上限、边距、flip 和内部滚动。验证末项中心真实命中、鼠标及键盘可选和 v11TAIL 提交。
- **中，宿主独立缩放。** 375px 视口固定，左侧 x=0 的宿主在菜单打开时从 340px 缩到 160px 再恢复。现状仍占 x=8–332，期望 x=8–332 → 8–152 → 8–332。只修改容器，不派发模拟窗口 resize。按需观察实际裁剪宿主尺寸，覆盖高度变化、多实例、重复开关及卸载清理。
- **中，选中长标签后图标被裁。** 使用 long-select 及前后正文。375px 下编辑区宽 335px，触发器约 1770px。限制触发器含边距的总宽度，允许文本收缩省略且保留箭头。验证短标签、长标签、重选、连续节点、两种尺寸、单行多行自动切换、亮暗与插槽，不改原值、零宽字符、选区和结构化提交。

重点文件为 Vue template/select/template-select-view.vue、packages/styles/src/components/sender.less、SenderTemplateSelect.spec.ts 及 fixtures/SenderExtensions.fixture.vue。独立 CSS 先 tokens.css 再 sender.css，全量 index.css 先 token 后规则。检查 Vue Sender 与 Actions 引入同一共享子入口，Vue dist/style.css 可消费，代表性规则不重复。保留 body fixed、自定义 absolute、浮动宿主与主题继承、8px 水平边距及 popupWidth。

## 六、验证矩阵与联合验收

按当前 packageManager 和实际 scripts 核对命令。每个工作树独立准备依赖，按顺序构建再跑消费测试。Windows 可在安装命令追加 --package-import-method=copy。用匹配版本的 Chromium。避免多个工作树同时占用 CT 3100、应用及 Demo 服务端口。每轮独立输出目录，结束仅关闭自己启动的服务。

```sh
pnpm install --no-frozen-lockfile
pnpm -F tiny-robot-test exec playwright install chromium
pnpm build:multi-framework
pnpm -F @opentiny/tiny-robot-styles build
pnpm -F @opentiny/tiny-robot-styles test
pnpm -F @opentiny/tiny-robot-core type-check
pnpm type-check
pnpm -F tiny-robot-test type-check:ct
pnpm -F @opentiny/tiny-robot-chat type-check
pnpm -F @opentiny/tiny-robot-chat test
pnpm -F @opentiny/tiny-robot-cli test
pnpm -F tiny-robot-test test:ct SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list
pnpm -F tiny-robot-test test:ct SenderTemplateBlock SenderTemplateSelect SenderIsolation SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list
pnpm -F tiny-robot-test test:ct SenderTemplateSelect FloatingSenderOverlay SenderSlots SenderIsolation --workers=2 --reporter=list
pnpm -F tiny-robot-test test:ct component/sender --workers=4 --reporter=list
pnpm -F tiny-robot-test test:ct component/chat --workers=2 --reporter=list
pnpm -F tiny-robot-test test:e2e src/sender/specs --workers=1 --reporter=list
pnpm -F tiny-robot-test test:multi-framework multi-framework/sender.e2e.spec.ts multi-framework/sender-structured.e2e.spec.ts --project=vue --workers=1 --reporter=list
pnpm test:multi-framework
pnpm test:release-scripts
pnpm test:package-install
pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'
```

- 按阶段选择适用项。生命周期新增用例只在引入该测试的候选执行。升级与联合验收包含 Chat、CLI 和 npm/pnpm 真实消费。P4 覆盖 Styles、Vue、CT、共享及应用 E2E、公开包、视觉。聚合脚本已实际执行且有分项日志时无需重复。中断后补足未运行项。核实 guards、Core coverage 四项均 ≥85%、Styles、React/Angular 单测、tarball 和共享 E2E。当前其他组件用例不能当作 React/Angular Sender 覆盖。
- 公开 Vue 包专项验证用独立 Playwright CT 配置、模板、缓存、端口。参考 packages/test/playwright-ct.config.ts 和 playwright/index.ts，去掉指向组件源码和源码 CSS 的 alias 与模板导入，消费构建后的公开 JS 和 dist/style.css，核实解析到 dist。覆盖原 5 个窄屏用例和本轮新增场景。禁止强制点击、固定等待掩盖时序、降低断言或修改正式视觉阈值和 mask。14 张 PNG、action-states 亮暗两项 pendingBaseline 以实时仓库为准。Docker 缺失时保留阻塞证据，只有对应提交的 Linux AMD64 CI 才可补验。
- Tiptap 独立验收后，在同一上游上组合未合入的 Tiptap 与 P4 增量。已经合入的阶段只沿用 develop。P3 已含于上游，不再应用 #647。联合候选与正式分支分开记录，分别核对相对上游及两个独立候选的差异。运行完整跨框架构建和测试、两份 Vue Sender 共享 E2E、CT、应用、正式视觉和真实安装消费。重点验证重复/缺省 ID、删除打开节点、受控空串、宿主清空、IME、混合模板、亮暗窄屏、浮层定位及多实例卸载。
- 任何源码、基线或依赖变化后重跑受影响项。所有必需项有证据并通过、P3 后续修复经主 Agent 核实、P4 与 Tiptap 各自验收及新版联合验收完成后，再判断 P5/P6 准入。当前暂不准入。

## 七、后续实施路线

集成分支 `0a2d051d9` 及早期 `e3bf49080`、`92d6dd10e`、`3e543c86b`、`f14cfcb06` 仅用于追查设计和行为。即使旧提交不可达，也可以从 origin/refactor/sender-core-state 按路径查看整合结果。严禁整体搬运旧实现。

| 阶段                | 范围与关键验收                                                                                                                                                                                 |
| ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P5 React            | packages/react/src/sender/。StrictMode 双挂载、最新回调、受控/非受控、原生 NodeView、无 DOM SSR，核实纯文本与结构化 onSubmit 的真实参数个数。参考实现纯文本只传 text 的旧偏差须按 SE-12 核对。 |
| P6 Angular          | packages/angular/src/sender/。Zoneless、Signals、Forms/CVA、追加事务同步、字符串 submit 与 structuredSubmit、APF strictTemplates。复核历史双换行断言，按实际公开单换行规则测试。               |
| P5+P6               | 两端可并行，使用已验收 Core、Styles、Tiptap 版本。公开包 Demo、三端同场景 E2E、tarball 零 Vue 运行时隔离。不得提前带入附件或语音实现。                                                         |
| P7 注册、上传与附件 | P5/P6 完成后推进。参考 packages/core/src/sender/content/registry.ts。实例内顺序、同名独立注销、仅附件提交、第三参数、预览下载和上传取消。                                                      |
| P8 语音             | 可与 P7 并行。依据 [#632](https://github.com/opentiny/tiny-robot/pull/632) 的 a94030645 与实际测试，验证共享 handler 所有权、停止尾段、快速重启、迟到回调、模板补位事务和卸载清理。            |
| 最终                | P7+P8 联验共用动作区、附件与语音混合提交。按同一上游核对累计差异与集成参考，说明所有舍弃或新增行为。                                                                                           |

## 八、交付方式

各实现工作树在 .temp/ 下分目录保存 review.md、validation.md、原始日志、增量补丁、累计补丁、PR 草稿。用独立临时索引包含未跟踪文件，记录完整树 SHA、相对基线增删量并验证补丁可应用。不把工作区改动当成 HEAD 已包含。执行 git status --short --branch、git diff --check、git diff --cached --check、git diff --check <BASE>...HEAD，并检查完整候选差异。定向检查实际修改文件的格式和 lint。

每条命令记录实际基线与候选、工作目录、退出码、文件数、通过/失败/跳过、覆盖率、日志位置、失败根因及复验条件。区分交付方日志、主 Agent 独立复验、试算、GitHub CI。旧机器历史结果见集成分支进度文档的验收历史。每项发现含严重性、相对路径和行号、复现、期望、实际与最小修复建议。

唯一长期记录是集成分支 engineering/specs/sender-migration-progress.md。由主 Agent 保留既有编辑并增量更新，历史提示词不作为当前状态。PR 草稿正文中文、标题英文 Conventional Commits，不写本地路径、环境版本或协作角色。交付时简述已完成项、阻塞、证据入口及下一阶段是否准入。
