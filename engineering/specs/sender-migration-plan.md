---
domain: sender-migration-plan
status: Active
packages:
  - '@opentiny/tiny-robot-core'
  - '@opentiny/tiny-robot'
  - '@opentiny/tiny-robot-react'
  - '@opentiny/tiny-robot-angular'
  - '@opentiny/tiny-robot-styles'
decisions: [DEC-0004, DEC-0006, DEC-0008]
maintainer: Sender migration owners
last_updated: 2026-12-31
---

# Sender 三端迁移分阶段验收契约

## 1. 适用范围

本文规定 Core、Styles、Vue、React 和 Angular 分批交付时，每个中间版本必须满足的兼容边界与验证条件。PR1–PR8 是验收范围编号。P1 对应 PR1，包含 Core 纯规则和 Vue 实际接入。阶段 0 只检查上游基线整合，后续各批次在自己的基线上重新验收。

组件行为以 [Sender](../../packages/core/src/sender/SPEC.md)、[Sender Actions](../../packages/core/src/sender-actions/SPEC.md) 和 [Attachments](../../packages/core/src/attachments/SPEC.md) 为准。按 DEC-0006 保留新版 Sender、TrSender 和七个动作组件的 Vue 公开契约，排除 SenderCompat。按 DEC-0008 划分共享编辑器与原生视图职责，按 DEC-0004 验证公开产物。

每个 PR 在描述中记录基线、实际交付、验证结果、偏差及遗留问题，证据绑定本次验证的提交。具体记录要求见第 6 节。[规格维护规则](./README.md)

## 2. 验收依赖

Core 纯规则与 Vue 接入先于共享编辑器基础。结构化编辑和共享样式布局都依赖编辑器基础，可并行实现，但须共同确认节点 DOM、类名和浮层边界。共享基础稳定后，React 与 Angular 可并行。两端 Sender 完成后，附件和语音可并行。

这里的依赖表示对应 PR 的完整验收关系。React Sender 完成后可以先验证 React 单端附件或语音接线，但 PR7 与 PR8 的三端验收仍需要 Angular 适配完成。

| PR  | 范围                      | 必要依赖                           | 可并行关系                                                    |
| --- | ------------------------- | ---------------------------------- | ------------------------------------------------------------- |
| PR1 | Core 纯规则与 Vue 接入    | #599 测试基线、阶段 0 最新上游整合 | 先完成，为后续提供公共规则                                    |
| PR2 | 共享编辑器基础与 Vue 接入 | PR1                                | 确定扩展工厂、IME、粘贴及公开子路径                           |
| PR3 | 结构化编辑与 Vue 接入     | PR2                                | 可与 PR4、Tiptap 版本维护并行，先约定节点 DOM、类名与浮层边界 |
| PR4 | 共享样式与 Vue 布局       | PR2                                | 可与 PR3、Tiptap 版本维护并行，随后做联合回归                 |
| PR5 | React Sender              | PR3、PR4、Tiptap 版本维护          | P3、P4 独立及联合验收完成后可与 PR6 并行                      |
| PR6 | Angular Sender            | PR3、PR4、Tiptap 版本维护          | P3、P4 独立及联合验收完成后可与 PR5 并行                      |
| PR7 | 内容注册、上传与附件      | PR5、PR6                           | 可与 PR8 并行                                                 |
| PR8 | 共享语音与三端接入        | PR5、PR6、#632 最终行为            | 可与 PR7 并行                                                 |

## 3. PR1–PR8 范围与验收目标

### PR1 · Core 纯规则 + Vue

**范围**

- Core 负责 Grapheme 计数、编辑器内容判定、总体内容判定、超限判定、提交资格和 Sender 动作状态纯规则。
- Vue 保留响应式计算、Editor 读取、事件接线和组件生命周期，只将纯规则委托给 Core。
- 提交按钮、清空按钮、默认动作组及 WordCounter 的状态规则维持现有 Vue 可观察行为。

**验收目标**

- 中文、Emoji、组合字符、空白文本、Mention、零长度上限和 `Infinity` 边界有 Core 测试。
- 鼠标、键盘和程序化提交读取当前 Editor 状态。禁用、加载、提交动作禁用、无有效内容和超限均按契约处理。
- 清空、加载停止、clearable、alwaysShowSubmit、独立 WordCounter 和组件内置计数显示符合 Vue 基线。
- `@opentiny/tiny-robot-core` 根入口和 `@opentiny/tiny-robot-core/sender` 可用于无 DOM 消费。公开类型与包出口齐全。
- Core coverage 四项均达到 85% 门禁，相关 Vue CT、类型检查、入口与隔离验证通过。

**交付检查**

- 独立 PR 只含纯规则、Vue 接线、对应单测/CT、必要类型和出口改动。
- 以最新上游为基线复核完整差异。已有 Mention、外部内容和附件仅作为规则输入。保留 Vue 原有编辑器、注册器和语音接线。

