---
component: Sender
status: Active
packages:
  - '@opentiny/tiny-robot-core'
  - '@opentiny/tiny-robot-styles'
  - '@opentiny/tiny-robot'
decisions: [DEC-0001, DEC-0004, DEC-0006, DEC-0007]
---

# Sender Specification

## 1. Scope & Non-goals

记录 Vue 新版 Sender 的迁移前契约。动作见 [Sender Actions](../sender-actions/SPEC.md)，附件见 [Attachments](../attachments/SPEC.md)。基线包含 #595 语音修复和 #604 SenderCompat 移除，范围依据 [DEC-0006](../../../../engineering/decisions/0006-remove-sender-compat-from-vue-baseline.md)。

## 2. Data Model & Public Contract

- 根入口导出同一组件 Sender、TrSender 及 useSenderContext。Sender 暴露静态 Mention、Suggestion、Template 和便捷函数 mention、suggestion、template。
- modelValue 优先于 defaultValue，包括显式空字符串。defaultValue 仅参与初始化。valueFormat 默认使用 text，将换行归一为 LF 并按段落保留，显式传入 html 时按 HTML 解析。编辑变更依次发出 update:modelValue、input，外部值同步不回发相同文本。组合态的外部回写等待组合结束。
- 迁移前 Vue 中，父级拒绝普通输入回写且 modelValue 保持原值时，编辑区保留新输入，提交读取编辑区当前内容。见 SenderActions CT。拒绝回写的迁移契约待确认。
- 默认 single、normal、enter、enterkeyhint=send、占位文本「请输入内容...」、autoSize 为 1–5 行。默认无字数限制，clearable、showWordLimit、alwaysShowSubmit 和 hasExternalContent 默认关闭。stopText 省略时为图标停止态。
- submit(text, structuredData?, extra?) 不清空正文。无外部载荷时实际发两个参数，有载荷时第三参数为 { externalPayloads: [{ source, payload }] }，payload 为 unknown。附件项的 source 为 attachments，payload 为附件数组。空白且无外部内容、超限、禁用、加载或禁用提交时不提交。
- 旧用法 hasExternalContent 仅影响可提交状态。真实载荷由子组件通过 useSenderContentRegistration 注册，函数返回注销回调。见 SenderExternalContent。
- 实例公开 submit、clear、cancel、focus、blur、setContent、getContent 和 editor。有正文时 clear 清空编辑器并发出空值更新，请求聚焦后发出 clear，编辑器最终获焦。桌面 Chromium 中实际聚焦通过 requestAnimationFrame 延后完成，宿主 clear 回调执行时焦点仍可能位于清空按钮。cancel 由宿主处理 loading 和草稿。

## 3. DOM & ARIA Contract

编辑入口为 contenteditable，并设置 enterkeyhint。默认提交与停止使用无原生按钮语义的点击容器。附件移除为原生按钮。自定义动作由宿主提供名称。

### 共享 CSS

