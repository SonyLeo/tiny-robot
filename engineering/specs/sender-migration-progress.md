# Sender 迁移进度与交接

更新于 2026-12-31。维护分支为 `refactor/sender-core-state`，远端为 SonyLeo/tiny-robot 的同名分支。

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

| 阶段        | 状态                                           | 分支或交付                                                                                                          | 下一门槛                                      |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| 阶段 0      | 集成参考已整理，联合验证有缺项                 | refactor/sender-core-state                                                                                          | 按各阶段重新拆分与验收                        |
| P1          | 独立验收通过，已合入上游                       | refactor/sender-p1-core-rules，[PR #642](https://github.com/opentiny/tiny-robot/pull/642)                           | P2 基线已同步                                 |
| P2          | 已 squash 合入 `7330958f1`                     | refactor/sender-p2-editor-core，[PR #644](https://github.com/opentiny/tiny-robot/pull/644)                          | P3、P4 均已包含 P2                            |
| P3          | 已 squash 合入 `db1e0bbf0`                     | [PR #647](https://github.com/opentiny/tiny-robot/pull/647)，最终 HEAD `c100e318f`                                   | 新版本上复核结构化行为及联合验收              |
| P4          | 已推送 `33a0ff7e9`，待复验                     | [refactor/sender-p4-adaptive-layout](https://github.com/SonyLeo/tiny-robot/tree/refactor/sender-p4-adaptive-layout) | 迁移 P3 基线、修裁剪、补视觉及联验            |
| Tiptap 维护 | 已推送 `fb8908d7b`，待复验                     | [fix/sender-tiptap-upgrade](https://github.com/SonyLeo/tiny-robot/tree/fix/sender-tiptap-upgrade)                   | 提取五文件增量，重跑新基线完整矩阵            |
| P5          | 待 P3、P4、Tiptap 维护及联合验收               | React Sender                                                                                                        | 回调参数、StrictMode、SSR 与公开产物          |
| P6          | 待 P3、P4、Tiptap 维护及联合验收，可与 P5 并行 | Angular Sender                                                                                                      | 修正换行断言，验证 Zoneless、Forms 和公开产物 |
| P7          | 待 P5、P6                                      | 注册、上传与附件                                                                                                    | 三端外部载荷和实例隔离                        |
| P8          | 待 P5、P6，可与 P7 并行                        | 共享语音与三端接入                                                                                                  | 共享 handler 所有权、模板事务与卸载联验       |

### 分支与恢复信息

- 各机器通过 `git rev-parse --show-toplevel`、`git rev-parse --git-common-dir` 和 `git worktree list --porcelain` 查询实际仓库与工作树路径。
- `robot` 指向 `git@github.com:opentiny/tiny-robot.git`，`origin` 指向 `git@github.com:SonyLeo/tiny-robot.git`。
- 集成工作树目录名为 `tiny-robot-sender-core-state`，归档前 HEAD 为 `4ae24a894ce984477a60f2cc252924e138c42762`。阶段 0 集成提交为 `0a2d051d951b7b28cdde4f9c626e315fd526215b`。
- P1 工作树目录名为 `tiny-robot-sender-p1`，原基线为 `a940306456b7f61d1c0f52790b74b3705bb09e13`，实现提交为 `671d5827f36c27726e99c64b1813fcd5f58a6c67`。
- P1 于 `2026-12-29T09:03:33Z` 合入，合入提交为 `3f73174af4418a19026f6cba8206ea90fb69af57`。
- P2 工作树目录名为 `tiny-robot-sender-p2`，分支为 `refactor/sender-p2-editor-core`，基线为 P1 合入提交。PR #644 最终 HEAD 为 `a488d74995ee5471ba836a7d984b53f96c0b7e4b`，合入提交为 `7330958f1ce35942282a5d4e1d87a21a8e2f5c5a`。
- P3 [#647](https://github.com/opentiny/tiny-robot/pull/647) 于 `2026-12-31T09:30:55Z` 获批后 squash 合入 `db1e0bbf02a196a79cff7767e844f6f2e3993e09`，即本轮 `robot/develop`。最终 HEAD `c100e318fc9d0bac5a646ed96a9f1fc02b420811` 与合入提交的源码树均为 `bc7fec642ad72ce981d6bca9419bed5627f1996e`。[CI 52931511568](https://github.com/opentiny/tiny-robot/actions/runs/52931511568) 对应最终 HEAD，含正式视觉，已成功。原分支 `refactor/sender-p3-structured-editor` 已不在 origin 的实时分支列表中。直接从 develop 取 P3，不重放旧提交。
- P4 使用 `origin/refactor/sender-p4-adaptive-layout` 的 `33a0ff7e9a443888025e0bce49beca79c0c3e1cf`，源码树 `03db4abb7a7bb5a284210d0801730dadff3f6b0c` 与最近独立复验一致。旧分支 `refactor/sender-p4-shared-styles` 的远端 `1d6b18510` 仅作历史参考。
- Tiptap 使用 `origin/fix/sender-tiptap-upgrade` 的 `fb8908d7b5938d70817542beae277e9c9ad02d97`，源码树 `11c31547a5fa723eeee08358c7daf04485c7a2d6` 与交付快照一致。两个候选同以 `53d32b2a7290becc03179c525af37556abeeef5e` 为父提交，均早于 #647。核对时本地、跟踪引用与远端同名分支一致，工作树干净，均未查到对应上游 PR。
- 原 P1 提取参考为 `e3bf49080379c8365e75366b5b2a290b6cae1dbb`。原共享编辑器提交为 `92d6dd10ee68fdbc1af86a5502f7fb58cdab0c4d`，其 37 个改动路径同时包含 React、Angular 等后续范围。按路径与代码块提取 P2。

以上工作树均放在主仓库同级目录。换机器后按本机工作区选择路径，先查询现有分支和 worktree，再通过 `git worktree add <本机绝对路径> <分支>` 创建所需工作树并核对注册。文中仓库文件路径均相对其所属工作树根目录解析。集成参考通过 `origin/refactor/sender-core-state` 获取，其中文档也可通过 `git show origin/refactor/sender-core-state:<仓库内路径>` 读取。

已提交的 Spec、决策、实现和进度可从远端恢复。新机器可直接读取[启动提示词](../sender-handoff/START-HERE.md)。[离线交接包](../sender-handoff/Sender-Handoff.zip)保留 2026-12-31 上传前的快照，当前分支已含进度增量，无需重复应用包内补丁。原始完整日志保存在各 worktree 的 `.temp` 中，本文件持久保存命令、观测结果、失败记录、必要摘录及 GitHub CI 链接。完整本地日志另行备份的状态为待处理。

## 3. 当前交接 · Tiptap 维护与 P3+P4 联合验收

P1–P3 已合入。P4 的首次打开宽度已修复，短容器末项不可点、宿主独立缩放后仍用旧宽度和长标签选中后箭头被裁剪仍待修复。P4 和 Tiptap 均已推送，尚缺包含 P3 的新版独立和联合验收。P5/P6 暂不准入。共享编辑器依据集成分支的 `0008-sender-shared-editor-and-framework-adapters.md`，上游同号文件为 i18n 决策。

### 新机器执行顺序

1. 用 Git 定位主仓库、common dir、各工作树与分支，核对 robot、origin 后重新查询 develop、两个候选及 PR。正式分支尚未迁移时，从干净入口建立独立的同级 detached 工作树做新基线试算。每个工作树独立安装依赖。未经本轮授权不得重写提交、推送、创建 PR 或处理评审线程。由用户手动派发单个实现者，主负责人核对实际差异与证据。
2. 从包含 #647 的同一上游分别提取 Tiptap 与 P4 增量。Tiptap 先核对三份清单和两个新增测试文件，P4 在保留 P3 行为的前提下处理六处冲突与三项裁剪遗留。两项可独立复验。正式分支尚在旧基线，试算结果和正式提交必须分开记录。
3. Tiptap 独立验收后，在同一版本上重建联合候选。上游已含 P3，只附加尚未合入的增量。复验两份 Vue Sender 共享 E2E、完整 CT、应用、跨框架构建和测试、真实安装消费及 Linux AMD64 正式视觉。P3 后续修复复核、P4 与 Tiptap 独立验收及联合验收全部完成后，P5/P6 才可并行。P7/P8 等待 P5/P6。
4. 旧机器的原始日志和临时索引不在 Git 内。以下验收历史保留逐项证据摘要。旧提示词里的未提交状态、临时工作树、旧分支和合入顺序均为历史信息，不能据此重做已合入阶段。

### Tiptap 版本维护验证 · 2026-12-31

本步骤属于 P2 后续独立维护。`fb8908d7b` 相对 `53d32b2a7` 为 7 文件、+303 / −23，包含三份清单、两处生命周期兼容改动、`SenderTemplateLifecycle.spec.ts` 与 `fixtures/SenderTemplateLifecycle.fixture.vue`。未包含 vanilla/theme/defaults.css 或其他无关改动。旧基线验证详见第 4 节「Tiptap 远端交付与 A/B/C 验证矩阵」。

- [#487](https://github.com/opentiny/tiny-robot/pull/487) 仍为面向 release/v1.0.x 的草稿。其 `bf0fd01ff` 将 Vue 的 12 项 Tiptap 依赖从 3.17.1 升至 3.30.5 并停止旧模板监听。在 develop 的 `53d32b2a7` 上，需一起处理 packages/core、packages/components、packages/test 的 package.json，分别有 9、10、2 处声明，共 12 个不同的包。以 3.30.5 为对照候选，落地前复核维护版本及 peer 要求。P5/P6 提取集成参考时同步更新 React 和 Angular 的旧版本。
- #647 已先合入。保留 Vue `extensions/template/block/extension.ts` 的 `storage.stop/onDestroy` 和 Core `editor/structured/template/commands.ts` 的 `isDestroyed` 及重新取节点逻辑，不恢复旧 Vue commands.ts。只取 `packages/{core,components,test}/package.json` 和两份新增生命周期测试，临时索引在 `db1e0bbf0` 上应用并检查成功，5 文件、+291 / −21，树 `cf5405fed6cd569cc2c42611b2df7f09e6ab9db1`。这是试算，尚未运行该树。
- 同一源码分别跑旧版与候选版的 Core、Vue、Sender CT、共享及应用 E2E、正式视觉和发布包消费。使用干净 Chat 消费项目核对 npm 与 pnpm 实装解析、类型、构建、浏览器交互及已知公告修复状态。#487 的 release CI 和历史审计仅作对照。没有新版联合证据前不据此放行。

### Sender Tiptap 升级与验证提示词（开工原文，已归档）

以下内容用于追溯原始测试要求。分支与 SHA、是否合入、交付增量以本节上方的新机器执行顺序和第 4 节最新验收记录为准。

````markdown
# TinyRobot Sender · Tiptap 升级与兼容性验证

你是本轮唯一执行者。请完成依赖升级、必要的最小兼容修复、回归测试和可复核交付。直接执行到本地可评审状态。不要派发子任务。所有交付说明使用中文。

## 1. 目标、版本与权限

本任务归入 P2 共享编辑器基础的后续维护，独立面向 `opentiny/tiny-robot:develop`，建议分支 `fix/sender-tiptap-upgrade`。目标是使 Core、Vue、测试工具和实际 Chat 消费端使用一致的 Tiptap 版本，验证 Sender 公开行为与生命周期。P3 负责结构化编辑，P4 负责布局和样式，升级后的统一版本供两阶段最终联验及 P5/P6 复用。

- 以 [#487](https://github.com/opentiny/tiny-robot/pull/487) 的 **3.17.1 → 3.30.5** 为本次明确的升级对照。同步核对该版本是否仍可用、各包 peer 范围、上游发布说明和已知公告的修复范围。保持精确版本。不能静默改用 latest、版本范围或其他主版本。若目标已被上游替代、撤回或无法满足已知修复要求，保留证据，避免降级或宣称已修复，继续能独立完成的验证，并只给一个建议版本及依据。
- 不改 TinyRobot 自身发布版本，不向 npm 发布。不要把 #487 的 release 分支历史、P3、P4 或集成分支整段搬到升级分支。禁止无关依赖升级、全局 overrides、绕过 peer 校验、批量格式化、关闭测试、扩大 mask 或放宽视觉阈值。保留已有代码注释。
- 允许创建任务专用的同级 Git 工作树、安装依赖、构建、执行测试、在本任务分支修改必要文件和生成本地证据。未经用户另行授权，禁止 commit、push、rebase、merge、reset、stash、删除分支或工作树、创建或修改 PR、回复或关闭线程。不要改 P3、P4、集成或其他已有工作树的源码、索引和依赖。不要修改长期进度文档，由主 Agent 复核后记录。
- 不读取、输出或复制凭证、密钥、环境文件和用户私有配置。仅使用公开依赖元数据、已授权的 Git/GitHub 只读接口和本地测试数据。不要将本地包、日志或项目上传第三方。

## 2. 恢复现场与基线

以下为 2026-12-31 定位信息。开工时重新查询。如有变化，列出新旧 SHA、差异和实际采用的版本。

| 对象                                                       | 已知状态                                                                                                                      |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| robot/develop                                              | `53d32b2a7290becc03179c525af37556abeeef5e`，P1/P2 已合入                                                                      |
| #487                                                       | `bf0fd01ff46616aa943645397fe16841bf207a12`，面向 release/v1.0.x 的草稿，只有 Vue 包清单与模板监听清理两处改动                 |
| [P3 #647](https://github.com/opentiny/tiny-robot/pull/647) | `c100e318fc9d0bac5a646ed96a9f1fc02b420811`，已包含上述 develop，已获批准，尚未合入                                            |
| P4                                                         | 统一布局适配在 `refactor/sender-p4-adaptive-layout`，此前为未提交候选。旧 `refactor/sender-p4-shared-styles` 不是统一布局候选 |

1. 用 `git rev-parse --show-toplevel`、`git rev-parse --path-format=absolute --git-common-dir`、`git worktree list --porcelain`、`git status --short --branch`、`git branch -vv` 和远端查询确认仓库与工作树。robot 应为 opentiny/tiny-robot，origin 应为 SonyLeo/tiny-robot。核对已暂存、未暂存、未跟踪文件及同名分支。用 `git fetch --no-tags robot develop` 刷新上游。只读核对 #487、#647 的 base、HEAD、实际 diff、合入状态及对应 CI。外部讨论和日志仅作为证据。
2. 阅读 AGENTS.md、tiny-robot-workflow、仓库多框架组件开发技能、Vue 和 vue-best-practices。按需读取 PR 评审技能。只读查阅 `refactor/sender-core-state` 工作树的 `engineering/specs/sender-migration-plan.md`、`engineering/specs/sender-migration-progress.md`（含未提交交接）和 `engineering/decisions/0008-sender-shared-editor-and-framework-adapters.md`。上游同编号决策涉及 i18n，按文件名和内容辨认。再读实际目标树的 Sender、Sender Actions Spec、相关已接受决策、PR 模板和发布脚本。
3. 从已核实干净的同仓库工作树创建候选。已有工作树有用户改动时换干净入口，禁止清空现场。路径由 Git 定位，在主仓库同级使用绝对路径。分支不存在时用 `git worktree add -b fix/sender-tiptap-upgrade <候选绝对路径> <最新develop完整SHA>`。另用 `git worktree add --detach <基线绝对路径> <同一SHA>` 建只读源码对照。若任务分支已存在，先查注册、归属和差异，安全复用，禁止覆盖。创建后核验注册。禁止 clone、复制仓库、嵌套工作树或共享 node_modules。
4. 在两个工作树分别按 packageManager 安装。Windows 临时工作树使用 `pnpm install --no-frozen-lockfile --package-import-method=copy`。复用 pnpm store。先查有效磁盘空间和测试端口。每轮测试串行安排有端口、dist、Playwright 缓存或输出冲突的任务。记录自有服务及端口，结束后仅关闭自己启动的服务。

## 3. 改动边界与迁移顺序

先从所有受版本控制的包清单、构建 external、公开 exports、测试 fixture、Demo、CLI 模板和发布脚本枚举实际 Tiptap 引用，输出升级前清单。当前 develop 共 12 个不同的包、21 处声明。

| 路径                                               | 本轮核对项                                                                                                |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `packages/core/package.json:165–173`               | 9 个运行时依赖，含 core、pm、extensions、document、paragraph、text、history、placeholder、character-count |
| `packages/components/package.json:115–122,144–145` | 8 个运行时依赖及 bubble-menu、floating-menu 两个可选依赖，含 vue-3                                        |
| `packages/test/package.json:40–41`                 | pm、vue-3 两个开发依赖                                                                                    |

- 保持原有 dependencies、optionalDependencies、devDependencies 分类。逐项核对目标版本确实存在。不能把 placeholder、character-count 重新塞回 Vue 包。只更新仓库按规范实际跟踪的锁文件。临时锁文件留在本地证据中，排查非目标传递依赖漂移。
- 同时核对 `@tiptap/core`、`@tiptap/pm`、`@tiptap/vue-3`、扩展包的精确 peer 要求。当前 develop 尚未接入 React/Angular Sender，禁止提前加入适配器或依赖。交付时提醒 P5 的 core/pm/react、P6 的 core/pm 使用统一版本，不能照搬集成参考中的旧声明。若实际 develop 已含这些依赖，按实际消费范围同步检查。
- 允许修改已确认受升级影响的编辑器初始化、模板监听、延迟回调、命令与类型接线及对应测试。保持公开 props、slots、事件顺序、实际参数个数、类型、子路径及无 DOM 边界。发现上游既有缺陷单独记录，只有升级导致的回归和 #487 生命周期问题进入本次修复。禁止顺手重构 P3、改 P4 样式、改语音业务或引入无关依赖。

## 4. 必须复现的生命周期问题

#487 记录了新版 Tiptap 销毁后清空命令管理器，旧模板监听仍会调用已销毁 Editor，影响新实例填充。本轮必须有能区分旧监听是否真正释放的自动化测试。

- 若 develop 尚无 P3，检查 `packages/components/src/sender/extensions/template/block/extension.ts` 的 onCreate/watch 和 `packages/components/src/sender/extensions/template/commands.ts` 的 focusFirstTemplate。借鉴 #487，按 Editor 实例保存清理函数并在销毁时停止监听，确保待执行聚焦不访问已销毁实例。保留 Ref 深度监听、即时初始化和普通数组的现有语义。
- 若 P3 已合入，核对 Vue TemplateBlock 的 storage.stop/onDestroy，以及 `packages/core/src/sender/editor/structured/template/commands.ts` 的 isDestroyed 防护。已有等效实现时只补缺失测试和实际回归修复。若本次先合入，明确交付 P3 后续整合时要保留哪一份清理逻辑，禁止重复监听、重复聚焦。
- 在 Sender CT 中以同一个模板 Ref 挂载 A，打开 Select，卸载 A，在无实例期间修改 Ref，用该 Ref 重建 B，再替换数组并深改选项。至少重复三轮。另测 A、B 同时挂载，销毁其中一个后另一实例继续接收正确更新。测试应区分单次 Ref 更新与 Tiptap 合法的追加事务。
- 覆盖模板更新后立刻销毁、待聚焦回调尚未执行、卸载时菜单打开、自定义 appendTo、body、浮动宿主及 ShadowRoot。检查旧监听/命令调用为零、无 pageerror 和未处理异常、无残留浮层或焦点抢夺，新实例每轮只应用一次目标模板，聚焦、选择、提交可用。不能仅断言页面没抛错。
- 优先复用 SenderTemplateBlock、SenderTemplateSelect、SenderIsolation 和已有 fixture。在未修复候选先跑新增用例，保存失败证据。若上游已有修复导致首次就通过，记录原因，不删除有效修复制造失败。保留可重复执行的正式回归用例。

## 5. 对照设计与行为验收

| 组别 | 源码和依赖                                    | 验证用途                                 |
| ---- | --------------------------------------------- | ---------------------------------------- |
| A    | 同一 develop SHA，原依赖 3.17.1               | 旧版对照，记录原失败和跳过               |
| B    | 同一 SHA，只升依赖到 3.30.5，未做产品代码修复 | 定向复现生命周期问题和判断升级引入的差异 |
| C    | 同一 SHA，新依赖加必要兼容修复与正式回归测试  | 最终交付与完整验证                       |

候选工作树先执行 B，保留差异快照和日志，再进入 C。A 与 B 对照使用同一份探针或等价的测试补丁，不改 A 的生产源码。B 无需另建第三份重复工作树。若没有必要的源码修复，说明 B、C 的差别。固定浏览器、平台、安装方式和运行参数。不得将不同基线、旧 dist、旧 CI 或跳过项计作新版验证。

重点逐项验收：

1. 输入和模型。默认 text、显式 html、换行归一、连续空段、选区复制、单行转多行、受控空串回写、宿主主动清空及 undefined、外部更新静默、输入法组合期间 Enter、keyCode 229、组合结束后最新值、卸载取消待同步任务。
2. 模板与历史。字段内多行粘贴、选区替换、节点 ID、撤销重做、模板块和下拉的插入删除、重复与缺省 ID、删除打开节点、零宽补位 metadata、模板 Ref 动态更新。合成粘贴前同步核对 DOM 和 ProseMirror 选区，禁止用固定 sleep 掩盖时序问题。
3. Mention 与 Suggestion。候选动态刷新、Esc 后被动更新、Tab/Enter 优先级、选中后不误提交、重复 Mention 删除、字段边界、emoji 完整性、禁用后打开的菜单不再写入。对照 #647 已修复但 develop 尚未包含的行为，分类记录，禁止重复搬运整套修复。
4. 提交。分别从键盘、公开 submit 方法和按钮提交，核对正文、结构化数组顺序、选中 value、Mention 标签、空串、零宽字符及真实参数个数。无外部载荷为两参，有载荷才带第三参数。验证仅附件提交和已存在的语音转写、模板补位事务、卸载清理路径。
5. 布局。单行、多行、自动高度、input-prefix 实例持久化、公开 content 插槽、窄屏亮暗、加载和禁用。记录实际浮层根的 bounding box、宿主、主题和裁剪情况。区分现有窄屏问题与升级后的新增变化。

## 6. 实际命令矩阵

先读取当前 package scripts 和 Playwright projects。以下按已查到的 develop 编写。A、C 跑相同完整矩阵，B 至少完成构建、类型、关键 CT 和依赖解析。已由聚合命令实际覆盖且有分项日志的命令无需重复。若聚合脚本中途失败，单独补跑未执行的可独立项。

```sh
pnpm build:multi-framework
pnpm -F @opentiny/tiny-robot-core type-check
pnpm type-check
pnpm -F tiny-robot-test type-check:ct
pnpm -F @opentiny/tiny-robot-chat type-check
pnpm -F @opentiny/tiny-robot-chat test
pnpm -F @opentiny/tiny-robot-cli test
pnpm -F tiny-robot-test test:ct SenderTemplateBlock SenderTemplateSelect SenderIsolation --workers=1 --repeat-each=3 --reporter=list
pnpm -F tiny-robot-test test:ct component/sender --workers=4 --reporter=list
pnpm -F tiny-robot-test test:ct component/chat --workers=2 --reporter=list
pnpm -F tiny-robot-test test:e2e src/sender/specs --workers=1 --reporter=list
pnpm test:multi-framework
pnpm test:release-scripts
pnpm test:package-install
pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'
```

- 新增回归若未被定向过滤命中，显式加入对应 spec。每次运行使用独立输出目录。核对实际收集的测试文件和项目，禁止空跑。失败项先定位再复跑定向及所影响的完整矩阵，保留首次失败与重跑日志。
- 当前 `pnpm test:multi-framework` 包含 guards、Styles、Core test:coverage、React/Angular 单测、tarball 和共享 E2E。单列 Core 覆盖率与 Vue Sender 文件数、通过/失败/跳过。已知 develop 只有 `sender.e2e.spec.ts`。P3 合入后还须跑 `sender-structured.e2e.spec.ts`。未合入时记录结构化共享 E2E 待联合复验，不得将未注册场景标为通过。现有 React、Angular 的其他组件检查不得算作 Sender 覆盖。
- 对涉及的 Vue 正式视觉使用固定 Linux AMD64 环境，核对 PNG、pendingBaseline、容差和 mask。没有 Docker 时保留准确错误、退出码和待复验项，继续其他验证。只能用对应候选提交的正式 CI 补齐。禁止更新基线、扩大 mask、降低阈值。#487 的历史 macOS 失败用例 TC-BS-01、TC-DL-07 仅作线索，在当前代码中按真实场景映射。
- 对所有实际修改文件做定向格式和 lint 检查，明示文件列表，避免误扫生成目录。不要直接运行会批量修复的全仓脚本。

## 7. 发布包与真实 Chat 消费端

1. A、C 分别使用同一发布准备流程。阅读 `scripts/prepare-publish-packages.js`、`scripts/test-package-install.js`、`scripts/verify-multi-framework-tarballs.mjs`，在隔离临时目录准备本地 tarball。保留包名、版本、文件名和校验值。禁止改正式包版本、发布或依赖旧的 npm 同名制品。
2. 以 `packages/cli/templates/chat` 生成干净的消费项目，A、C 各建 npm 和 pnpm 两个独立安装目录。正确替换模板占位符，使用同轮本地构建的 Vue、Chat、Kit、SVGs 及其 Core、Styles 等本地依赖闭包。核实安装来源、最终锁文件和解析路径，避免 workspace 链接、残留 node_modules 或注册表同版本替代本地包。
3. 工作区与消费端核对全部 `@tiptap/*` 的声明及实际版本。保留 `npm ls --all`、`npm explain @tiptap/core`、`pnpm list --depth Infinity`、`pnpm why @tiptap/core` 的相关脱敏摘录。检查 core、pm、扩展与 Vue 适配器的 peer、可选菜单及实际解析路径，确认没有 3.17.1 残留、混装、重复插件 key 或类型冲突。区分 pnpm peer 上下文与真实重复加载，必要时从各消费者入口分别解析依赖并用真实编辑器验证。
4. 在各消费项目运行对应的 `npm run type-check`、`npm run build` 或 `pnpm type-check`、`pnpm build`。用 Chromium 从构建产物验证真实 Chat 输入、粘贴、撤销重做、模板填充、下拉选择、卸载重建和提交。模板默认页面没覆盖的行为，用临时消费 fixture 从公开包导入补验，禁止引用仓库 src 或以源码 alias 替代发布包。
5. 复核 #487 已列出的 [GHSA-j95f-988m-3j2f](https://github.com/advisories/GHSA-j95f-988m-3j2f) 和 [GHSA-cp6q-959q-f8rh](https://github.com/advisories/GHSA-cp6q-959q-f8rh) 的公开受影响版本与修复范围，用安装树证明受影响的 Tiptap 版本已退出 Chat → Vue 和 Vue → Core 两条路径。仅做已知依赖修复核验。区分公开公告、当次解析证据和 #487 历史结果。不得把旧审计数字照搬成本次结论，不把其他依赖问题并入本 PR。
6. 核对 Core 根入口与 /sender 在无 DOM、无 Tiptap 加载条件下可消费，/sender/editor 的 ESM、CJS 和类型入口正常，Core、React、Angular 现有隔离检查保持零 Vue 运行时依赖。若测试脚本只验证文件存在，补充实际 import、require 或消费端编译证据。

## 8. 交付与通过条件

在升级工作树 `.temp/sender-tiptap-upgrade/` 保存以下材料，长期记录仅用仓库相对路径。不得写入用户其他工作树。

- `review.md` 记录基线、当前 HEAD、实际候选源码快照、变更理由、旧版与新版差异、与 #487/#647 的关系、每项发现的严重性、文件行号、复现步骤、预期与实际、修复及剩余阻塞。
- `validation.md` 与原始日志按 A/B/C 分组，逐条记录工作树、基线和候选标识、实际命令、退出码、文件数、通过/失败/跳过、覆盖率、日志位置及复验条件。构建无计数填不适用，工具缺失填未执行。区分本地执行、交付方历史及 GitHub CI。
- `dependencies.md` 列出所有 Tiptap 直接声明、实际解析版本、peer、可选依赖、tarball 来源、消费端对照和已知公告修复结论。
- `implementation.patch` 从实际基线导出完整补丁，包含新增测试和 fixture。使用临时索引或等价方式生成可复核树 SHA，不污染正式索引，验证补丁可应用。检查 `git status --short --branch`、`git diff --check`、`git diff --cached --check`、`git diff --check <BASE>...HEAD` 以及含未跟踪新增文件的完整候选差异。不能将未提交修改记为 HEAD 已包含。
- `pr-draft.md` 按仓库模板准备中文正文和英文 Conventional Commits 标题，例如 `fix(sender): align Tiptap dependencies and clean up template listeners`。说明行为边界、版本对照、测试命令、已知缺项和对应 CI。不要写本机路径、环境版本或协作角色，不实际创建 PR。
- 交付前重新核对上游与 #647 是否推进。说明升级先合入和 P3 先合入时各自需保留的最小增量。合入后由主 Agent 按同一上游重新组装 P3+P4，复验完整跨框架矩阵、Vue 正式视觉和安装消费。本任务不自行修改阶段门槛或宣布 P5/P6 放行。主 Agent 将依据迁移计划的 Sender Tiptap 版本维护验证步骤，把本任务验收结果纳入 P3+P4 联合验收，只有 Tiptap 维护、P3、P4 分别通过独立验收，且 P3+P4 在同一已验收版本上通过联合验收后，才可启动 P5/P6。

最终只返回实际分支、基线、目标版本、改动摘要、阻塞问题及证据入口。明确哪些已验证、哪些待验证。任何必需检查失败或未执行时不得宣称全部通过。保留工作树与证据供独立复审。
````

### P3 开工交接原文（已归档）

2026-12-29。主负责人已创建并核对 P3 工作树。待单个实现者开工，尚无 P3 源码差异或测试结果。

### P3 实施与验证提示词

你负责 P3「结构化编辑 + Vue」的实现和定向验证。在本机通过 `git worktree list --porcelain` 定位 `refactor/sender-p3-structured-editor` 对应的同级工作树（目录名 `tiny-robot-sender-p3`）。开工基线为 P2 [PR #644](https://github.com/opentiny/tiny-robot/pull/644) 的 `a488d74995ee5471ba836a7d984b53f96c0b7e4b`。核对实际分支、HEAD、Git common dir、工作区及 P2 最新状态。P2 有新提交或已合入时，报告基线差异，由主负责人协调迁移。保留用户编辑和已有注释，交付未提交差异。禁止自行提交、推送、合并、重置、rebase、删除分支、开 PR 或派发其他 Agent。

#### 开工与提取

- 阅读 P3 工作树的 `AGENTS.md`、Sender 和 Sender Actions Spec、PR 模板、相关 package scripts，以及 TinyRobot workflow、多框架组件开发和 Vue 最佳实践技能。通过集成工作树或集成分支读取迁移计划的 PR3、验证矩阵及 DEC-0004、DEC-0006、DEC-0008。以当前 P2 Vue 行为和 Spec 为准。
- 对照原结构化提交 `3e543c86bed72886ba46996bfab9fd909e7170e9` 的改动路径和相关完整差异，以及 `refactor/sender-core-state` 上的整合实现。重点检查 `packages/core/src/sender/editor/structured/`、Vue Sender 的 `extensions/{mention,suggestion,template}/`、`extensions/utils/`、`composables/useSenderCore.ts`、`useEditor.ts`、`useKeyboardShortcuts.ts`、`index.ts` 和 `index.type.ts`。原提交和集成分支都含后续阶段改动，按行为提取所需代码块，禁止整体 cherry-pick 或覆盖文件。单独对照 #632 在 `a94030645` 中的模板补位事务和 metadata。
- 在 P3 工作树独立安装依赖，复用 pnpm store。Windows 可用 `pnpm install --no-frozen-lockfile --package-import-method=copy`。先构建 Vue 依赖链 `pnpm -r --filter '@opentiny/tiny-robot...' build`，跑最小结构化基线 CT，至少覆盖 SenderMentionTemplate、SenderSuggestion、SenderTemplateBlock、SenderTemplateSelect。记录精确命令与结果再改源码，已有失败单独记录。

#### 实施范围

1. 将 Mention、Suggestion、Template 的 schema、命令、插件状态、键盘规则和有序序列化移入 `packages/core/src/sender/editor/structured/`，通过现有 `@opentiny/tiny-robot-core/sender/editor` 暴露实际需要的能力。共享 PluginKey，状态按 Editor 隔离。Core 不引入 Vue、React、Angular 或平台浮层实现。
2. Vue 实际消费共享实现，保留 Editor 创建、销毁、受控模型与事件、Vue NodeView、候选和选择浮层、定位及响应式配置。保持现有 DOM、类名及样式契约。保留 Vue 根入口既有扩展工厂、函数、类型及命令增强，核对 `packages/test/component/sender/index.type.test.ts`。移除重复实现和无消费方的转发，仅为现有公开契约保留必要转发。
3. 保留 P1 提交规则、P2 受控模型与 IME/粘贴接线。保留 `packages/core/src/sender/editor/public.d.ts` 与 tsup 声明入口对 undo/redo/characterCount 的引用、`@tiptap/extensions@3.17.1` 运行依赖和实际 tarball 安装探针。新增结构化命令按实际依赖补足声明导出。Core 根入口和 `/sender` 仍可无 DOM、无 Tiptap 地编译和运行。
4. 允许最小 Sender Spec、Core 测试、Vue CT/type fixture、公开入口 E2E/最小 Vue Demo 和产物验证更新。P4 负责共享样式和布局，P5/P6 负责 React/Angular Sender，P7/P8 负责注册器、附件、上传及语音。P3 仅保留 #632 模板事务标记及其兼容契约。不得带入转写观察器、共享样式或后续阶段实现。

#### 行为验收

- **Mention**。触发字符、按 label/value 不区分大小写过滤、动态候选、方向键、Enter/Tab 选择、Escape 关闭、替换触发区间与追加空格、相邻退格恢复触发字符。仅 Mention 可提交，标签不计入限长。宿主撤销 modelValue 时仍清空仅含 Mention 的文档且不触发重复输入事件。
- **Suggestion**。覆盖过滤和高亮、激活键、选择及回调参数、Tab 补全、关闭后相同查询不立即重开。浮层接管按键时优先于 Sender 提交，关闭后恢复提交快捷键。组合输入期间保持 P2 guard。
- **Template**。按给定顺序插入 block/select，覆盖输入、前后边界、方向键、Enter/Tab、Backspace/Delete、粘贴选择区与撤销/重做、动态选项、关闭或卸载下拉。普通数组模板仍由宿主显式调用 `editor.commands.setTemplateData(items)`，Vue Ref 模式继续自动同步。覆盖字段内换行及 #631 粘贴撤销边界，确认字段文本和节点 ID。对 block/select 补位分别断言实际文档、节点 ID 和 `TEMPLATE_ZERO_WIDTH_REPAIR` metadata，保持 #632 的标记语义。
- **提交和序列化**。鼠标、键盘和程序化提交从当前 Editor 重新取样，正文和结构化数据来自同一文档快照。覆盖普通文本的既有参数、Mention-only、模板混用、跨段落/空段、有序输出、相邻文本合并、零宽字符去除、内部 ID 不泄漏。Mention 输出标签与关联 value，block 输出实际正文，select 输出选中 value。保留 Mention-only 模式的首尾空白规则及正文换行语义，断言 Vue submit 实际参数。
- **隔离与兼容**。覆盖多个 Sender 同时存在、浮层置顶/窄视口、销毁打开浮层的实例、剩余实例可编辑和提交、动态选项不串实例。新增测试与 Demo 使用公开包入口、语义定位或稳定 testid，保留已有行为和公开类型断言。

#### 实际验证

1. 完成后重建消费依赖。执行 `pnpm -F @opentiny/tiny-robot-core test:coverage`（四项各至少 85%，记录结构化模块明细）、Core `type-check`、根目录 `pnpm type-check`、`pnpm -F tiny-robot-test type-check:ct`。L1 覆盖共享命令、插件、键盘和序列化，以真实 Editor/事务断言覆盖补位和键盘优先级。
2. 运行 `pnpm -F tiny-robot-test test:ct component/sender --reporter=list`，覆盖完整结构化 CT 及受影响的 Sender 回归。重点查阅 SenderMention、SenderMentionTemplate、SenderSuggestion、SenderTemplateBlock、SenderTemplateBlockDeletion、SenderTemplateSelect、SenderUtilities、SenderKeyboard、SenderEditor、SenderModelSync、SenderIsolation、FloatingSenderOverlay 与 SenderCore 的结果。
3. 从当前 `packages/test/multi-framework/sender.e2e.spec.ts` 和集成 `sender-structured.e2e.spec.ts` 提取公开入口行为，至少跑 Vue 的混合节点提交、候选优先级和卸载隔离。使用 `pnpm -F tiny-robot-test test:multi-framework --project=vue <实际路径>`，确保配置需要的三端 Demo 服务可启动。P3 实际运行目标为 Vue，将仅支持 Vue 的用例按已有配置约束项目归属，保留已有三端场景。运行 `pnpm test:multi-framework:guards`。
4. 构建校验脚本消费的包后执行 `pnpm test:multi-framework:tarballs`、`pnpm test:package-install`、`pnpm test:release-scripts`。验证实际 tarball 的 ESM/CJS、Node16 声明和关闭 peer 自动安装后的依赖解析。分别验证 Core 根和 `/sender` 的无 DOM、无 Tiptap 消费，及 `/sender/editor` 的 P2 命令增强、新结构化命令与 Vue 公开调用。按 AGENTS 记录视觉、文档或其他专项检查的适用性。任何 DOM/样式契约偏差须交回主负责人，禁止放宽视觉阈值或更新正式基线。
5. 执行 `git diff --check <实际BASE>...HEAD`、`git diff --cached --check`、`git diff --check`。同时完整检查 `git diff <实际BASE>`、暂存区、新增文件及 `git status --short --untracked-files=all`。提交区间在未提交实现时为空，统计实际实现时包含新增未跟踪文件。停止本任务启动的临时服务并保留日志。

#### 交付

在 P3 工作树的 `.temp/sender-p3/` 保留逐命令日志和结果清单。交付实际分支、worktree、BASE、HEAD、索引状态、改动文件和增删行、范围偏差，以及每条命令的工作目录、退出码、文件数、通过/失败/跳过数、日志路径。区分开工基线和实现验证，标注未执行项、失败根因、影响、修复与复验条件。按共享逻辑、Vue 接线和必要修复组织差异说明，交回主负责人独立复审。P3 的测试与复审通过后记录验收结论，P5/P6 还依赖 P4 及联合验证。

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

### P2 实现复审 · 2026-12-29

复审的暂存树为 `ea20462c565862f9facf11a267cbde98e0940cea`。`git diff --cached --stat` 相对基线显示 20 文件、+450 / −126。范围为基础扩展工厂、IME、粘贴、Vue 接线、`sender/editor` 出口和相关验证。结构化扩展、样式、React/Angular Sender、附件和语音实现未进入该差异。

日志位于 P2 工作树的 `.temp/sender-p2/main-review/`。下表为本轮实际复跑。涉及测试计数的条目均为 0 失败、0 跳过。

| 命令                                                                                                                                                                                          | 结果                                                                                                 | 日志                                        |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `pnpm -F @opentiny/tiny-robot-core test:coverage`                                                                                                                                             | 退出 0，14 文件、153 通过，语句 97.71%、分支 92.61%、函数 98.71%、行 98.98%                          | core-coverage.log                           |
| Core、Vue、CT 的 `type-check`                                                                                                                                                                 | 均退出 0                                                                                             | core-types.log、vue-types.log、ct-types.log |
| `pnpm -F tiny-robot-test test:ct`，定向 SenderEditor、SenderKeyboard、SenderModelSync、SenderModeAndAutoSize、SenderIsolation、SenderTemplateBlock、SenderCore，`--reporter=list --workers=4` | 退出 0，7 文件、106 通过                                                                             | ct.log                                      |
| `pnpm -F tiny-robot-test test:multi-framework --project=vue multi-framework/sender.e2e.spec.ts`                                                                                               | 退出 0，1 文件、8 通过                                                                               | shared-e2e.log                              |
| `pnpm test:multi-framework:tarballs`                                                                                                                                                          | 退出 0，Core 根入口与 `/sender` 无 DOM 和 Tiptap 的运行与类型消费、`/sender/editor` ESM/CJS 消费通过 | tarballs.log                                |
| `pnpm test:multi-framework:guards`、`pnpm test:release-scripts`                                                                                                                               | 均退出 0，各 1 个脚本测试文件，分别 5 和 32 通过                                                     | guards.log、release-scripts.log             |
| `git diff --check robot/develop...HEAD`、`git diff --cached --check`、`git diff --check`                                                                                                      | 均退出 0，实际实现由暂存区检查覆盖                                                                   | 复审工具记录                                |

实现交接日志另记录应用 E2E 8 文件、14 通过，以及 7 个发布包通过 npm、pnpm 实装消费。本轮未重复执行两项。IME 浏览器用例使用合成事件，未执行系统输入法手测。

阻断项在 `packages/components/src/sender/composables/useEditor.ts` 的常规外部模型 watcher。把 `undefined` 转成空串后以纯文本判断等值，导致仅含 Mention 的文档在宿主撤销绑定值时残留节点，仍可提交旧 Mention。同一 Chromium 组件探针在基线接线上观察到清空和禁止提交，在 P2 上观察到残留并提交 `@张三`，各执行 1 例并通过对应观察断言。首次基线探针因缺少基线 `ImeGuard` 接线而在构建阶段退出 1，补齐基线模块后复跑退出 0。见 `model-unset-probe.log`、`model-unset-baseline-probe.log` 和 `model-unset-baseline-retest.log`。历史实现源文件未修改，临时探针已移除。

### P2 修复复验 · 2026-12-29

普通 modelValue watcher 恢复基线的原值比较语义，新增仅含 Mention 的外部置空、静默同步及禁止提交 CT。Vue 侧 5 个调用处直接引用 Core 编辑器子入口，转导出文件已删除。完整工作区相对基线为 24 文件、+439 / −85，包含原暂存区和本次未暂存修复。原暂存树保持 `ea20462c565862f9facf11a267cbde98e0940cea`，仅提交暂存区会遗漏修复。

本轮独立复跑 SenderModelSync、SenderCore、SenderKeyboard、SenderTemplateBlock、SenderTemplateSelect CT，5 文件、69 通过、0 失败、0 跳过，日志为 P2 工作树 `.temp/sender-p2/main-review/ct-review-fix.log`。Core、Vue 和 CT 类型检查均退出 0，对应日志为 `core-types-review-fix.log`、`vue-types-review-fix.log`、`ct-types-review-fix.log`。首次误用 CT 的 `type-check` 脚本退出 1，改用仓库实际的 `type-check:ct` 后通过。全部 diff 空白检查通过。

实现者本轮 Core sender/editor 单测 5 通过，tarball 消费检查通过，日志见 P2 工作树 `.temp/sender-p2-review-fix/`。其余检查沿用上次实现复审的记录。本轮未重新执行系统输入法手测，历史应用 E2E 超时原因仍未确定，后续同命令复跑通过。

当前代码的 P2 独立验收通过。P3、P4 的实现分支应以 P2 最终提交为依赖基线。

提交 `5b72efe1f874062ec8c76d7cf2fe16c62ff99977` 额外复用现有 Core IME 判断函数，最终差异为 25 文件、+445 / −87。该提交复跑 Core coverage 14 文件、153 通过，语句 97.71%、分支 92.6%、函数 98.71%、行 98.98%，Core 构建和类型检查、五文件 69 项 Sender CT、tarball 消费均通过。日志位于 P2 工作树 `.temp/sender-p2/main-review/final-commit-*`。代码已推送到同名 origin 分支并创建草稿 [PR #644](https://github.com/opentiny/tiny-robot/pull/644)。

### P2 PR 评审修复 · 2026-12-29

提交 `a488d74995ee5471ba836a7d984b53f96c0b7e4b` 相对上一提交改动 5 文件、+73 / −11。补齐 `@tiptap/extensions@3.17.1` 运行依赖，并用编辑器专用声明入口保留 undo/redo/characterCount 类型增强。独立复跑 Core 构建、类型检查、tarball、实际安装消费和发布脚本均退出 0。原始日志在 P2 工作树 `.temp/sender-p2/pr644/main-*.log`。

同轮实施验证记录在该目录的 `results.csv` 和 `HANDOFF.md`。Core 14 文件、153 通过，四项覆盖率为 97.71% / 92.60% / 98.71% / 98.98%。Sender CT 7 文件、136 通过，Vue 共享 E2E 1 文件、8 通过，均为 0 失败、0 跳过。最新 GitHub 检查全部成功，评审已批准，PR 尚未合入。[PR #644](https://github.com/opentiny/tiny-robot/pull/644) · [CI 运行记录](https://github.com/opentiny/tiny-robot/actions/runs/52665883035)

### P3 开工准备 · 2026-12-29

从干净的 P2 工作树创建同级工作树，已核对 Git 注册、分支、BASE 与 HEAD 相同且工作区干净。首次提交区间空白检查因 PowerShell 参数解析退出 129，对完整区间参数加引号后通过，工作区空白检查也通过。P3 实施和基线测试待派发，P2 证据仅用于确认前置状态。

### P3 独立验收 · 2026-12-30

P2 squash 后只迁移 P3 增量。`ba6a42263...1ff826fc0` 共 69 文件、+2809 / −1592。[PR #647](https://github.com/opentiny/tiny-robot/pull/647) 仍为草稿，待评审，0 个评审线程，尚未合入。[CI 52725841689](https://github.com/opentiny/tiny-robot/actions/runs/52725841689) 的构建、verify、文档、CT 两分片、E2E、正式视觉与包预览成功，补齐了该提交本地 Docker 缺项。P3 独立验收通过，CI 只覆盖 P3。

P3 既有复审记录见 `.temp/sender-p3-main-review/review.md` 最后一节及同目录 `pr-*.log`。该提交 Core 22 文件 325/0/0，Sender CT 21 文件 365/0/0，Vue 共享 E2E 2 文件 13/0/0，应用 E2E 8 文件首次 12/2/0，串行复验 14/0/0。早期复审的受控空串、重复或缺省 ID、定位器及自定义节点提交回退均已修复。

### P4 独立复审与联合候选 · 2026-12-30

**高优先级，阻止验收。** `packages/styles/src/components/sender.less:460` 将结构化节点限定在默认视图的 `.tr-sender-editor-content .ProseMirror` 下。按 `packages/test/component/sender/fixtures/SenderSlots.fixture.vue:29` 用公开 content 插槽渲染 Tiptap EditorContent，375px 亮暗主题下，空块宽度从 32px 降到约 9.47px，前缀字号从 0 变为 16px，Select 触发器从 inline-flex 变为 inline，Mention 的 2px 6px 内边距和背景消失。原 CT 仅验证插槽普通文本。应将节点与装饰器限定在两种视图共有的 Sender 内容容器内，保留外部编辑器隔离，补插槽 CT 并同步 Spec。

P4 基线 `418c946f4` 到 `1d6b18510` 为 35 文件、+1147 / −1221。逐文件核对 `.temp/sender-p4/implementation.patch`，截图的 +1146 与 HEAD 仅差一行 Less 注释。交付方 `.temp/sender-p4/validation.md` 及原始日志记录 CT 353、共享 E2E 8、应用 E2E 15 通过，Windows 同环境 14 项零像素差，2 项 action-states 缺正式 PNG。以上均为交付证据。

最新上游 `ba6a42263` 比 P4 基线多 #633 和 #637，仅重叠 `scripts/verify-multi-framework-tarballs.mjs`。只读合成树 `5881373468` 无冲突、相同增量，未独立运行此树。P3 与 P4 重叠 9 文件。临时联合工作树 `tiny-robot-sender-joint-check` 在 P3 的 `1ff826fc0` 上应用 P4 增量，Mention 和 Suggestion 的 extension.ts 保留 P3 的 Core 接线并仅删除旧 Less 导入。两份候选列表、Block 和 Select NodeView、Sender Spec 及两份消费脚本自动合成。未改正式分支，未重复迁移 P2。任一阶段 squash 后以新上游为准，仅搬未合入的增量并重跑受影响检查。

独立复验使用 `tiny-robot-sender-p4-check`，HEAD 为 `1d6b18510`。两个临时工作树各自安装依赖。以下日志路径均相对所属工作树的 `.temp/sender-p4-main-review/`，计数为文件数及通过/失败/跳过。命令首行含 HEAD，联合候选另含上述未提交增量，退出码见 `results.txt`。原 P4 的 Styles 和构建写 anchor.css、Playwright 写 .last-run.json 均因 EPERM 退出 1，未执行用例。初次隔离构建中断，无退出码，改用 rebuild.log 复验。

| 范围           | 命令                                                                                                                                                                                                                                                  | 退出码与结果                                                                                                 | 日志                                                   |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------ |
| 原 P4          | `pnpm type-check`、`pnpm -F tiny-robot-test type-check:ct`                                                                                                                                                                                            | 各 0                                                                                                         | types.log、cttypes.log                                 |
| P4、联合       | `pnpm install --no-frozen-lockfile --package-import-method=copy --prefer-offline`、`pnpm build:multi-framework`                                                                                                                                       | 各 0                                                                                                         | install.log、rebuild.log                               |
| P4             | `pnpm -F @opentiny/tiny-robot-styles build`、`pnpm -F @opentiny/tiny-robot-styles test`                                                                                                                                                               | 各 0，8 个产物，1 文件 7/0/0                                                                                 | styles.log、styleTest.log                              |
| P4             | `node ../tiny-robot-sender-p4/.temp/sender-p4/check-css-hosts.mjs`                                                                                                                                                                                    | 0，1 文件 2/0/0                                                                                              | hosts.log                                              |
| P4             | `pnpm -F tiny-robot-test test:multi-framework sender.e2e.spec.ts --project=vue --reporter=list --workers=1`                                                                                                                                           | 0，1 文件 8/0/0                                                                                              | shared.log                                             |
| P4             | `pnpm test:multi-framework:guards`、`pnpm test:release-scripts`、`pnpm -F @opentiny/tiny-robot test:vanilla-theme`                                                                                                                                    | 各 0，分别 1 文件 5/0/0、5 文件 32/0/0、1 文件 4/0/0                                                         | guards.log、release.log、vanilla.log                   |
| P4             | `pnpm test:multi-framework:tarballs`                                                                                                                                                                                                                  | 0，5 个包                                                                                                    | tarballs.log                                           |
| P4             | `pnpm test:package-install`                                                                                                                                                                                                                           | 0，npm 和 pnpm 各实装 7 个发布包                                                                             | packages.log                                           |
| P4             | `pnpm -F tiny-robot-test test:ct component/sender --reporter=list --workers=4`                                                                                                                                                                        | 0，21 文件 353/0/0                                                                                           | ct.log                                                 |
| P4、联合       | `pnpm -F tiny-robot-test test:e2e src/sender/specs --reporter=list --workers=1`                                                                                                                                                                       | P4 退出 0，8 文件 15/0/0。联合退出 1，8 文件 14/1/0，首次附件提交超时，独立输出目录复跑退出 0，8 文件 15/0/0 | 各自 app.log，联合 appRetry.log                        |
| 联合           | `pnpm test:multi-framework`                                                                                                                                                                                                                           | 1 → 0，首次共享 E2E 24 文件 163/1/0，完整复跑 24 文件 164/0/0                                                | all.log、allRetry.log                                  |
| P3、联合       | `pnpm -F tiny-robot-test test:multi-framework theme-provider.e2e.spec.ts --project=vue --grep TH-02 --workers=1 --reporter=list`                                                                                                                      | 各 0，1 文件 1/0/0，独立输出目录                                                                             | 各自 theme.log                                         |
| 联合           | `pnpm -F tiny-robot-test test:ct SenderTemplateSelect SenderModelSync SenderIsolation FloatingSenderOverlay SenderMentionTemplate SenderSuggestion SenderTemplateBlock SenderLayoutRegression SenderSlots SenderKeyboard --reporter=list --workers=3` | 1 → 0，11 文件 142/1/0 → 143/0/0，复跑使用独立输出目录                                                       | jointCT.log、jointCTRetry.log                          |
| 联合           | `pnpm -F tiny-robot-test test:ct SenderTemplateBlock.spec.ts --grep "preserves field text" --workers=1 --repeat-each=10 --reporter=list`                                                                                                              | 0，1 文件 10/0/0，独立输出目录                                                                               | paste.log                                              |
| 旧版、P4、联合 | Chromium 插槽对照探针，加载 Vue dist/sender/index.js 和 dist/style.css                                                                                                                                                                                | 旧基线参考产物退出 0，1 文件 1/0/0。P4、联合各退出 1，1 文件 0/1/0                                           | 原 P4 的 slotBase.log，两个临时工作树的 slotVerify.log |
| 原 P4、联合    | `pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'`                                                                                                                                                        | 各 1，Docker 缺失，0 文件 0/0/0，未启动                                                                      | visual.log                                             |

构建检查显示 tokens.css 仅提供变量，按 tokens.css、sender.css 加载后亮暗宿主、首段缩进及隔离探针通过。index.css 先变量后组件。sender.css、index.css、Vue dist/style.css 中单行主区、动作按钮和 Select 浮层规则各一次。Vue Sender 和 Sender Actions 共同引入 sender.css。正式视觉 14 张 PNG、零容差、包含抗锯齿、无新增 mask，action-states 亮暗仍为 pendingBaseline。P4 尚无上游 PR 或对应 CI。修复后须以实际提交及联合候选分别补齐 Linux AMD64 正式视觉。

联合候选临时索引树 `5c4ce9a85772da7c0a7f05889b6301ea77f023d2` 相对 `ba6a42263` 为 95 文件、+3956 / −2813，相对 P3 仍为 35 文件、+1147 / −1221。两段 diff --check 均退出 0。此树仅标识本地试算，没有对应的提交或 PR。

- 完整联合复跑包含 guards 1 文件 5/0/0、Styles 1 文件 7/0/0、Core 22 文件 325/0/0、React 13 文件 47/0/0、Angular 7 文件 15/0/0、6 个 tarball 和共享 E2E。Vue 24 文件 86/0/0（含 Sender 两文件 13 项），React、Angular 各 7 文件 39/0/0。后两端尚未注册 Sender，不能计作该组件覆盖。
- 首轮 Vue `packages/test/multi-framework/theme-provider.e2e.spec.ts:76` 点击主题按钮时被 Rename 菜单拦截。P3 和联合候选单跑通过，联合全套复跑通过。应用附件超时和该遮挡均未证实由 P4 引起。
- `packages/test/component/sender/SenderTemplateBlock.spec.ts:107` 首轮选区粘贴保留了 x，节点 ID 不变。单跑十次未复现，原用例在 Shift+ArrowLeft 后未观测选区就派发粘贴。再次出现时记录粘贴前的 DOM 选区与 Editor selection，区分键盘选区和粘贴事务。
- 插槽探针保存在原 P4 的 `.temp/sender-p4-main-review/slot.cjs`，在相应工作树根运行，旧版参考使用参数 `baseline`。联合产物仅在浏览器内把结构化节点作用域换为 `.tr-sender-content .ProseMirror` 后同一探针退出 0，1 文件 1/0/0，见 slotCssTrial.log。未修改正式分支源码。P4 负责人修复后，按新快照复跑独立及联合矩阵，主负责人复核实际差异与正式视觉，验收前不启动 P5/P6。

### P4 插槽修复复检与上游变化 · 2026-12-30

P4 在 `1d6b18510` 上另有 4 个未暂存文件、+115 / −9。临时索引树 `b6a650fe5cda8cd04d10dac8a46c436c7bf86057` 相对 `418c946f4` 为 37 文件、+1260 / −1228。核对实际差异与交付补丁一致。联合复验把同一补丁应用到上轮试算树，得到 `f62275bb8abef64e0bd00512644b0a1a03605c0f`，相对 P3 的 `1ff826fc0` 仍为同规模的 P4 增量，相对 `ba6a42263` 为 97 文件、+4069 / −2820。各差异区间空白检查退出 0。两树均为本地快照，远端 P4 尚不含修复。

`packages/styles/src/components/sender.less:460` 已改用 `.tr-sender-content .ProseMirror`，Spec 第 37 行同步。两份实际 Vue 构建产物中，375px 默认视图与插槽均恢复 32px 空块、0px 边界字号、inline-flex 触发器和 Mention 内边距。新增 `SenderSlots.spec.ts:6` 的 SLOT-08 在单行、多行、亮暗主题下验证节点、装饰器、交互与外部编辑器隔离。上轮插槽问题关闭。

交付方原始证据位于 P4 的 `.temp/sender-p4-slot-fix/`，详见 validation.md、同名 JSON 与日志。SLOT-08 修复前退出 1，1 文件 2/2/0，修复后和 Vue 包入口各退出 0，1 文件 4/0/0。全 Sender CT 21 文件 357/0/0，Vue 共享 1 文件 8/0/0，应用 8 文件 15/0/0，均退出 0，分别见 ct.log、shared-e2e.log、app-e2e.log。并发构建和两次包入口配置失败均未运行用例，构建完成且解析修正后重跑。Docker 退出 1。

以下为独立复验。P4 与联合分别对应上述两树，日志与 results.txt 位于各自临时工作树的 `.temp/sender-p4-main-review/`。计数为文件数及通过/失败/跳过，无用例的检查只列退出码。CT 与应用 E2E 使用独立输出目录，完整命令见日志首行。

- P4 的 `pnpm -F @opentiny/tiny-robot-styles build`、`pnpm -F @opentiny/tiny-robot-styles test` 各退出 0，8 个 CSS 产物、1 文件 7/0/0，见 fixStyles.log、fixStylesTest.log。
- P4 的 `pnpm -F tiny-robot-test type-check:ct`、`pnpm -F @opentiny/tiny-robot build`、`pnpm type-check` 各退出 0，见 fixTypes.log、fixVue.log、fixVueTypes.log。
- P4 的 `pnpm -F tiny-robot-test test:ct SenderSlots SenderLayoutRegression FloatingSenderOverlay --workers=2 --reporter=list` 退出 0，3 文件 25/0/0，见 fixSlots.log。
- P4 的 `pnpm test:multi-framework:tarballs`、`pnpm test:package-install` 各退出 0，前者验证 5 个包，后者验证 Core 关闭自动 peer 安装、npm 和 pnpm 安装 7 个发布包，见 fixTarballs.log、fixPackages.log。
- P4 与联合各运行原 P4 工作树下的 `node .temp/sender-p4-main-review/slot.cjs`，工作目录为被测工作树，均退出 0，1 文件 1/0/0，见 fixProbe.log。
- 联合的 `pnpm build:multi-framework`、`pnpm test:multi-framework` 各退出 0，见 fixBuild.log、fixAll.log。护栏 1 文件 5/0/0，Styles 1 文件 7/0/0，Core 22 文件 325/0/0，React 13 文件 47/0/0，Angular 7 文件 15/0/0，6 个 tarball。共享 E2E 共 24 文件 164/0/0，其中 Vue 24 文件 86/0/0，React 和 Angular 各 7 文件 39/0/0。
- 联合的 `pnpm -F tiny-robot-test test:ct SenderTemplateSelect SenderModelSync SenderIsolation FloatingSenderOverlay SenderMentionTemplate SenderSuggestion SenderTemplateBlock SenderLayoutRegression SenderSlots SenderKeyboard --reporter=list --workers=3` 退出 0，11 文件 147/0/0，见 fixCT.log。
- 联合的 `pnpm -F tiny-robot-test test:e2e src/sender/specs --reporter=list --workers=1` 退出 0，8 文件 15/0/0，见 fixApp.log。
- P4 与联合各运行 `pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'`，均退出 1，Docker 缺失，0 文件 0/0/0，见 fixVisual.log。沿用 14 张正式 PNG 与 2 项 pendingBaseline，未改容差或 mask。待迁移后的实际候选在 Linux AMD64 或对应提交的上游 CI 补验。

**上游变化与剩余阻塞**

`robot/develop` 自 `ba6a42263` 推进至 `53d32b2a7`，净变更 216 文件。#647 已非草稿，OPEN、REVIEW_REQUIRED、CONFLICTING，0 个评审线程。既有 CI 仅对应旧基线。P4 尚无上游 PR。以下来自 Git 只读合成与源码对照，新上游尚未运行联合测试。

- **高，P4 布局。** 与上游按旧路径重叠 7 文件，涉及编辑区、两套旧布局、Mention 扩展、Sender 入口、Spec 和 tarball 脚本。P4 HEAD 合成时有 3 个冲突路径，分别为 editor-content/index.vue、MultiLineLayout.vue 和 SenderAdaptiveLayout.vue。上游 `packages/components/src/sender/components/layouts/SenderAdaptiveLayout.vue:26` 统一布局后，`packages/styles/src/components/sender.less:96–112,268` 的旧类无法匹配。应按新布局与模式迁移，保留第 42 行内容容器和 input-prefix 实例，保留 `components/editor-content/index.vue:26–27,136–137` 的高度测量、溢出复检与单行最小高度。同步 Sender Spec 第 35–36 行及 `scripts/test-package-install.js:200`、`scripts/verify-multi-framework-tarballs.mjs:150` 的真实产物断言。
- **高，P3 迁移。** 9 个冲突路径涉及 useEditor、useSenderCore、Mention 和 TemplateSelect 扩展、Core 中的 mention/utils、template/utils、utils/paragraphs 以及 SenderModelSync 的 fixture 和 spec。保留上游换行、段落选择复制、嵌套文档和 valueFormat 语义，同时保留 P3 空串回写、宿主清空、模板 ID 和交互修复。
- **中，P3 测试。** `packages/test/component/sender/SenderTemplateSelect.spec.ts:17` 以 HTML 构造重复或缺省 ID，上游 `packages/components/src/sender/index.vue:8` 默认 text，`composables/useEditor.ts:83` 仅显式 html 时解析标签。沿用原测试将得到文本，无法按预期打开两个下拉节点。为这两例显式传入 `valueFormat: 'html'`，复测下拉切换与删除。此项为静态核对。

两阶段仅迁移各自增量。新基线分别复验后，在同一基线上重建联合候选，重跑构建、跨框架矩阵、受影响的 Vue CT、应用 E2E 和正式视觉。P4 独立验收和联合验收仍未完成，P5/P6 暂不准入。

### P3 与 P4 统一布局候选综合复审 · 2026-12-30

共同基线 `53d32b2a7`。P3 的 `45dc4afb3` 对上游为 70 文件、+2987 / −1614。[PR #647](https://github.com/opentiny/tiny-robot/pull/647) 为 OPEN、MERGEABLE、REVIEW_REQUIRED，7 个线程全已解决。[CI 52920895789](https://github.com/opentiny/tiny-robot/actions/runs/52920895789) 对应当前 HEAD，含正式视觉在内的 12 项检查均成功，仅覆盖 P3。重复及缺省 ID 的下拉用例已显式使用 html。P3 交付日志在 `.temp/sender-p3/pr647-remaining-*-final.log`，Core 覆盖率 22 文件 331/0/0，定向 CT 2 文件 27/0/0，Vue 结构化 E2E 1 文件 5/0/0，各退出 0。单独格式及 lint 日志的文件参数未正确传入，复核以 pr647-remaining-hook-retry.log 中本次 12 文件的 lint-staged 和类型检查为准。

P4 正式分支本地 HEAD 的源码树等于上一轮 `b6a650fe5`，直接与当前 P3 试算仍有 6 个冲突路径。采用新工作树 `tiny-robot-sender-p4-adaptive` 的实际差异，含两个未跟踪 Less，与交付补丁逆向核对。树 `dec9dfc39` 为 36 文件、+1259 / −1213。上次的三处布局冲突已在这份候选中处理，保留统一布局、前缀高度和 checkOverflow，样式、Spec 与两个消费脚本已对齐。无对应上游 PR。交付日志见 `.temp/sender-p4-adaptive/review.md` 和同目录命令 JSON、日志。Sender CT 24 文件 413/0/0，产物插槽 CT 1 文件 4/0/0，共享 1 文件 8/0/0，各退出 0。应用首轮 8 文件 13/2/0 退出 1，附件和公开入口超时，单独重跑 15/0/0 退出 0。

新临时工作树 `tiny-robot-sender-joint-53-review` 在 P3 上应用上述 P4 增量。9 个重叠文件中，Mention 与 Suggestion 的 extension.ts 仅去旧 Less 导入，mention-list.vue 保留 P3 的选中状态、事件和测试标识并加入 P4 的根类、移除旧 scoped 样式。其余候选列表、两份 NodeView、Spec 和打包脚本自动应用。联合树 `1c14293a2df2d414a93ae08416f983b07ba396f7` 对上游为 97 文件、+4245 / −2826，对 P3 仍为 36 文件、+1259 / −1213。临时树均非正式提交，未重放 P1/P2，正式分支、索引和 PR 未改动。

**复现问题**

以下代码路径在上游 Vue 实现或保留该逻辑的 P4 单独候选中已存在。迁移至共享实现后仍可复现，不能归为本次迁移新增的回归。前三项会损坏正文，建议在其他框架复用前修复。

1. **高，重复 Mention 误删正文。** `packages/core/src/sender/editor/structured/mention/commands.ts:37–39` 按原文档位置顺序多次删除。两个相同 ID 的 Mention 之间为 `" before "`，末尾为 `TAIL`，调用 deleteMention 后第二个节点仍在，尾文变为 `AIL`，实际提交也缺少 T。收集命中后倒序删除，或逐次映射位置。保留非目标文本、字段和段落。
2. **高，跨字段匹配吞掉模板。** `packages/core/src/sender/editor/structured/utils/position.ts:39–71` 拼接了光标前容器内外文本。`@A`、字段 `l`、文本 `i` 被当成 Ali，Enter 选中 Alice 后整个字段消失。`mention/plugin.ts:40` 删除范围为 1 到 7。限制到同一连续文本范围，遇到字段或原子节点停止，保留字段后合法触发。
3. **高，模板模式误删半个 emoji。** `packages/core/src/sender/editor/structured/template/select/plugins.ts:215,233,275,293` 按单个 UTF-16 码元删除。即使没有 Select，段尾 X😀 按 Backspace 也留下孤立高代理项，段首 😀X 按 Delete 留下低代理项，正文和结构数据均损坏。普通文本优先交还原生编辑，必须拦截时按完整字素处理。
4. **中，禁用后仍可写入。** `packages/components/src/sender/extensions/template/select/template-select-view.vue:74,152,186` 在打开下拉后将 disabled 切到 true，根节点已有 is-disabled，body 浮层仍可点击并将值改为 1。禁用时关闭当前实例浮层并阻止残留鼠标和键盘写入。
5. **中，窄屏浮层越界。** `packages/styles/src/components/sender.less:629,717,795` 和 `packages/components/src/sender/extensions/suggestion/plugin.ts:119,145,172`。在 border-box 下，375px 视口默认 Suggestion 右边界为 383px，160 字符的 Select 选项使菜单右边界约 1371px。320px 下长 Mention 右边界为 328px。应以可用宽度减两侧间距限制外框，兼顾挂载宿主和显式宽度，宽度生效后再定位。测试断言浮层整框和选项可达性。
6. **中，合成粘贴时序。** `packages/test/component/sender/SenderTemplateBlock.spec.ts:103–107` 未确认字段焦点和选区即粘贴，实收张三x初行、末行，ID 不变。联合产物 30 次观测中有 1 次 DOM 选中 x 而编辑器选区为空。P4 单独产物 30 次中有 14 次同样错位，另 1 次焦点尚未到位。等待两套选区均为 x 后联合产物 30 次均正确替换。应先确认字段位置和选区再派发合成事件，保留撤销、重做及节点身份断言。未证实真实系统剪贴板存在同一故障。

**独立验证**

以下日志位于联合工作树的 `.temp/joint-53/`，退出码见 results.txt。除标明的 P4 与对照运行外均使用上述联合树，命令详见各日志首行。计数为文件数与通过/失败/跳过。无测试用例的命令仅列退出码和范围。

- `pnpm install --no-frozen-lockfile --package-import-method=copy --prefer-offline` 在 P3 检出后独立安装，退出 0，install.log。P4 未改依赖。联合 `pnpm build:multi-framework` 退出 0，build.log。
- `pnpm type-check`、`pnpm -F tiny-robot-test type-check:ct`、`pnpm -F @opentiny/tiny-robot-core type-check` 各退出 0，types.log、ctTypes.log、coreTypes.log。
- `pnpm test:multi-framework` 退出 0，all.log。护栏 1 文件 5/0/0，Styles 1 文件 7/0/0，Core 22 文件 331/0/0，语句、分支、函数、行覆盖率分别为 94.96%、87.75%、96.91%、96.06%。React 13 文件 47/0/0，Angular 7 文件 15/0/0，6 个 tarball。共享 E2E 24 文件 164/0/0，Vue 24 文件 86/0/0，含 Sender 2 文件 13 项，React、Angular 各 7 文件 39/0/0，尚未覆盖 Sender。
- `pnpm test:release-scripts` 和 `pnpm test:package-install` 各退出 0，5 文件 32/0/0 和 Core 关闭自动 peer、npm、pnpm 实装检查，见 release.log、installCheck.log。
- `pnpm -F tiny-robot-test test:ct component/sender --workers=4 --reporter=list` 退出 1，24 文件 427/1/0，见 ct.log 和 ct-results。上面第 6 项失败。`pnpm -F tiny-robot-test test:ct SenderTemplateBlock.spec.ts --grep "preserves field text" --workers=4 --repeat-each=16 --trace on --reporter=list` 退出 0，1 文件 16/0/0，见 pasteTrace.log。定向复跑不能替代修复后的完整回归。
- `pnpm -F tiny-robot-test test:e2e src/sender/specs --workers=1 --reporter=list` 退出 0，8 文件 15/0/0，app.log。三次 Playwright 验证均使用独立输出目录。
- P4 的 `pnpm -F @opentiny/tiny-robot-styles build` 和 `pnpm -F @opentiny/tiny-robot-styles test` 各退出 0，8 个 CSS 产物与 1 文件 7/0/0，adaptive1.log、adaptive2.log。用联合工作树的 hosts.mjs 分别加载 tokens.css 后接 sender.css、单独 index.css，各退出 0，1 文件 2/0/0，adaptive4.log、adaptive5.log。原 P4 的 slot.cjs 对联合产物退出 0，1 文件 1/0/0，slot.log。
- `node .temp/joint-53/core.cjs` 对 Core 构建产物退出 1，1 文件 1/5/0，见 coreProbe.log。重复 ID 两例、跨字段一例、emoji 两例失败。probe.cjs 和 compare.cjs 为浏览器观测，probe.log 及 compare-p3.log、compare-p4-adaptive.log、compare-joint-53-review.log 各退出 0，表示完成采样。duplicate.cjs 两次因临时脚本变量重名退出 1，未执行用例。修正后的 probe2.cjs 在 P4 和联合产物均退出 0，详见 probe2-p4-adaptive.log 和 probe2-joint-53-review.log。联合 `node .temp/joint-53/pasteReady.cjs` 退出 0，粘贴选区对照 1 文件 30/0/0，见 pasteReady.log。
- P4 和联合分别运行 `pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'` 均退出 1，Docker 缺失，0 文件 0/0/0，adaptive3.log、visual.log。14 张 PNG、2 项 pendingBaseline，零阈值、包含抗锯齿，未改 mask。须由对应新提交的 Linux AMD64 正式视觉补验。
- 阶段及联合快照的 Git 空白检查退出 0。修复后复验对应单测、完整 Sender CT、构建、跨框架矩阵、应用与包消费。先处理 P3 正文问题，再接收 P4 宽度修复并重建联合候选。P5/P6 暂不准入。

### P4 窄屏浮层修复独立复审 · 2026-12-31

`refactor/sender-p4-adaptive-layout` 基线与 HEAD 均为 `53d32b2a7`，临时树 `03db4abb7a7bb5a284210d0801730dadff3f6b0c`。相对上次 `dec9dfc39` 为 9 文件、+146 / −18，相对基线 41 文件、+1403 / −1229。交付方 `.temp/sender-p4-popup-fix/implementation.patch` 在独立临时索引中反向应用后与 HEAD 一致。复验前后树相同，暂存区、工作区、完整树空白检查均退出 0。交付方公开包窄屏 CT 2 文件 5/0/0，原全量 CT 启动早于最后一次 Mention 改动，以下为最终快照独立复验。

原静态窄屏宽度用例已覆盖。以下三项在 Chromium 的 Vue 发布产物中复现，影响 TemplateSelect。上游同基线对照也存在裁剪和长标签问题。此次 P4 新增宽度计算只在定位时生效，动态宿主还需补验。

1. **高，末项不可点击。** `packages/components/src/sender/extensions/template/select/template-select-view.vue:144–160` 只使用 availableWidth，`packages/styles/src/components/sender.less:803–808` 限高 320px。375×260 视口挂 body 或 340×260 的裁剪宿主，12 项菜单 y=135–455，滚动到最大值 136 后末项仍在 y=412–449，指针无法命中。按最终放置侧的 availableHeight 限高并保留内部滚动。仅浏览器内试设 110px 后末项可点击，读取到 v11TAIL。
2. **中，宿主缩放后仍用旧宽度。** 同一 Vue 文件第 144–160 行，375px 视口内只把打开中的 appendTo 容器从 340px 缩到 160px，菜单仍为 x=8–332，超出 172px。派发窗口 resize 后才变为 x=8–152。恢复容器宽度也未同步。监听实际裁剪容器尺寸变化，关闭及卸载时清理。
3. **中，长标签选中后箭头被裁掉。** `packages/styles/src/components/sender.less:585–620`，375px 视口选中长标签，编辑区可用 335px，触发器约 1770px。限制触发器宽度，允许文本收缩省略，保留图标。浏览器内试验后触发器宽 327px，箭头在 x=333–345，提交仍为 v0TAIL。现有 `SenderTemplateSelect.spec.ts:12–44` 选中后只检查关闭及值，需补真实几何和可达性断言。

独立日志位于 P4 工作树 `.temp/p4-popup-main/`，命令见各日志首行和 run.ps1，退出码见 build.txt、ct.txt、extra.txt。计数依次为文件数、通过/失败/跳过。构建及安装无用例计数。

- Styles build、test 退出 0，8 个 CSS 产物及 1 文件 7/0/0，见 styles.log、styleTests.log。Vue build、pnpm type-check、CT type-check:ct 各退出 0，见 vue.log、vueTypes.log、types.log。
- Sender CT 24 文件 418/0/0，Vue 共享 sender.e2e.spec.ts 1 文件 8/0/0，应用 src/sender/specs 8 文件 15/0/0，均退出 0，见 ct.log、shared.log、app.log。pnpm test:package-install 和 pnpm test:multi-framework:tarballs 均退出 0，含 npm、pnpm 实装与 6 个 tarball，见 pack.log、tarballs.log。
- `node .temp/p4-popup-main/isolated.cjs .` 和以同基线原版工作树为参数的对照各退出 0，见 p4-isolated.log 和 upstream-isolated.log。退出码只表示采样完成。前期 compare.cjs 在场景间保留了限高试验样式，短视口结论仅采用清理样式后的 isolated.cjs。probe.log 另记录百分比及固定宽度、视口切换和卸载观测。修复派单见 fix-prompt.md。
- `pnpm test:visual:docker visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'` 退出 1，缺 Docker，0 文件 0/0/0，见 visual.log。保留 14 张 PNG 和 action-states 亮暗两项 pendingBaseline。须在修复后的实际提交补 Linux AMD64 正式视觉。
- P3 `c100e318f` 与本树重叠 13 文件。临时索引三方应用有 6 个冲突文件，涉及 Mention 列表、扩展与定位插件、Suggestion 扩展、TemplateSelect NodeView 和 SenderTemplateSelect.spec.ts。保留 P3 行为、禁用防护和 P4 定位与样式。未生成联合验收结果。修复后复跑上述矩阵和新增公开包 CT。Tiptap 验收后再以同版本联验。P4 暂不通过，P5/P6 暂不准入。

### Tiptap 远端交付与 A/B/C 验证矩阵 · 2026-12-31

**验收状态**　[升级提交 fb8908d7b](https://github.com/SonyLeo/tiny-robot/commit/fb8908d7b5938d70817542beae277e9c9ad02d97) 已推送，旧基线的销毁回归有修复证据。暂不判定升级独立验收或 P3+P4 联合验收通过。上游已纳入 #647，新基线的测试、两项禁用写入、显式浮动宿主鼠标命中与正式视觉均需复核。

**证据来源**　交付方在 `53d32b2a7290becc03179c525af37556abeeef5e` 上完成 A/B/C 对照。A 为旧依赖加相同探针，工作树名 `tiny-robot-sender-tiptap-baseline`。B 为同一生产源码只升依赖，C 为升级加兼容修复，两者共用 `tiny-robot-sender-tiptap-upgrade` 及 B 的安装。C 对应 `origin/fix/sender-tiptap-upgrade` 的 `fb8908d7b5938d70817542beae277e9c9ad02d97`，`snapshot.txt` 中实测树和补丁复原树均为 `11c31547a5fa723eeee08358c7daf04485c7a2d6`。主负责人独立核对远端 SHA、提交差异、源码树、同基线增量试算及原始输出，未把交付方运行标作独立重跑。

原始记录相对升级工作树 `.temp/sender-tiptap-upgrade/`，包括 `progress.md`、`review.md`、`validation.md`、`dependencies.md` 和 A、B、C 分组日志。后续完成项以 `C/browser-matrix.log` 的 EXIT、同名 `.exit` 及测试日志末尾为准。表中斜杠为通过/失败/跳过，未提供用例数的构建或类型命令记为不适用。消费脚本名称仅标识旧机器证据，不是仓库命令。共享矩阵按分项执行，不能计作新版联合候选已运行。

**旧基线浏览器结果**　截至 2026-12-31 09:58:19 UTC，C 最后一项共享 E2E 已退出 0。A 定向 CT 171/15/0、Sender 全量 409/5/0，失败均属于生命周期用例。B 仅升级后，同一生命周期组 0/15/0。C 单跑生命周期 15/0/0，定向 CT 186/0/0，Sender 414/0/0，Chat 249/0/0，应用 E2E 14/0/0，共享 E2E 159/0/0。A、C 的共享 E2E 各含 Vue Sender 1 文件 8 项。重复运行和子集计数不累加。

#### 关键结论与复验条件

- **高，旧监听。** `packages/components/src/sender/extensions/template/block/extension.ts:29`。 用同一模板 Ref 挂载、打开下拉、卸载后在空窗期更新，B 仍访问已销毁实例的 commands 一次。**中，延迟聚焦。** `packages/components/src/sender/extensions/template/commands.ts:129`。 A、B 两实例共用 Ref，替换模板并在同轮更新卸载其中一个，旧聚焦任务仍可访问 dispatch/focus。旧依赖也复现，不应把两项都归因于 3.30.5。C 按实例清理监听和判断 isDestroyed 后，相同有效探针 15/15。原位改 label 的早期观察未稳定复现，最终 A/C 公开包探针都刷新为 Renamed。
- **依赖与实装。** Core 9、Vue 10（含两个可选菜单）、Test 2 处声明，12 个不同包。A 和 C 用 CLI Chat 模板分别进行干净 npm 与 pnpm 严格 peer 安装、类型、构建和 Chromium 消费。A 首次缺 markdown-it peer，补足公开 peer 后重跑通过。C 两种安装中 Vue 与 Core 解析到同一份 @tiptap/core 与 @tiptap/pm/state，核查的 Tiptap 版本均为 3.30.5。按交付方核对的公开范围，3.30.5 覆盖 [GHSA-j95f-988m-3j2f](https://github.com/advisories/GHSA-j95f-988m-3j2f) 和 [GHSA-cp6q-959q-f8rh](https://github.com/advisories/GHSA-cp6q-959q-f8rh) 的修复版本。新候选须用实装树重新证明。
- **旧基线共同问题。** 先展开菜单，再切换 disabled，等根节点出现 `is-disabled` 后点击选项并比较文档 JSON。两轮 `contenteditable` 仍为 `true`。 A/C 补充探针各 4/2/0，禁用后已打开的 Mention、Suggestion 均可继续写入。显式将 Select 的 appendTo 指向 `[data-tr-floating-overlay-host]` 时，宿主 pointer-events 为 none，菜单中心命中 tr-sender-footer，键盘可选。该观测未计入上述两条失败。真实 Chat 默认浮动挂载在 390×844 亮暗主题均可命中，菜单矩形为 (152, 679, 160, 123)。复核时分别覆盖显式挂载、默认挂载与禁用后鼠标和键盘选择。
- **验证边界。** A/C 的 Core 覆盖率同为语句 95.95%、分支 89.13%、函数 98.32%、行 97.22%。A 首次 CT 类型因 fixture 的可选 options 未收窄退出 2，修正后见 ct-types-matched.log。B 仅列与 C 匹配的有效生命周期探针，省略调试轮。C 初次 Prettier 退出 1，最终 7 文件格式和 4 文件 ESLint 均通过。Docker 缺失，正式视觉未启动。比较阈值为 0，计入抗锯齿，原 14 张 PNG 与 action-states 亮暗两项 pendingBaseline 不变。旧基线只有 sender.e2e.spec.ts，#647 合入后的 sender-structured.e2e.spec.ts 必跑。
- **下一步。** 在最新 develop 重建五文件候选并验证相同 Ref 三轮重建、双实例、待聚焦销毁、body、自定义、浮动宿主及 ShadowRoot。随后与 P4 同版本联验。P5 的 core/pm/react 和 P6 的 core/pm 只能采用已验收版本。

#### A · 旧版 3.17.1 加同一测试

| 实际命令                                                                                                                                                       | 退出码 | 结果                                                                                   | 日志                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------- | -------------------------------- |
| `pnpm install --no-frozen-lockfile --package-import-method=copy`                                                                                               | 0      | 不适用                                                                                 | `A/install.log`                  |
| `pnpm build:multi-framework`                                                                                                                                   | 0      | 不适用                                                                                 | `A/build-multi-framework.log`    |
| `pnpm -F @opentiny/tiny-robot-core type-check`                                                                                                                 | 0      | 不适用                                                                                 | `A/core-types.log`               |
| `pnpm type-check`                                                                                                                                              | 0      | 不适用                                                                                 | `A/vue-types.log`                |
| `pnpm -F tiny-robot-test type-check:ct`                                                                                                                        | 0      | 不适用                                                                                 | `A/ct-types-matched.log`         |
| `pnpm -F @opentiny/tiny-robot-chat type-check`                                                                                                                 | 0      | 不适用                                                                                 | `A/chat-types.log`               |
| `pnpm -F @opentiny/tiny-robot-chat test`                                                                                                                       | 0      | 20 文件，228/0/0                                                                       | `A/chat-unit.log`                |
| `pnpm -F @opentiny/tiny-robot-cli test`                                                                                                                        | 0      | 3 文件，44/0/0                                                                         | `A/cli-unit.log`                 |
| `pnpm -F tiny-robot-test test:ct SenderTemplateBlock SenderTemplateSelect SenderIsolation SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list` | 1      | 5 文件，171/15/0                                                                       | `A/ct-targeted.log`              |
| `pnpm -F tiny-robot-test test:ct component/sender --workers=4 --reporter=list`                                                                                 | 1      | 25 文件，409/5/0                                                                       | `A/ct-sender.log`                |
| `pnpm -F tiny-robot-test test:ct component/chat --workers=2 --reporter=list`                                                                                   | 0      | 23 文件，249/0/0                                                                       | `A/ct-chat.log`                  |
| `pnpm -F tiny-robot-test test:e2e src/sender/specs --workers=1 --reporter=list`                                                                                | 0      | 8 文件，14/0/0                                                                         | `A/e2e-sender.log`               |
| `pnpm test:multi-framework:guards`                                                                                                                             | 0      | 1 文件，5/0/0                                                                          | `A/shared-guards.log`            |
| `pnpm test:multi-framework:unit`                                                                                                                               | 0      | Styles 1 文件 6/0/0，Core 19 文件 251/0/0，React 13 文件 47/0/0，Angular 7 文件 15/0/0 | `A/shared-unit.log`              |
| `pnpm test:multi-framework:tarballs`                                                                                                                           | 0      | 6 个包，入口、类型及运行时隔离                                                         | `A/shared-tarballs.log`          |
| `pnpm -F tiny-robot-test test:multi-framework --reporter=list`                                                                                                 | 0      | 23 文件，159/0/0                                                                       | `A/shared-e2e.log`               |
| `pnpm test:release-scripts`                                                                                                                                    | 0      | 5 文件，32/0/0                                                                         | `A/release-scripts.log`          |
| `pnpm test:package-install`                                                                                                                                    | 0      | npm、pnpm 安装及关闭自动 peer 的 Core 消费                                             | `A/package-install.log`          |
| `Git Bash scripts/visual-test.sh visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'`                                                         | 1      | Docker 缺失，0 文件，未执行视觉用例                                                    | `A/visual-git-bash.log`          |
| `node run-chat-consumers.mjs WORKTREE OUTPUT TIPTAP_VERSION`                                                                                                   | 0      | npm 与 pnpm 的真实 Chat 类型、构建、浏览器                                             | `A/chat-consumers-strict.log`    |
| `node check-chat-consumer.mjs WORKTREE CONSUMER comparison`                                                                                                    | 1      | 1 个探针，4/2/0，禁用后仍可写入                                                        | `A/comparison-browser-final.log` |

#### B · 只升依赖至 3.30.5，保留旧生产逻辑

| 实际命令                                                                                              | 退出码 | 结果           | 日志                          |
| ----------------------------------------------------------------------------------------------------- | ------ | -------------- | ----------------------------- |
| `pnpm install --no-frozen-lockfile --package-import-method=copy`                                      | 0      | 不适用         | `B/install.log`               |
| `pnpm build:multi-framework`                                                                          | 0      | 不适用         | `B/build-multi-framework.log` |
| `pnpm -F @opentiny/tiny-robot-core type-check`                                                        | 0      | 不适用         | `B/core-types-3.log`          |
| `pnpm type-check`                                                                                     | 0      | 不适用         | `B/vue-types-3.log`           |
| `pnpm -F tiny-robot-test type-check:ct`                                                               | 0      | 不适用         | `B/ct-types-3.log`            |
| `pnpm -F tiny-robot-test test:ct SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list` | 1      | 1 文件，0/15/0 | `B/ct-lifecycle-3.log`        |

#### C · 3.30.5 加兼容修复和正式回归

| 实际命令                                                                                                                                                       | 退出码 | 结果                                                                                   | 日志                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------ | -------------------------------------------------------------------------------------- | -------------------------------- |
| `沿用 B 安装`                                                                                                                                                  | 沿用 B | 同一安装，未重复执行                                                                   | `B/install.log`                  |
| `pnpm build:multi-framework`                                                                                                                                   | 0      | 不适用                                                                                 | `C/build-multi-framework.log`    |
| `pnpm -F @opentiny/tiny-robot-core type-check`                                                                                                                 | 0      | 不适用                                                                                 | `C/core-types.log`               |
| `pnpm type-check`                                                                                                                                              | 0      | 不适用                                                                                 | `C/vue-types.log`                |
| `pnpm -F tiny-robot-test type-check:ct`                                                                                                                        | 0      | 不适用                                                                                 | `C/ct-types.log`                 |
| `pnpm -F @opentiny/tiny-robot-chat type-check`                                                                                                                 | 0      | 不适用                                                                                 | `C/chat-types.log`               |
| `pnpm -F @opentiny/tiny-robot-chat test`                                                                                                                       | 0      | 20 文件，228/0/0                                                                       | `C/chat-unit.log`                |
| `pnpm -F @opentiny/tiny-robot-cli test`                                                                                                                        | 0      | 3 文件，44/0/0                                                                         | `C/cli-unit.log`                 |
| `pnpm -F tiny-robot-test test:ct SenderTemplateBlock SenderTemplateSelect SenderIsolation SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list` | 0      | 5 文件，186/0/0                                                                        | `C/ct-targeted.log`              |
| `pnpm -F tiny-robot-test test:ct component/sender --workers=4 --reporter=list`                                                                                 | 0      | 25 文件，414/0/0                                                                       | `C/ct-sender.log`                |
| `pnpm -F tiny-robot-test test:ct component/chat --workers=2 --reporter=list`                                                                                   | 0      | 23 文件，249/0/0                                                                       | `C/ct-chat.log`                  |
| `pnpm -F tiny-robot-test test:e2e src/sender/specs --workers=1 --reporter=list`                                                                                | 0      | 8 文件，14/0/0                                                                         | `C/e2e-sender.log`               |
| `pnpm test:multi-framework:guards`                                                                                                                             | 0      | 1 文件，5/0/0                                                                          | `C/shared-guards.log`            |
| `pnpm test:multi-framework:unit`                                                                                                                               | 0      | Styles 1 文件 6/0/0，Core 19 文件 251/0/0，React 13 文件 47/0/0，Angular 7 文件 15/0/0 | `C/shared-unit.log`              |
| `pnpm test:multi-framework:tarballs`                                                                                                                           | 0      | 6 个包，入口、类型及运行时隔离                                                         | `C/shared-tarballs.log`          |
| `pnpm -F tiny-robot-test test:multi-framework --reporter=list`                                                                                                 | 0      | 23 文件，159/0/0                                                                       | `C/shared-e2e.log`               |
| `pnpm test:release-scripts`                                                                                                                                    | 0      | 5 文件，32/0/0                                                                         | `C/release-scripts.log`          |
| `pnpm test:package-install`                                                                                                                                    | 0      | npm、pnpm 安装及关闭自动 peer 的 Core 消费                                             | `C/package-install.log`          |
| `Git Bash scripts/visual-test.sh visual/specs/chat-core.visual.spec.ts --project=vue --grep 'sender/'`                                                         | 1      | Docker 缺失，0 文件，未执行视觉用例                                                    | `C/visual-git-bash.log`          |
| `node run-chat-consumers.mjs WORKTREE OUTPUT TIPTAP_VERSION`                                                                                                   | 0      | npm 与 pnpm 的真实 Chat 类型、构建、浏览器                                             | `C/chat-consumers.log`           |
| `node check-chat-consumer.mjs WORKTREE CONSUMER comparison`                                                                                                    | 1      | 1 个探针，4/2/0，禁用后仍可写入                                                        | `C/comparison-browser-final.log` |
| `pnpm -F tiny-robot-test test:ct SenderTemplateLifecycle --workers=1 --repeat-each=3 --reporter=list`                                                          | 0      | 1 文件，15/0/0                                                                         | `C/ct-lifecycle-current.log`     |
| `pnpm exec prettier --check <7 个改动文件>`                                                                                                                    | 0      | 7 文件                                                                                 | `C/prettier-final.log`           |
| `pnpm exec eslint <4 个 TS/Vue 文件>`                                                                                                                          | 0      | 4 文件                                                                                 | `C/eslint-final.log`             |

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
