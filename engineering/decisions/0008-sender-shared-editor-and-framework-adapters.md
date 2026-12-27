---
id: DEC-0008
status: Accepted
date: 2026-12-27
scope: core, components, react, angular, test
supersedes: []
superseded_by: ''
related: ['#599', '#630']
---

# DEC-0008: Sender 使用共享 Tiptap Editor 层和框架自有生命周期适配器

## Context

Sender 需要在 Vue、React 和 Angular 之间保持相同的文本、IME、提交和结构化内容行为。
现有 Vue 实现同时包含 Tiptap 基础扩展、同步规则和 Vue NodeView，整体复制会造成行为漂移。
Angular 的同步需要从 appended transaction 的最终文档回发，并在 Zoneless 下通知视图更新。

## Decision

1. 在 packages/core/src/sender/editor 提供无框架的基础扩展工厂、IME Guard 和纯文本粘贴规则。
   通过独立子路径 `@opentiny/tiny-robot-core/sender/editor` 发布，Core 根入口和 sender 子路径保留纯规则与无 DOM 类型消费能力。
2. Vue、React、Angular 各自拥有 Editor 实例创建、挂载、销毁、NodeView、浮层和受控值适配器。
3. Sender 的公开模型继续使用字符串 modelValue。外部同步静默执行，IME 期间延迟应用，提交时读取当前 Editor 文档。
4. Angular 直接创建 Editor，提供自有同步 adapter 和可选 Forms 桥接。结构化节点使用 Angular 原生组件 NodeView，由实例负责组件视图挂载和销毁。
5. Mention、Suggestion、Template 的 Schema、命令、插件状态及有序序列化放在共享编辑器子路径。各框架注入自己的 NodeView 和浮层，插件 key 跨适配器共用。保留 Vue 的既有提交语义，React 在提交回调增加结构化数据，Angular 增加独立的 structuredSubmit 输出并保留字符串 submit。

6. 每个 Sender 实例提供独立的内容注册上下文。Core 共享载荷判空、顺序、动作状态、上传校验、附件归一化与转写会话规则。适配器负责订阅更新、事件交付、编辑器写入与卸载。依赖浏览器类型的能力放在独立子路径。
7. 结构化文档和外部内容分别随第二参数和可选第三参数提交。Angular 将两者放入 structuredSubmit，字符串 submit 继续服务现有消费者。附件列表和自定义语音服务由宿主管理。

## Alternatives

- 完整复制 Vue Sender 会造成 Schema、IME 和提交规则分叉，因此选择抽取共享扩展和纯规则。
- 包含框架生命周期的共享 Editor 包会引入 Vue、React 或 Angular 运行时耦合，因此生命周期由各端管理。
- 首轮引入 revision、changeId 和 ack 协议会扩大受控值迁移范围，当前继续沿用字符串模型。
- Angular 使用现有 Tiptap Editor 与 Angular 组件生命周期构造 NodeView，避免为节点渲染增加额外框架适配依赖。

- 以来源名作为注册表键会覆盖同名附件列表。每次注册使用独立身份，收集时才读取当前值，避免跨实例和过期载荷。
- 将附件写入编辑文档会改变字数、清空和结构化节点的顺序。独立注册允许纯附件提交并保留原生 File。

## Consequences

- 基础 Tiptap 行为、文本归一化和 IME 规则共享实现，NodeView 和浮层使用各框架原生能力。
- 三个适配器分别验证生命周期、外部值同步和卸载清理。Angular 额外验证 appended transaction 和原生事件冒泡。
- Core 新增 Tiptap 依赖后仍须通过 tarball 检查，保证 Core、React 和 Angular 不依赖 Vue 运行时。

## Migration Sequence

1. 第一轮建立基础文本 Sender、三端同步测试和发布包消费验证。
2. 提取 Mention、Suggestion、Template 的 schema、命令、插件和序列化规则，然后实现各端 NodeView 和浮层，并以三端相同的浏览器场景验证。
3. 接入 Sender Actions、外部内容注册、附件和语音，复用完整 Vue 回执契约。
4. 抽取单一样式源，验证自动高度、插槽布局、主题、视觉基线与应用集成。

## References

- 业务动作与附件契约位于 packages/core/src/sender-actions/SPEC.md 和 packages/core/src/attachments/SPEC.md

- 组件契约位于 packages/core/src/sender/SPEC.md
- 共享层位于 packages/core/src/sender/editor/
- Vue adapter 位于 packages/components/src/sender/composables/useEditor.ts
- Core 测试位于 packages/core/tests/sender-editor.test.ts
- 三端测试位于 packages/test/multi-framework/sender-editor.e2e.spec.ts
- 基线参考 PR #599，纯规则抽取参考 PR #630