- 独立消费时先加载 `@opentiny/tiny-robot-styles/tokens.css`，再加载 `@opentiny/tiny-robot-styles/sender.css`。前者含全局及组件 token，后者含 Sender token、编辑器、动作和浮层规则。使用全量 `@opentiny/tiny-robot-styles/index.css` 时，它已按 token、组件规则的顺序提供两部分。Vue 的常规入口继续使用 `@opentiny/tiny-robot/dist/style.css`，由 Vue 构建从 Sender 和动作组的同一个共享 CSS 子入口合并规则。
- 根元素使用 `.tr-sender` 和当前 `.tr-sender--single` / `.tr-sender--multiple`、`.tr-sender--normal` / `.tr-sender--small`。禁用和自动切换分别加 `.is-disabled`、`.is-auto-switching`。提交容器 `.tr-sender-submit-button` 使用 `.is-disabled`、`.is-loading`，停止内容使用 `__cancel`、`__cancel-icon`、`__cancel-text`，仅图标时在 `__cancel` 加 `.icon-only`。
- `.tr-sender-adaptive-layout` 按可选 `.tr-sender-header`、`.tr-sender-container` 和多行 `.tr-sender-footer` 排列。切换 `.is-single` / `.is-multiple` 时保留 container 内的 `.tr-sender-main` 及编辑视图。main 按可选 `.tr-sender-prefix`、`.tr-sender-content` 排列。单行 `.tr-sender-actions-inline` 与 main 同在 container 中，多行动作位于 footer 的 `.tr-sender-footer-right`，其前可放 `.tr-sender-footer-left`。计数 `.tr-sender-word-counter` 先于 `.tr-default-action-buttons`，超限样式使用其内部的 `.is-over-limit`。默认动作容器中先放 prepend，再放 `.tr-action-buttons-group`，组内按清空、发送或停止排列。
- 默认编辑视图按 `.tr-sender-editor-wrapper`、`.tr-sender-editor-scroll`、`.tr-sender-editor-content`、`.ProseMirror` 嵌套。适配器在 scroll 节点设置自动高度及滚动。多行 scroll 加 `.is-multiple`，让 `.tr-sender-placeholder` 和 editor-content 占同一网格单元。input-prefix 使用 `.tr-sender-input-prefix`，scroll 加 `.has-input-prefix` 并写入 `--tr-sender-input-prefix-width` 和 `--tr-sender-input-prefix-height`。单行滚动区的最小高度取编辑器行高和前缀高度中的较大值。编辑器内的规则覆盖 Tiptap 生成的段落、占位伪元素和滚动条。首段缩进要求 `.ProseMirror > p:first-child` 的真实父子关系。
- 编辑器内沿用 `.mention`、`.mention-trigger`、`.suggestion-autocomplete`（含 `.autocomplete-text`、`.tab-hint`）、`.template-block`（含 `__prefix`、`__content`、`__suffix` 和 `.is-empty`）、`.template-select`（含 `__prefix`、`__trigger`、`__text`、`__icon`、`__suffix`）。展开状态 `.is-open` 加在 `.template-select__trigger`，占位状态 `.is-placeholder` 加在 `.template-select__text`。节点和装饰器样式由 `.tr-sender-content .ProseMirror` 限定。单行和多行布局均为默认编辑视图及 `content` 插槽提供同一个 `.tr-sender-content` 容器。插槽可直接挂载 Tiptap 的 `EditorContent` 并使用传入的 `editor`，节点样式由容器提供。
- 浮层根分别使用 `.mention-list.tr-sender-mention-list`、`.suggestion-list.tr-sender-suggestion-list`、`.template-select__dropdown.tr-sender-template-select-dropdown`。保留既有条目类及状态 `.mention-item.is-selected`、`.suggestion-list__item.highlighted`、`.template-select__option.is-highlighted` / `.is-selected`。Vue Mention、Suggestion 在 `body` 或浮动 Layout 的 `[data-tr-floating-overlay-host]` 绝对定位，层级分别为 1000、2000。浮动 host 是 Layout 浮动表面的直接子节点，承载脱离编辑区滚动裁剪的浮层。Vue TemplateSelect 默认在 `body` 固定定位（层级 1000），有效自定义 `appendTo` 时加 `.is-absolute`。自定义容器决定定位、层叠和裁剪边界。Shadow DOM 宿主需在自身样式树加载 CSS。
- 全局主题和子树 `data-tr-color-mode` 分别提供亮暗 token，基础别名也在 `data-tr-theme` 上解析。浮层从实际挂载位置继承 token。挂到 `body` 时用页面主题，浮动 host 或自定义挂载点需位于对应主题子树内或自行配置主题属性。保留公开的 `--tr-suggestion-*` 编辑器 token。
- 浮层按包含内边距的盒子限制宽度，定位时为视口两侧各留 8px。Suggestion 保留 `popupWidth` 配置并受可用宽度限制。定位层可通过 `--tr-sender-popup-available-width` 将范围缩小到实际裁剪边界，包括 TemplateSelect 的自定义挂载点。长选项显示省略号并保留原始选中值。
- 布局和动作容器自身必须生成参与 flex/grid 布局的盒子。在 Angular 中把类放到实际盒子上，或让额外宿主使用 `display: contents`，例如 editor-content 和 placeholder 要作为 scroll 的直接网格项。共享选择器在适配器边界使用后代关系，首段缩进的 `>` 仅用于 Tiptap 自己生成的段落。布局顺序由 DOM 决定，CSS 无兄弟组合器依赖。

## 4. Interaction, Keyboard & IME

enter、ctrlEnter、shiftEnter 选择提交键。编辑器处于组合态、事件的 isComposing 为 true 或 keyCode 为 229 时，跳过编辑器快捷键并保留输入法原生行为。组合结束后，下一次合法提交读取当前文档。快捷键与换行矩阵见 SenderKeyboard。浮层打开时，选项交互优先于普通提交。

组合期间延迟应用外部值，结束后等待最终输入及父组件回写，只应用最新值（含空串）。外部同步静默执行，等值回写保留选区，再次组合延迟尚未应用的同步。

