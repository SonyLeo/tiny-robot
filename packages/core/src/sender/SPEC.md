---
component: Sender
status: Active
packages:
  - '@opentiny/tiny-robot-core'
  - '@opentiny/tiny-robot-react'
  - '@opentiny/tiny-robot-angular'
  - '@opentiny/tiny-robot'
decisions: [DEC-0004, DEC-0006, DEC-0008]
---

# Sender Specification

## 1. Scope & Non-goals

记录 Sender 三端迁移期间的共享编辑器契约。动作见 [Sender Actions](../sender-actions/SPEC.md)，附件见 [Attachments](../attachments/SPEC.md)。Vue 基线包含 #595 语音修复和 #604 SenderCompat 移除，范围依据 [DEC-0006](../../../../engineering/decisions/0006-remove-sender-compat-from-vue-baseline.md)。

## 2. Data Model & Public Contract

第 2–6 节以 Vue 为完整行为基线。第一轮三端共享范围见第 8 节。

- 根入口导出同一组件 Sender、TrSender 及 useSenderContext。Sender 暴露静态 Mention、Suggestion、Template 和便捷函数 mention、suggestion、template。
- modelValue 优先于 defaultValue，包括显式空字符串。defaultValue 仅参与初始化。编辑变更依次发出 update:modelValue、input，外部值同步不回发相同文本。组合态的外部回写等待组合结束。
- 迁移前 Vue 中，父级拒绝普通输入回写且 modelValue 保持原值时，编辑区保留新输入，提交读取编辑区当前内容。见 SenderActions CT。拒绝回写的迁移契约待确认。
- 默认 single、normal、enter、enterkeyhint=send、占位文本「请输入内容...」、autoSize 为 1–5 行。默认无字数限制，clearable、showWordLimit、alwaysShowSubmit 和 hasExternalContent 默认关闭。stopText 省略时为图标停止态。
- submit(text, structuredData?, extra?) 不清空正文。无外部载荷时实际发两个参数，有载荷时第三参数为 { externalPayloads: [{ source, payload }] }，payload 为 unknown。附件项的 source 为 attachments，payload 为附件数组。空白且无外部内容、超限、禁用、加载或禁用提交时不提交。
- 旧用法 hasExternalContent 仅影响可提交状态。真实载荷由子组件通过 useSenderContentRegistration 注册，函数返回注销回调。见 SenderExternalContent。
- 实例公开 submit、clear、cancel、focus、blur、setContent、getContent 和 editor。有正文时 clear 清空编辑器并发出空值更新，请求聚焦后发出 clear，编辑器最终获焦。桌面 Chromium 中实际聚焦通过 requestAnimationFrame 延后完成，宿主 clear 回调执行时焦点仍可能位于清空按钮。cancel 由宿主处理 loading 和草稿。

## 3. DOM & ARIA Contract

编辑入口为 contenteditable，并设置 enterkeyhint。默认提交与停止使用无原生按钮语义的点击容器。附件移除为原生按钮。自定义动作由宿主提供名称。

## 4. Interaction, Keyboard & IME

enter、ctrlEnter、shiftEnter 选择提交键。组合态 Enter 不提交。快捷键与换行矩阵见 SenderKeyboard。浮层打开时，选项交互优先于普通提交。

## 5. Slots & Contextual Renderers

Vue header、prefix 为静态插槽，input-prefix 仅用于多行。content 提供 editor 并可替换编辑视图。actions-inline 在单行和多行操作区可用，footer 与 footer-right 仅用于多行。动作作用域提供 editor、disabled、loading、hasContent 和 insert、append、replace、focus、blur。

## 6. Invariants & Edge Cases

编辑器、附件注册和浮层按实例隔离。卸载清理编辑器、待同步状态和打开的浮层。重挂读入最新宿主值。结构化提交按文档顺序返回节点，mention 返回标签与关联值，模板 select 返回选中 value。提交节点不附带内部 ID。

Vue 从编辑器读取模板正文和 Mention 状态，再调用 Core 纯规则。Context 保持响应式，程序化提交和键盘提交在调用时重新读取文档并校验资格。Vue 负责结构化序列化和外部载荷组装。

提交资格检查在禁用或加载时跳过编辑器读取，有非空白正文时跳过 Mention 遍历，仅在启用长度限制时统计字数。