### PR2 · 共享编辑器基础 + Vue

**范围**

- 抽取基础 Tiptap 扩展工厂、IME guard、纯文本粘贴归一化与插入规则。
- Vue 继续负责 Tiptap Vue 实例、响应式占位符、挂载销毁和框架事件接线。
- 明确 Core `sender/editor` 子路径的导出和类型契约。

**验收目标**

- 组合输入期间 Enter 不误触提交，外部值在组合结束后按最新值同步。
- 多行粘贴保留空段落。读取、复制、模型回写和普通文本提交使用单个换行分隔段落，覆盖单行模式切换。
- 粘贴撤销边界符合 #631。外部静默同步不重复发出用户输入事件，等值同步保留选区。
- Editor 销毁及待执行同步任务清理通过 CT。Core 和 Vue 相关测试/类型检查通过。

### Sender Tiptap 版本维护验证（PR2 后续维护）

Sender 使用的 Tiptap 依赖升级作为 PR2 共享编辑器基础的后续维护单独交付。版本升级不得与 P3 结构化编辑或 P4 共享样式混合迁移，P3、P4 最终联合验收和 P5/P6 开工均使用同一已验收版本。

- 以 [#487](https://github.com/opentiny/tiny-robot/pull/487) 的 `3.17.1` 到 `3.30.5` 作为对照，先核对当前上游、目标版本可用性、所有直接声明和 peer 依赖，再同步 Core、Vue、测试工具及后续框架适配器的实际消费版本。
- 基于同一上游提交建立旧版、仅升级依赖版和升级后修复版对照。覆盖 Core 无 DOM 入口、Vue Editor 生命周期、同一模板 Ref 多轮卸载重建与监听清理、延迟聚焦、IME、粘贴撤销、Mention、Suggestion、Template、浮层、多实例和公开提交参数。
- 依赖变化后必须重跑 Core coverage/type-check、Vue 和 CT 类型、Sender CT、共享及应用 E2E、跨框架构建与测试、tarball/安装消费、发布脚本及 Sender 正式视觉。记录测试文件数、通过/失败/跳过数、实际解析版本、peer 冲突和未验证条件。
- 使用本轮 tarball 在干净的 npm 和 pnpm Chat 项目中核对版本解析、类型、构建和浏览器交互。若升级基线尚未包含 PR3 的 `sender-structured.e2e.spec.ts`，将其列为联合验收必跑项，独立验收时不得计作已通过。
- #487 的 release 分支 CI、历史审计及旧版结果只能作为对照。没有当前 develop 基线下的升级候选证据，不得宣称 Tiptap 升级通过，也不得放行 P3+P4、P5 或 P6。
- 该维护步骤完成独立验收后，必须在同一已验收版本上重建 P3+P4 联合候选并复跑联合矩阵。P5/P6 的准入条件包括 P3、P4 各自验收、P3+P4 联合验收和本步骤验收。

### PR3 · 结构化编辑 + Vue

**范围**

- 将 Mention、Suggestion、Template 的 Schema、命令、插件、键盘规则和结构化序列化迁入 Core。
- Vue 保留 NodeView、候选浮层、响应式选项和公开扩展 API 的接线。
- 纳入 #632 最终版本中的模板事务修复和相关行为。

**验收目标**

- Mention 候选、选择、删除恢复、空正文提交和字数规则符合基线。
- Suggestion 过滤、激活、选择、关闭和 Enter 优先级符合基线。
- Template block/select 的插入、编辑、键盘、删除、粘贴、撤销、动态选项和有序序列化符合基线。
- 模板字段内换行保留文本和节点身份。零宽字符修复后断言文档内容、节点身份及事务 metadata。PR8 联验转写会话对该事务的识别。
- 多实例和浮层卸载隔离通过测试。Vue 公开扩展、函数、类型和事件保持兼容。
- 将逻辑迁移、Vue 接线、必需修复分别组织为可审阅提交，并执行完整结构化编辑 CT 与目标 E2E。

### PR4 · 共享样式与布局

**范围**

- 抽取 Sender 的共享 token、BEM 样式和 CSS 子路径出口。
- Vue 消费共享样式并清理重复实现。
- 为 React、Angular 原生 Sender 规定共享 DOM/CSS 接入契约，避免跨框架各自复制同一份样式。

**验收目标**

- single/multiple、自动高度、头部、前后缀、actions-inline、footer、footer-right、字数区和操作区具备单一共享样式来源。
- 亮暗主题、禁用、加载、结构化节点与浮层样式通过 Styles token、作用域、对比度及自定义宿主选择器检查。React、Angular 的实际样式加载与布局分别由 PR5、PR6 验收。
- Vue 现有布局回归通过。结构化节点与浮层 DOM 契约同 PR3 联合验证。
- 视觉差异按受控流程处理，不直接覆盖正式视觉基线或放宽阈值。

### PR5 · React Sender

**范围**

- 使用 `@tiptap/react` 管理 React EditorContent，同时复用 Core 的 schema、命令、插件和纯规则。
- 提供 React 原生 NodeView、浮层和受控/非受控同步、实例方法、上下文动作。
- 接入 PR4 样式，交付普通动作和结构化编辑。拆分主组件、动作出口、Demo 与测试时剥离 PR7 的注册、上传和附件，以及 PR8 的语音依赖。

**验收目标**

- StrictMode 双挂载/清理、最新回调、受控/非受控值、多实例、IME、键盘、插槽/Render Props、焦点及销毁通过 React 单测。
- 同一共享 E2E 在 React 消费 Demo 上通过。无 DOM SSR 冒烟通过。
- React 类型、构建和 tarball 检查通过，并保持零 Vue 运行时依赖。
- 普通文本、结构化提交分别断言回调的参数个数与参数值。外部载荷在 PR7 验证。

### PR6 · Angular Sender

**范围**

- 使用 `@tiptap/core` 直接管理 Editor，提供 Angular 原生 NodeView、浮层、Signal 上下文和可选 Forms 接线。
- 接入 PR4 样式，交付普通动作和结构化编辑。拆分主组件、动作出口、Demo 与测试时剥离 PR7 的注册、上传和附件，以及 PR8 的语音依赖。

**验收目标**

- Zoneless 变化检测、Signals、两实例隔离、键盘/IME、动态模板视图销毁、追加事务后的值同步及 disabled 状态通过单测。
- ControlValueAccessor 的 writeValue、onChange、onTouched、setDisabledState 符合公开契约。
- APF 构建、strictTemplates AOT、共享 E2E 和 tarball 无 Vue 隔离检查通过。
- Angular 保留字符串 submit 输出，并按 Spec 使用 structuredSubmit 输出结构化结果。

### PR7 · 注册、上传与附件

**范围**

- 将每个 Sender 实例的内容注册上下文接入 React 与 Angular。
- 在三端接入上传动作和上游 Attachments，复用上游预览、键盘、下载及生命周期能力。
- 提交时按注册顺序读取最新外部载荷。

**验收目标**

- 同名 source 可多次注册、独立注销，卸载后不残留；每个 Sender 实例隔离。
- 附件规范化列表作为 `attachments` payload。纯附件可提交，移除最后一项后即时重新计算资格。宿主忽略列表回写时内部移除状态仍可用。
- 上传错误、重试、预览、取消默认下载及 File 身份保持上游行为。
- Vue、React、Angular 的附件组件测试与共享 E2E 通过。Core、Styles、React、Angular、Vue 出口和 tarball 验证通过。

### PR8 · 共享语音及三端接入

**范围**

- Core 提供无框架语音控制器、Web Speech Handler 和 Editor 转写会话。
- Vue、React、Angular 由各自生命周期创建与 dispose 控制器，并接入 VoiceButton。
- 以 #632 最终合入代码及测试为语音、模板事务的上游行为依据。

**验收目标**

- 启动未完成时停止、停止后尾段、快速重启、启动/停止错误和错误后恢复符合契约。
- 外部 dispose 使所属控制器恢复空闲、取消排队重启；后续显式启动成功。旧回调和旧实例卸载不能影响后继会话。
- 同一处理器复用的所有权边界通过测试。共享 WebSpeechHandler 的 dispose 不错误停止其他拥有者的活动会话。
- 自动插入、整段替换、自定义 handler 和 autoInsert=false 符合基线。模板零宽修复计入同次语音写入，用户手动编辑后迟到的转写结果不能覆盖修改。
- Core 控制器测试、Vue 最新语音 CT、React/Angular 测试与三端业务 E2E 通过。

## 4. 并行交付与兼容边界

| 接口                                 | 验收依据                                             | 负责范围                                         |
| ------------------------------------ | ---------------------------------------------------- | ------------------------------------------------ |
| Vue 拒绝回写、清空、事件顺序         | #599、SenderCore、SenderActions 与模型同步 CT        | PR1 验动作，PR2 验编辑器同步                     |
| 节点 DOM、类名、浮层定位、主题选择器 | 结构化视图、Vue 布局 CT 与视觉回归                   | PR3 定义节点行为，PR4 定义共享样式，联合验证 Vue |
| clearable、alwaysShowSubmit          | Sender Actions Spec 的框架默认值与显式覆盖           | PR5、PR6 分端验收                                |
| React onSubmit                       | Sender Spec 第 10 节 SE-12、公开类型、既有调用与测试 | PR5 实施前核对纯文本参数，PR7 验第三参数         |
| Angular submit、structuredSubmit     | Sender Spec、DEC-0008、严格模板消费                  | PR6 验双输出，PR7 验 extra                       |
| 外部内容                             | Sender SE-10、Attachments Spec 与 DEC-0008           | PR7 验注册、注销、提交，附件独立于文档及字数     |
| 语音会话所有权                       | #632、Vue 语音 CT                                    | PR8 验共享 handler、旧实例卸载及重启             |

同批交付的公共文件由一名维护者整合。Core 负责人维护 Core 出口、依赖和子路径，各框架负责人维护本端入口、构建和类型。集成负责人复核跨端 Spec、共享 Demo 场景、Playwright 项目及 tarball 脚本。契约冲突须先核对公开调用并显式评审，随后同步规格和回归测试。

## 5. 验证矩阵

命令从仓库根目录执行。每个 PR 运行其改动范围相关的最小检查，并在集成节点运行完整的消费端与共享 E2E 验收。

| 变更                             | 必需验证                                                                                                                                                                                |
| -------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| PR1 Core 纯规则与 Vue actions    | `pnpm -F @opentiny/tiny-robot-core test:coverage`、Core `type-check`、Vue `type-check`、相关 Sender Actions CT、入口/无 DOM 验证                                                        |
| PR2 基础编辑器与 Vue             | Core test/coverage/type-check、Vue type-check、Sender Editor/Keyboard/ModelSync CT、多行粘贴与编辑器 E2E 的 Vue 项目                                                                    |
| Sender Tiptap 版本维护           | 旧版/升级版依赖解析对照、Core/Vue/CT 类型、生命周期与结构化 Sender CT、应用及共享 E2E、`build:multi-framework`、tarball/安装消费、发布脚本和 Sender 正式视觉。完成后重建 P3+P4 联合候选 |
| PR3 结构化编辑                   | Core test/coverage/type-check、Vue type-check、Mention/Suggestion/Template CT、sender-structured 的 Vue 项目                                                                            |
| PR4 样式与布局                   | `pnpm -F @opentiny/tiny-robot-styles build && pnpm -F @opentiny/tiny-robot-styles test`、Vue type-check/布局 CT、视觉 Docker 回归                                                       |
| PR5 React                        | 依赖构建、React type-check/test、React Sender E2E、SSR 和 tarball 隔离                                                                                                                  |
| PR6 Angular                      | 依赖构建、Angular type-check/test、Zoneless、APF strictTemplates、Angular Sender E2E 和 tarball 隔离                                                                                    |
| PR7 附件与注册                   | Core/Styles test、三端附件测试、Sender 提交载荷 E2E、tarball 和发布出口检查                                                                                                             |
| PR8 语音                         | Core coverage/test、Vue Voice CT、React/Angular speech tests、三端业务 E2E、生命周期与共享 handler 回归                                                                                 |
| PR3+PR4、PR5+PR6、PR7+PR8 集成点 | 先 `pnpm build:multi-framework`，再 `pnpm test:multi-framework`（含 guards、单测、tarballs 和共享 E2E）                                                                                 |

涉及样式或跨端视图时，必须运行 Styles test 和相关视觉测试。正式视觉基线不得未经维护者审核覆盖，不能通过放宽差异阈值或扩大 mask 使测试通过。没有 Docker 或匹配浏览器环境时，将其记录为未验证项，不宣称完整视觉通过。

共享用例通过公开包和消费端 Demo 执行。PR2–PR4 验 Vue，PR5、PR6 分别增加本端验证，两个适配器齐备后同一场景须在三端实际执行。PR7 与 PR8 各自验证业务场景，联合验证再覆盖共用动作区、提交和卸载。记录各项目执行数与跳过原因，跳过用例不能计入已覆盖场景。

## 6. 独立验收与交付证据

1. 对照前置提交审阅完整 diff，确认每个中间版本可独立安装、构建和消费。公开行为、类型、出口、Spec、Demo、测试与产物检查随所属功能同步。
2. 在声明基线上完成适用的构建、类型检查、单测、CT、E2E、视觉和产物检查。公开入口变更还要执行 `pnpm test:release-scripts` 和 `pnpm test:package-install`。执行 `git diff --check <base>...HEAD` 与 `git diff --check` 检查已提交和工作区差异。
3. 在 PR 的 Validation 中逐项记录日期、基线与验证提交、计划目标、实际实现和偏差、命令、结果、跳过原因及 CI 链接。失败或未执行的必需项阻止该范围通过。记录负责人、影响范围、复验条件与复验结果。
4. 基线、实现或依赖变化后复核差异并重跑受影响项。分别标记独立验收、联合验收和上游合入，合入以实际 PR 与合入 SHA 为据。
5. 最终在同一上游基线上核对累计差异和集成参考实现，说明舍弃或新增的行为及对应测试，复验 Vue 公开契约、三端共享场景、视觉基线与真实产物消费。