## 5. Slots & Contextual Renderers

Vue header、prefix 为静态插槽，input-prefix 在单行和多行模式下均可用，切换模式时保留插槽实例。content 提供 editor 并可替换编辑视图。actions-inline 在单行和多行操作区可用，footer 与 footer-right 仅用于多行。动作作用域提供 editor、disabled、loading、hasContent 和 insert、append、replace、focus、blur。

## 6. Invariants & Edge Cases

编辑器、附件注册和浮层按实例隔离。卸载清理编辑器、待同步状态和打开的浮层。重挂读入最新宿主值。结构化提交按文档顺序返回节点，mention 返回标签与关联值，模板 select 返回选中 value。提交节点不附带内部 ID。

Vue 从编辑器读取正文和 Mention 状态，再调用 Core 纯规则。普通文本段落以单换行分隔。Context 保持响应式，鼠标、程序化提交和键盘提交在调用时重新读取文档并校验资格。Vue 负责结构化序列化和外部载荷组装。

提交资格检查在禁用或加载时跳过编辑器读取，有非空白正文时跳过 Mention 遍历，仅在启用长度限制时统计字数。

- `hasSenderEditorContent` 根据正文 trim 后非空或存在 Mention 返回有效性。`hasSenderContent` 合并编辑器、注册内容及 `hasExternalContent` 状态。
- `countGraphemes` 对提取后的原始文本计数，保留其中的空格和换行，优先使用 `Intl.Segmenter`，缺失时使用 `unicode-segmenter`。Mention 标签不在计数输入中。
- `isSenderOverLimit` 在上限为真值且计数 `>` 上限时返回 true。`canSubmitSender` 要求存在有效内容，Sender 未禁用、未加载、提交动作未禁用，且上限为假值或计数 `<=` 上限。`undefined` 和 `0` 不限制提交，`Infinity` 允许任意有限计数。
- 这些函数通过 `@opentiny/tiny-robot-core` 和 `@opentiny/tiny-robot-core/sender` 公开。

基础扩展工厂、IME 判定及纯文本粘贴处理通过 `@opentiny/tiny-robot-core/sender/editor` 提供 ESM、CJS 及对应声明。根入口和 `/sender` 可在无 DOM 或 Tiptap 的环境消费。Vue 负责实例生命周期、响应式占位符及模型同步，用户扩展追加在基础扩展之后。

存在非空纯文本时优先使用纯文本，CRLF 和 CR 归一为 LF。单行模式用空格替换换行，多行模式保留首尾及连续空段落。模板块内保留文本换行及节点身份。多行粘贴独立于前序输入撤销，保留撤销和重做的选区语义。读取、复制、模型回写和普通文本提交均以一个 LF 分隔段落。

## 7. Verification & References

| ID    | 前提、操作与结果                                               | 证据                                                                                                          |
| ----- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| SE-01 | 组合输入「你好」，组合态 Enter 保留正文，普通 Enter 仅提交一次 | sender.e2e、应用 ime-submit smoke、SenderKeyboard、SenderModelSync                                            |
| SE-02 | 宿主加载后停止，解除加载后按原文提交                           | sender.e2e、SenderCore、SenderActions、basic-submit                                                           |
| SE-03 | A 挂载附件后空正文提交，B 无附件载荷，移除后 A 不可空提交      | sender.e2e、SenderExternalContent、attachments-submit                                                         |
| SE-04 | A 打开提及浮层后卸载，B 保留并提交原稿，重挂 A 使用最新宿主值  | sender.e2e、SenderIsolation、SenderTemplateSelect、FloatingSenderOverlay、smoke/navigation                    |
| SE-05 | 单行与多行插槽状态、编辑命令、真实提及与模板选项产生有序回执   | sender.e2e、SenderSlots、SenderLayoutRegression、SenderMentionTemplate、SenderTemplateBlock、SenderSuggestion |
| SE-06 | 组合中写入外部值，结束后静默同步，普通 Enter 仅提交一次        | sender.e2e、SenderModelSync、sender-editor 单测                                                               |
| SE-07 | 多行粘贴保留空段，切换单行后原稿仍可提交，新粘贴使用空格       | sender.e2e、SenderEditor、sender-editor 单测                                                                  |

Core `sender` 单测验证内容、长度、提交资格及原生和回退分段。`SenderCore` CT 验证设置内容后立即提交的三种资格变化。共享 Vue `sender.e2e` 与应用 `basic-submit`、`ime-submit`、`attachments-submit` 验收提交及载荷。