- `hasSenderEditorContent` 根据正文 trim 后非空或存在 Mention 返回有效性。`hasSenderContent` 合并编辑器、注册内容及 `hasExternalContent` 状态。
- `countGraphemes` 对提取后的原始文本计数，保留其中的空格和换行，优先使用 `Intl.Segmenter`，缺失时使用 `unicode-segmenter`。Mention 标签不在计数输入中。
- `isSenderOverLimit` 在上限为真值且计数 `>` 上限时返回 true。`canSubmitSender` 要求存在有效内容，Sender 未禁用、未加载、提交动作未禁用，且上限为假值或计数 `<=` 上限。`undefined` 和 `0` 不限制提交，`Infinity` 允许任意有限计数。
- 这些函数通过 `@opentiny/tiny-robot-core` 和 `@opentiny/tiny-robot-core/sender` 公开。

## 7. Verification & References

| ID    | 前提、操作与结果                                               | 证据                                                                                                          |
| ----- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| SE-01 | 组合输入「你好」，组合态 Enter 保留正文，普通 Enter 仅提交一次 | sender.e2e、应用 ime-submit smoke、SenderKeyboard、SenderModelSync                                            |
| SE-02 | 宿主加载后停止，解除加载后按原文提交                           | sender.e2e、SenderCore、SenderActions、basic-submit                                                           |
| SE-03 | A 挂载附件后空正文提交，B 无附件载荷，移除后 A 不可空提交      | sender.e2e、SenderExternalContent、attachments-submit                                                         |
| SE-04 | A 打开提及浮层后卸载，B 保留并提交原稿，重挂 A 使用最新宿主值  | sender.e2e、SenderIsolation、SenderTemplateSelect、FloatingSenderOverlay、smoke/navigation                    |
| SE-05 | 单行与多行插槽状态、编辑命令、真实提及与模板选项产生有序回执   | sender.e2e、SenderSlots、SenderLayoutRegression、SenderMentionTemplate、SenderTemplateBlock、SenderSuggestion |

Core `sender` 单测验证内容、长度、提交资格及原生和回退分段。`SenderCore` CT 验证设置内容后立即提交的三种资格变化。共享 Vue `sender.e2e` 与应用 `basic-submit`、`ime-submit`、`attachments-submit` 验收提交及载荷。

三端 `sender-editor.e2e` 通过构建产物验证组合输入与单次提交（SE-06）、静默外部同步、多实例和重挂载（SE-07）。

## 8. Shared Editor Layer

首轮覆盖文本编辑、纯文本粘贴、组合输入、字符串同步、字数限制、提交、清空、加载与取消。React 和 Angular 提供原生按钮。结构化节点、附件、语音、插槽和完整视觉布局沿用 Vue 基线，留到后续阶段迁移。

| 端      | 入口              | 宿主写入                       | 编辑回执                           | 提交回执                |
| ------- | ----------------- | ------------------------------ | ---------------------------------- | ----------------------- |
| Vue     | TrSender          | modelValue                     | update:modelValue                  | submit 的首个参数为正文 |
| React   | Sender / TrSender | modelValue                     | onUpdate                           | onSubmit(text)          |
| Angular | TrSenderComponent | modelValue 或 Forms writeValue | modelValueChange 或 Forms onChange | submit 输出正文         |

每个实例独立创建编辑器。defaultValue 仅在初始化且宿主未传值时生效。外部值与当前文本相等时保留选区。组合输入中收到多个外部值，结束后应用最新值。用户编辑回初始值或空串时仍要发出更新。程序化提交与键盘提交读取当前文档，提交后保留正文。

- `@opentiny/tiny-robot-core/sender` 提供提交和动作纯规则。`@opentiny/tiny-robot-core/sender/editor` 提供 `createSenderEditorExtensions`、`ImeGuard`、`normalizeSenderPasteText` 和 `handleSenderPlainTextPaste`。
- 共享层只依赖 Tiptap、ProseMirror 和平台无关的 Core 规则，不依赖 Vue、React 或 Angular，也不创建 Editor DOM。
- 框架适配器负责 Editor 实例创建、挂载、销毁、NodeView、浮层和生命周期事件。框架扩展通过 `createSenderEditorExtensions({ extensions })` 注入。
- 公开值继续使用字符串 `modelValue`。外部同步使用 `emitUpdate: false`，组合输入期间由适配器暂存外部值并在组合结束后应用。
- Angular 的 Forms 桥接不能替代 Sender adapter 的同步逻辑。adapter 必须处理 appended transaction、disabled、Editor 重挂载和每实例清理。
