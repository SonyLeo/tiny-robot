---
outline: deep
---

# Markdown 实施路线

本文从当前 `feat/markdown-comp` 源码出发规划下一轮 Markdown 实施，不重复 M0–M5 的历史建设计划。架构决策与硬边界见 [TrMarkdown 当前设计](/guide/markdown-rendering-design)；使用 API 见 [Markdown 组件](/components/markdown)。路线基准：2026-11-22。完成状态只有在代码和对应验收都完成后才勾选。

## 目标与顺序

本轮要将 TrMarkdown 从“功能齐全的实现”收敛为“默认结果可信、流式稳定、性能可解释、替换点经过验证”的组件库能力。顺序为：

1. 固定基线与契约，确认哪些差异是生产默认问题。
2. 修复当前流式围栏和异步高亮的正确性风险。
3. 统一 parse 触发条件，避免展示配置引发无关重解析。
4. 对生产默认排版和代码高亮做隔离的视觉校准。
5. 只有指标证明需要时，分别试验 remend、解析器复用/块缓存、流式代码高亮。
6. 完成全量验证与设计决策记录，决定是否保留新增依赖。

Parser/renderer 整体替换、通用 IR 重构和完整 renderer 移植不在本轮交付范围。

## 当前实现面

以下是路线起点，执行各阶段时应重新核实：

- 独立 `TrMarkdown` 与 Bubble Markdown 已共用 Vue 组件入口。
- 默认 parser adapter 是 markdown-it；结果映射到 `TrMarkdownRenderNode` 再由 Vue 节点和高级组件呈现。
- 支持 basic/animated streaming、稳定内容与 tail、若干不完整结构 hold、动画队列和 profiler。
- 支持 Highlight.js 默认高亮及可选 Shiki；特殊块包括 HTML Preview、Mermaid、Math、Footnotes、Alerts、Video、Image Gallery 与 citations。
- CT 位于 `packages/test/src/markdown-ct/*.spec.ts`，集成 E2E 位于 `packages/test/src/markdown/index.spec.ts`，演示案例在 `packages/markdown-demo`。
- demo 控件会设置排版变量。验收生产默认时应让演示样例不覆盖所验证的值，或单独标识 override。

当前工作树是 `feat/markdown-comp`；阶段实施沿用该工作树，不为同一任务新建分支或 worktree。保持用户现有改动，不清理无关文件。

历史阶段 0–6 的状态保留在下文。开发版进入生产版本的完整工作、测试矩阵和发布门槛见 [生产收敛与发布验收](#生产收敛与发布验收)。该部分持续记录已验收的子项及剩余门槛；以最新候选的执行记录为准，不能因方案写好或历史测试通过就视作当前生产准入完成。

## 总体验收门禁

### 正确性

- 相同原文在独立静态渲染、Bubble 渲染、流式完成后最终节点语义一致。
- append、插入、删除、非前缀 rewrite 和快速连续 rewrite 后无旧节点、旧高亮、旧异步结果或错误图片/图表残留。
- 有序列表起始编号、表格对齐、链接协议、code language 等语义信息在解析、IR 和 Vue 映射中保留。
- 任意临时补全只影响中途 UI；finalized 重新用原文解析，输出 DOM/文本与静态基准一致。
- 对本轮修复过的缺陷必须有可重复回归测试；阶段结束时用“触发样例 → 失败前行为 → 修复后的不变量”说明，不以文档提醒代替测试。

### 安全

- raw HTML 默认关闭。
- 危险 URL、事件属性、scriptable SVG、KaTeX 危险命令、Mermaid 输入和自定义节点走受控策略。
- HTML preview 只在 sandbox iframe 执行，source/copy/download 使用原始 fenced source。
- 任一 XSS fixture 成功执行或危险链接可触发，候选依赖/渲染路径直接不通过。

### 视觉

- 固定浏览器版本、字体（含中文与等宽字体）、容器宽度、主题、DPR、滚动位置和动画状态。
- 覆盖 standalone/Bubble、default/bubble/article、light/dark、桌面和 375px 窄屏。
- 同时保留“当前生产默认截图”和“校准后的候选截图”；测试比较必须使用同一文案。
- 评审标题层级、中文断行、段落节奏、嵌套列表、表格、引用、inline code、代码块、特殊块、操作反馈和 stream/finalized 连续性。
- 视觉改动不得通过要求业务方复制额外 CSS 才验收通过。

### 性能与发布

- 使用 `streamProfiler` 记录 parse 次数/耗时/输入长度/节点数；浏览器 Performance 记录更新延迟、long task 和首次文字/高亮可见时间。
- 比较当前生产构建的同步入口、异步 chunk 和实际 gzip，不使用 npm unpacked size代替。
- 高级依赖仍保持按需加载；报告每个 chunk 在何种用户行为下加载。
- 性能预算在 Spike 前由项目维护者确认并记录；未确认预算时先报告基线和增量，不杜撰硬门槛。

### 评审产物

- 行为改动附相关 CT/E2E 结果和关键 DOM/状态断言。
- 视觉改动附相同语料、视口、字体和主题的前后截图；影响流式体验时补关键状态录屏或逐状态截图。
- 性能/依赖改动附基线与候选数据，注明构建入口、设备/浏览器、chunk 触发条件及测量方法。
- 状态机改动附状态转换表；涉及多个可见状态或异步交互时附简明状态图。
- 安全改动附危险输入和最终呈现路径的验证结果。

## 阶段 0：冻结语料与生产默认基线

### 目标

建立可重复的基准，使后续实现能区分语义 bug、默认样式差异与高亮引擎差异。公开 demo 成为生产默认的真实展示，而不是只展示一套 demo 专用值。

### 实施步骤

1. 从当前 markdown-demo 和测试 fixture 选取 4–6 条短而有代表性的回答：中文多级标题/段落/列表；起始编号列表和嵌套任务列表；对齐表格与长单元格；引用/alert；inline code 与 TS/Python/SQL/YAML/未知语言代码；公式/Mermaid/图片混合内容。
2. 为两条流式样例记录确定性 chunk 序列：未闭合粗体/链接、围栏内出现 fence-like 文本、表格未完、代码增长、普通 append、同块 rewrite、段落删除、finalize。
3. 为 XSS/协议边界准备无执行断言 fixture：`javascript:`、事件属性、危险 HTML、SVG、数据 URL、KaTeX href 和 Mermaid 不合法输入。
4. 固定截图用的测试页/视口与字体。区分 `production defaults` 与显式 overrides，确认控制面板不会覆盖默认值组。
5. 保存当前 CT、E2E、类型检查、组件 build 的基线结果与 parse profiler 摘要。

### 产出

- 命名稳定、可复用的 Markdown fixture；流式 chunk 序列可被测试与 demo 共用。
- 独立/Bubble、light/dark、桌面/窄屏的初始截图。
- 当前源测试、类型检查和构建基线记录。

### 验收

- 固定语料每个 Markdown 能力有明确预期 DOM/可访问属性/回退状态。
- 测试能稳定复现 append、rewrite、finalize，不使用真实网络或不确定计时。
- 至少一组截图直接使用组件生产默认 props，不注入 demo 专属排版值。
- 不在本阶段调整样式或引擎，避免基线被污染。

### 阶段记录（2026-11-22）

- 已冻结 6 组静态语料：中文层级与嵌套任务列表、非 1 起始编号与对齐表格、引用/alert、常见及未知代码语言、公式/Mermaid/图片混合内容、安全边界输入。语料位于 `packages/components/src/markdown/fixtures/phase0.ts`，静态 CT 固定标题、列表、表格、代码和安全回退的 DOM 结果。
- 两组确定性流式序列覆盖 append、rewrite、删除段落和 finalize，并比较流式完成后的文本与同一原文静态渲染结果；另覆盖未闭合链接/粗体、未完成表格、代码追加及 fence-like 行。
- 截图覆盖 standalone light、Bubble light、375px Bubble dark。截图 harness 固定 Arial/PingFang SC/Microsoft YaHei sans-serif 字体回退、容器宽度、内边距、浏览器 Chromium 和动画状态；组件仍使用生产默认 props，没有 demo typography overrides。未将字体配置注入组件。
- 安全 CT 检查 Markdown 输入不会产生 script、事件属性或危险 SVG/URL；KaTeX `trust: false` 下公式正常降级/渲染且不生成 javascript 链接；非法 Mermaid 保留源代码并显示错误状态。测试不触发真实网络资源。
- 验收命令：`pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-phase0.spec.ts`（5 passed）；`pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-static.spec.ts`（6 passed）；`pnpm --filter @opentiny/tiny-robot type-check`（通过）；`git diff --check`（通过）。CT 走源码 alias；未运行完整 E2E、docs build 或 consumer dist build，本阶段记录为后续发布门禁而非已验证。
- 测试环境发现 CT adapter 与 runner 不能使用独立漂移的版本：Playwright 的 Babel AST 转换器混用时会在发现测试阶段报 `Couldn't find a Program`。`packages/test/package.json` 已将两项精确对齐到 `1.62.0`，与当前仓库可验证组合一致。
- 已发现语义缺口：`ordered_list_open` 的 parser node 带有起始编号信息，但 Vue `List` 映射目前只传 `ordered`，`<ol start="3">` 未保留。阶段 0 仅锁定这个结果；阶段 3 负责修复并将断言升级为要求 `start="3"`。

## 阶段 1：流式解析正确性修复

### 目标

修复围栏扫描重复且可能不一致的问题，明确尾部状态，并确保异步流式更新只提交当前输入的结果。

### 实施步骤

1. 盘点 `useIncompleteMarkdown.ts` 和 `useMarkdownSmoother.ts` 对 fence 的识别规则，定义共享 fence scanner 输出：marker 字符、opening run 长度、起止偏移、closed/open 状态。
2. 关闭 fence 必须和打开 fence marker 相同、长度不短于 opening run；关闭标记之后仅允许空白。代码体中的带 info string fence-like 行不得被误作关闭标记。
3. 两种流式路径复用同一 scanner；空输入、CRLF、前导最多 3 空格、不同长度反引号/波浪线、嵌套看似 opener、围栏结束后追加普通段落均建立纯函数用例。
4. 检查 parser 请求、流块提交、定时器和高亮请求的失效策略。每个异步结果须关联输入版本；不匹配时不可写入响应式状态。
5. 异步高亮状态需处理 disable、语言切换、引擎切换、主题变化和组件卸载；缓存旧 Promise 可复用，但旧请求不能覆盖新展示。
6. 加入 `prefers-reduced-motion` 处理，减少动画应跳过逐字 reveal，静态内容和流式内容仍然正确可读。

### 文件边界

- 主路径：`packages/components/src/markdown/stream/useIncompleteMarkdown.ts`、`useMarkdownSmoother.ts` 及新共享纯函数（若确有重复消除价值）。
- 高亮：`components/code-block/useCodeHighlight.ts` 与相关测试。
- animated lifecycle：只在竞态定位到 runtime/queue 后再最小修复，不顺手改队列架构。

### 验收

- 每个 fence fixture 在每个 chunk 边界上都有预期 stable/tail 范围；完成后解析树和一次性静态输入一致。
- 无未闭合围栏被提前当成闭合，也无已闭合围栏持续吞掉后续段落。
- 通过可控 deferred Promise 逆序完成的 CT，旧高亮不能覆盖新代码或已关闭状态。
- 插入、删除、前缀 append、非前缀 rewrite 和连续 rewrite 均无旧内容残留。
- reduced motion 下不启动字符 reveal，但最终内容及复制/链接等交互仍可用。

## 阶段 2：收窄解析依赖与消除无效重解析

### 目标

只在语法输入改变时运行 Markdown parser。外观能力切换和解析后数据变化采用更窄的更新路径，避免用户传 inline object 时产生不必要的 parse。

### 实施步骤

1. 列出 parser 真实消费字段：parser identity、HTML、linkify、typographer、breaks、math、footnotes，以及插件所需配置。
2. 将 parse invalidation key 与呈现 features 分开。image gallery、Mermaid 展示模式、copyable、主题/样式等不能单独触发 Markdown 语法解析。
3. citations 当前在 parse 后执行。将 citation 更新路径与 parser watch 分开，citation props 更新只对已有节点重新应用 citation transform；确认 transform 不会原地污染 parser 原始输出或重复包装节点。
4. 按配置缓存或复用 MarkdownIt 实例前，确认 parser.use 插件无跨文档可变状态、引用/环境数据隔离、HTML 配置隔离与并发安全。若无法证明安全，优先保持实例隔离。
5. 使用现有 `data-stream-parse-count` 和 profiler 比较变更前后；另记录 1K、10K、20K 字符 fixture 的 parse 时长，不先引入 block cache。

### 验收

- 仅切 image gallery、code toolbar、引用元数据或 theme 不增加 parser parse count。
- 改变 parser、语法选项或语法 feature 会重新解析，并正确更新输出。
- Citation update 的节点结果与从头 parse + citations 等价；重复 update 不累积 citation wrapper。
- 若实例复用，交错解析两个不同配置文档不会泄漏插件选项、token/meta 或内容。
- 不因消除 parse 而造成 Vue 组件漏更新。

## 阶段 3：统一生产默认视觉

### 目标

让组件文档、Markdown demo 和直接使用组件的人看到同一套默认规范；通过最常见内容验证 TinyRobot 的 UI 差距是否来自样式/组件设计，而非 parser。

### 实施步骤

1. 将阶段 0 的默认截图与 LobeUI chat 对照。固定字体、容器宽度、字号基线、主题中性色和内容；不追求像素克隆。
2. 先定 Bubble 的正文/标题关系。LobeUI chat 明确缩小标题层级，而 TinyRobot 当前 bubble 变量默认 heading scale 为 1；选择能让 AI 回答保持主次又不过度夸张的值，并同时检查 default/article。
3. 统一段落、标题、列表与 blockquote 的垂直节奏。修复列表起始编号、表格 alignment 等节点语义映射；CSS 调整不能弥补被 parser adapter 丢掉的属性。
4. 精调代码外框、padding、行高、语言标签、复制反馈、hover/focus 行为。先用相同高亮输出做容器调校。
5. 对 demo 的 controls 明确“生产默认”开关。推荐示例不注入与组件不同的值；覆盖演示使用单独名称和说明。
6. 校准 narrow viewport 的表格横滚、超长 URL/inline code、代码横滚和容器溢出；明暗主题都截图检查。

### 验收

- 盲评样例至少由 3 人评审，按中文可读性、层级/间距、列表/表格、代码块、主题一致性分别评分并记录意见。
- 组件默认 API 的截图与 Markdown demo 的默认场景相符；业务无需额外 CSS。
- Bubble/standalone 在相同 variant 下呈现一致字体、标题和块间距规则，容器自身差异只通过明确 variant/token 表达。
- 截图差异经人工 review；不允许仅依靠像素阈值忽略文字溢出、错位和对比度问题。
- 确认并保留语义回归：编号列表 start、表格左右/居中对齐、嵌套列表和 task checkbox。

## 阶段 4：代码高亮选择 Spike

### 目标

决定是否改变默认高亮引擎，且将 token 色彩、引擎能力、语言覆盖、异步等待和代码块容器作为独立变量评估。

### 对照组

1. 当前 Highlight.js + 当前主题。
2. Highlight.js 精调主题 + 补齐目标语言。
3. 当前 Shiki 路径 + 指定双主题/语言白名单。
4. 只有在用户明确要求增长中的代码着色时，增列 `@shikijs/stream` 原型；否则不加入本阶段默认比较。

### 实施步骤

1. 固定 TypeScript、Python、SQL、YAML、JSON、shell、未知语言、多语言混杂、超长行和 100+ 行内容。
2. 固定代码外框、字体、字号、行高、复制工具栏和语言标签，只替换高亮 HTML/token 结果。
3. 比较浅色/深色主题、常见语言准确性、未注册语言降级、首次文字可见与着色完成耗时。
4. 用生产 consumer build 检查初始同步 JS、首次代码渲染触发 chunk、gzip 体积和失败回退。
5. 流式 fenced code 的 append 与 rewrite 分别测试。若普通 plain tail 后在闭合时一次高亮更稳定，保留简单方案；不为动画增加 tokenizer，除非有体验需求。

### 决策门槛

- Shiki 仅在盲评中稳定改善可读性且语言正确性/主题成本可接受时提升默认优先级。
- 高亮异步等待不允许让代码内容消失；失败立即降级纯文本。
- 由维护者在测试前确认首屏和代码场景的 chunk 预算；记录实际增量，不把“懒加载”视为零成本。
- 若精调 Highlight.js 主题/语言覆盖已达到要求，保留现状，不因 LobeUI 使用 Shiki 就更换。
- `@shikijs/stream` 只有在持续着色带来明确价值且 recall token 可正确消费时才采用。

## 阶段 5：流式预处理与 renderer 候选 Spike

### 目标

验证 `remend` 是否比当前自有 hold/tail 对未闭合行内语法有净收益；评估单一完整 renderer 候选是否能替代足够多的自维护实现。原型独立放在 demo/test spike harness，不接入公共 API。

### 阶段 5A：remend

实现对照为 current vs current + remend（或同功能薄 adapter）。固定输入语料：中文无空格强调、嵌套强调、半个链接、半张图片、行内 code、行内 `$` 货币、未闭合 `$$`、fence、table、HTML、CJK 标点。

只将预处理用于临时展示。原始 source、citation offsets、复制源码、最终 parser 输入均不被改写。检查占位 URL 不可被当作真实可点击链接。对每个 chunk 和 finalize 记录误渲染、布局跳变与最终 DOM。

通过条件：目标未闭合语料中途态明显减少，finalized 与原始 source 的静态输出严格一致，无新增货币/链接/公式误判，无危险 placeholder link。由于 remend 不覆盖所有表格/围栏/重写语义，通过也不代表可以删除全部自有 stream logic；列出实际删除的 handler 后再决策。

### 阶段 5B：完整 renderer（可选）

只选一个候选，避免同时维护多个 demo adapter。优先依据 Vue 最低版本、是否可只拿 parser/stream 层、主题控制、HTML 安全、SSR、async component、维护风险、依赖边界选出候选。Comark 0.x 和 Markstream 生态先作为原型，不直接升级 TinyRobot peer Vue 范围或采用其默认 CSS。

对照 current MarkdownIt、候选默认 renderer、候选节点/解析输出接入 TinyRobot Vue renderer（若 API 允许）。同一主题下比较语法正确性、DOM 语义、流式中途与 finalized、重写、安全、包体积、adapter 复杂度。候选必须保留统一主题和节点交互，而不是以默认视觉截图作为唯一优势。

通过条件：在统一主题后仍具备无法低成本补齐的结构性优势，必要语法覆盖完整，安全门禁通过，生产包与性能在维护者预先设定容忍范围内，且能实际删除/替代具体维护逻辑。否则关闭 Spike，不替换主线。

## 阶段 6：收敛、文档与发布验证

### 实施步骤

1. 对每项 Spike 记录采用/不采用及证据，去除实验代码和无用依赖。
2. 更新 `TrMarkdown` 公开 API 文档、设计文档、路线图、demo 默认值与安全说明。
3. 核对包的 peer/dependencies、锁定版本、动态 import、Vite/Rollup external 与 consumer 安装要求。
4. 复查 docs 中的旧路线链接、候选版本事实和“已完成”状态，移除已过时的并行计划。
5. 运行受影响的 Markdown CT、集成 E2E、组件类型检查、文档 build 和组件 build。若测试 source alias 指向 src，另运行 consumer/build check 才能声称发布产物行为已验证。

### 验收

- 从组件文档能进入唯一当前设计和实施路线，不会进入相互冲突的旧路线图。
- 每项已接受的新增依赖有必要性、加载方式、许可证、版本与回滚说明。
- feature fixture 与所有 CT/E2E smoke 均通过；记录未运行或环境限制。
- 组件包构建与文档/consumer 行为的验证边界清楚说明。
- 当前 worktree 的无关修改保留，不清理其他 worktree。按任务约定，每个阶段由主 Agent 独立验收、更新进度后单独本地提交。

## 阶段状态

此表记录当前执行状态。代码已写入但验收未完成的阶段仍为「进行中」；视觉人工评审、选型决策和发布验证分别记录证据，不以源码用例结果代替。

| 阶段                     | 状态             | 说明                                                                                                                               |
| ------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| 0：冻结基线              | 已完成           | 固定语料、安全边界、生产默认截图与流式最终一致性 CT 已通过；有序列表 start 丢失登记到阶段 3                                        |
| 1：流式正确性            | 已完成           | 共享 fence scanner、异步高亮有效性与 reduced motion 已验收；19 项组合 CT、组件 type-check 通过。实现与边界记录见本表之后的阶段日志 |
| 2：解析触发条件          | 已完成           | 默认语法键、引用投影、自定义 adapter 兼容和旧解析失效已验收；保留 parser 实例隔离                                                  |
| 3：默认视觉              | 待人工验收       | 标题、编号列表、表格语义、窄屏和 demo 默认测试通过；需 3 人盲评                                                                    |
| 4：高亮 Spike            | 已完成           | 保留 Highlight.js 默认和 Shiki 可选；为现有引擎补 Python、SQL、YAML，颜色候选留待评审                                              |
| 5：预处理/renderer Spike | 已完成，保留现状 | remend 对部分行内中途态有帮助，未证明可删现有流逻辑；完整 renderer 不启动原型                                                      |
| 6：收敛发布              | 技术验收通过     | 源码回归、组件构建、生产文档构建和本地打包消费检查均通过；分支集成与发布尚未执行                                                   |

阶段可并行准备与评审，但实施依赖须遵守：0 → 1 → 2；视觉阶段 3 可在基线冻结后与纯流逻辑工作并行；高亮 4 与 remend 5A 可并行；完整 renderer 5B 等现有语义 fixture 定型、且有明确待验证优势后再启动。阶段 4、5 的验收允许以证据支持「保留现状」收尾；在预算或人工评分缺失时，不提升候选为生产默认。

### 阶段 1 记录（2026-11-22）

- 新增纯函数共享 fence scanner，`useIncompleteMarkdown` 与 smoother 不再各自解释闭合规则。支持相同 marker、closing run 不短于 opener、最多 3 个前导空格、closing 行仅接受 ASCII 空格/tab；LF/CRLF/CR 的源偏移和 info string 边界已覆盖。markdown-it 同步规则指出，反引号 opener 的 info string 不允许再含反引号；关闭 fence 的尾随空格仅按 CommonMark 空格/tab 判断。
- 异步高亮加入请求版本和卸载失效保护；当源码变化时立即移除旧代码的高亮结果，避免 pending 期间把旧代码样式套在新源码上；同源码的语言、引擎或主题变更期间保留现有展示，只有最新请求可提交。disable/空代码和异常回退为纯文本。
- `prefers-reduced-motion: reduce` 禁用 animated reveal，但不篡改 streaming active/tail 状态，内容仍可读。
- CT：`tr-markdown-phase1.spec.ts`、streaming、code/html、phase0 组合运行（`pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-phase1.spec.ts src/markdown-ct/tr-markdown-streaming.spec.ts src/markdown-ct/tr-markdown-code-html.spec.ts src/markdown-ct/tr-markdown-phase0.spec.ts --update-snapshots`，19 passed）；组件 `pnpm --filter @opentiny/tiny-robot type-check` 与 `git diff --check` 通过。CT 走源码 alias。

### 阶段 2 记录（2026-11-22）

- 默认 adapter 由稳定源文、adapter 身份、有效 HTML/linkify/typographer/breaks 和 math/footnotes 开关触发。Gallery、Mermaid 模式、复制、variant、引用元数据更新不重跑语法解析；自定义 adapter 仍按其收到的完整有效 options 响应变化，原有配置优先关系保持不变。
- 引用基于最近提交的原始解析节点单独计算，可更新、清空、再次应用；不累积包装。解析逆序返回或组件卸载时，失效请求不能提交。
- 独立验收 `TINY_ROBOT_MARKDOWN_BENCH=1 pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-phase2.spec.ts src/markdown-ct/tr-markdown-static.spec.ts`：15 passed（含 opt-in 量测），组件和测试 type-check、`git diff --check` 通过。测量由 Playwright 的 Node v22.23.4 worker 调用默认 adapter，每组 2 次预热、7 次采样，1K/10K/20K 字符的中位数约为 0.27/0.53/0.69 ms。数字只覆盖本机的简单重复段落和语法 tree 转换，不代表复杂文档、浏览器 DOM、着色、动画或低端设备。修改降低的是无关更新的 parse 次数，未改变单次 parser 算法。
- 暂不复用 markdown-it 实例或缓存块；该语料的耗时和目前已知的跨块失效成本不支持增加缓存。后续如真实长回答测量发现 parser 是瓶颈，再验证插件状态及文档隔离。

### 阶段 3 记录（2026-11-22）

- 原 Bubble 视觉 fixture 未加载生产 `bubble.less`，旧截图保留作历史记录。加载后发现生产 Bubble 字号 token 是 `inherit`，标题 `calc(inherit * …)` 计算无效。Bubble 标题以实际继承到的字号为基数，scale 候选值 `0.25`；默认和 article 仍使用各自的排版基数。LobeUI `dev`（`5c034056`）的 chat variant 默认正文 14px、行高 1.6，同倍率下 H1 为 19.25px。TinyRobot 的 16px Bubble fixture 验证 H1 为 22px；同一修复算法将 scale 临时设为 1 则为 40px，用于隔离倍率影响，并非旧故障截图。
- 列表保留 `start`（含 `0`），表格只转发 left/center/right 对齐。较短窄屏 fixture 验证表格内部可滚动；更长真实语料暴露的旧 Bubble 容器问题见下文。demo 默认不注入排版 CSS，关闭「production defaults」才启用自定义值。
- `tr-markdown-phase0.spec.ts` + `tr-markdown-phase3.spec.ts`：7 项通过，核对并重建两张 Bubble 生产回归截图；demo 的默认排版切换 E2E 通过；组件和 demo type-check 通过。
- 键盘补验：375px 下的长代码原先在 WebKit 26.5 跳过代码滚动区焦点；单独加 tab stop 后，方向键仍无法改变横向位置。现在普通与展开式代码块在真实滚动区提供命名焦点，左右键在可滚动时移动内容，保留组合键和子元素事件；折叠内容用 `inert` 退出焦点顺序。此次验证覆盖普通 fenced/indented code 和 full 折叠状态，Markdown 专用 HTML/Mermaid 源码视图不在此次修改范围。
- 完整盲评样例使用同一份中文回答，含长段落、层级标题、从 3 开始的列表、嵌套任务、对齐表格、引用和长 TypeScript。对比 `afd55c21c` 与 `38c8b688d`，两版 TrMarkdown 使用同一 Bubble 布局约束（上游 `977d8143da`）与零页面边距，分别在 375/720px、浅色/深色下截图。此对照验证排版差异与所选容器约束，集成后需复验。375px 下，两版均无页面横向溢出，表格真实滚动区的 `scrollWidth/clientWidth` 由 `613/271` 变为 `813/271`，代码区均为 `1160/269`；两版均有 TypeScript 着色，新版保留原文编号 3，旧版从 1 开始。较宽的表格需要更长的横向滚动，是否接受这项取舍交给盲评判断。
- 待 3 人各自根据匿名 A/B 图对中文可读性、标题层级/间距、列表/表格、代码块和主题一致性评分（1–5 分，可同分），另记录问题位置、主题、宽度和严重程度。静态图用于判断观感，滚动行为以运行测量为准。收齐评分后才能揭晓 A/B 对应关系并决定是否接受默认样式；目前没有收到人工评分。

### 阶段 4 记录（2026-11-22）

- 用 `node phase4-highlight-spike/run-phase4.mjs` 比较当前 Highlight.js、加入 Python/SQL/YAML 的 Highlight.js、当前可选 Shiki。统一代码、容器、字体与行高，为 Highlight.js 另外比较两套调色。当前两引擎均对白名单外的 Python/SQL/YAML 降级；增加三个语法模块直接补齐缺口。维持默认 Highlight.js、可选 Shiki 和当前发布颜色，没有引入新包，也未引入 `@shikijs/stream`。
- 隔离消费构建量测的三个按需块约为 1.76 / 2.70 / 1.11 kB gzip；同构建入口的全部输出约增加 5.81 kB gzip，包含哈希与共享 chunk 布局变化，不能把全量输出视为首屏下载。浏览器试验量的是模块基本就绪后的着色完成时间，原文 DOM 写入计时不等于首次可见或冷请求。暂未获得默认引擎更替所需的人工评分和预算，调色色板也仅为候选。
- 源码 CT 验证 Python（含 `py`）、SQL、YAML（含 `yml`）着色、原文和复制结果、未知语言纯文本。闭合 fence 的 append/rewrite 对照验证最终文本一致；异步竞态由阶段 1 CT 单独验收。

### 发布验证预检（2026-11-22）

- 在阶段 1 提交之后、阶段 2/3 候选修改期间运行 `pnpm build:components` 和 `pnpm -F docs build`，均通过。VitePress 输出既有的插件 Node 模块外部化和大 chunk 提示。组件库 `dist/markdown/index.js` 为 166.66 kB / 40.57 kB gzip，仅记录库入口，不包括下游打包器解析出的外部依赖。
- `pnpm -F tiny-robot-test exec playwright test --workers=1 --reporter=line src/markdown/index.spec.ts` 跑通 4 个源码集成用例，覆盖 Markdown 页面、Bubble 两条接入方式、iframe 和动画流式。最终阶段须对定版重跑，并另验证消费端产物。

### 阶段 5 记录（2026-11-22）

- `node phase5-remend-spike/run-phase5.mjs` 在独立 npm prefix 中加载 `remend@1.5.0`（Apache-2.0）。11 类语料共 53 个追加前缀、11 个原文收尾、3 个改写输入。与当前 hold/tail 对照时，默认 protocol 和 text-only 分别在 23 和 18 个前缀生成了当前稳定节点中尚未出现的目标语法节点；这是结构计数，不代表每一项视觉都改善。两组各有 26 次临时源文改写，默认及 text-only 分别有 8 和 3 个输入的占位值进入节点属性。后者仍包含图片占位，测试未推断点击或导航行为。
- 当前 `stableContent + tailContent` 在测试语料中保持原文；11 个收尾输入用 `active=false` 重新解析原文，结果与静态解析一致。此结果只确认原文收尾边界；试验未接入生产渲染，不能据此宣称替换后已通过组件、安全或性能验收。
- 默认保留共享围栏扫描、table hold、link/image hold 和 smoother。对未闭合强调和行内代码有明确产品诉求时，可再单测仅限这两类的临时补全，验证布局跳变和源码/复制/引用隔离。当前无生产依赖变更。
- 5B 不启动。`@comark/vue@0.9.2` 的 Vue peer `^3.5.43` 高于 TinyRobot 最低兼容版本；`markstream-vue@2.0.29` 声明 Vue `>=3.0.0`，本次未找到足以抵消节点映射、主题、回归和迁移成本的明确替换点。

### 阶段 6 记录（2026-11-22）

- 源码验证：Markdown CT 共 45 项通过、1 项按默认设置跳过（可选 parser 基准已在阶段 2 单独运行）；Markdown/Bubble 集成 E2E 4 项、Markdown demo E2E 2 项通过。组件、测试和 demo 类型检查通过。
- `pnpm build:components` 通过，组件库 Markdown 入口为 166.90 kB / 40.62 kB gzip。`pnpm -F docs build` 通过，VitePress 生成客户端和服务端 bundle 及静态页面；仍有文档插件外部化提示与大 chunk 提示。库入口大小仅供对照。
- 从仓库根目录先运行 `pnpm build:components`，再运行 `node scripts/test-package-consumer.mjs`，可复跑最终消费检查。脚本打包组件库及 SVG 工作区依赖，将两个本地 tarball 安装到临时 Vue 项目并用 Vite 构建，再用浏览器检查生产页面。已核对打包清单中的 SVG 依赖版本已改写、深色主题标记生效、有序列表保留 `start="3"`，以及显示 TypeScript、显示 Python、切换 Shiki 时分别按需下载相应的 JavaScript 文件并完成着色。运行无页面错误；消费端仍有 Vite 大 chunk 提示。这项检查覆盖本地打包产物，不代表 registry 发布或分支集成后的结果。
- 新增语言通过现有 Highlight.js 安装解析，无新增生产依赖；`markdown-it`、`dompurify`、Vue peer 范围未改，Mermaid、KaTeX 和高亮引擎的构建外部化规则未改。本地解析依赖为 markdown-it 14.3.3、DOMPurify 3.4.18、Highlight.js 11.12.0、Shiki 2.5.0。仓库忽略 `pnpm-lock.yaml`，这些是验收版本，不是发布端固定版本。
- Vue 版本边界：打包消费脚本默认测 Vue 3.5.46；设置 `TINY_ROBOT_CONSUMER_VUE_VERSION=3.3.11` 可复验声明下限。两组均以单一 Vue 安装运行，覆盖主题、列表语义、图片画廊打开/关闭及高亮按需加载。此前 Vue 3.3.11 检查未使用 `--strict-peer-dependencies`，只能证明该浏览器场景可运行，不能称为严格 peer 验收；本轮已把 consumer 安装改为显式 strict peer，并将 markdown-build 配成 Vue 3.3.11/3.5.46 matrix。主 Agent 已在修复后候选上通过两版本 strict tarball consumer；这证明源码包构建后的 client consumer 证据，不等同于 Node/SSR 或完整集成验收。
- 后续：用同一组中文语料收集阶段 3 三人盲评意见，记录评分和需调整项；分支集成时复跑 Markdown CT、Markdown/Bubble 集成用例、组件和文档构建、打包消费检查。当前未与 `robot/develop` 集成，也未发布。
- 阶段 3 键盘补丁后，重新运行全部 Markdown Chromium CT（47 通过，1 项可选量测默认跳过）、Markdown/Bubble E2E（4 通过）及 WebKit 专项键盘 CT（2 通过）。组件和测试类型检查、组件包构建、文档构建与本地打包消费检查均通过。WebKit 仅运行了这两项验收，未将结果外推为全套 WebKit 回归通过。
- 在安装 WebKit 26.5 的环境中，已用隔离 Playwright CT 配置运行 `tr-markdown-code-html.spec.ts`：7 项通过、1 项失败。唯一失败为 `.shiki .line.diff.add`：代码块正常高亮，但 `[!code ++]` 保留为普通注释，未转换为 Shiki `diff add` 行；同一组件测试在 Chromium 通过。Shiki 2.5 原生 JavaScript regex engine 的 `auto` 和 `ES2018` 均可转换独立验证语料，但组件路径在 WebKit 仍失败，原因尚未确认。此已复现差异限于可选 Shiki notation transformer 的 WebKit 组合，不影响本轮通过的键盘横滚测试；默认高亮仍为 Highlight.js。阶段 4 已记录已比较的实现和语言选择，不代表所有可选引擎组合在各浏览器等价。
- 新增隔离的 `packages/test/playwright-ct.webkit.config.ts` 提供 opt-in WebKit CT 项目，复用基线 CT alias，隔离端口 `4317` 与 report/test/cache 产物；`pnpm -F tiny-robot-test exec playwright test -c playwright-ct.webkit.config.ts --list` 能发现 10 个文件的 48 项用例。窄屏普通和缩进代码键盘横滚，以及折叠 full code 焦点专项在此配置下 2 项通过。测试 README 记载运行方式及当前 Shiki 差异，输出目录已加入忽略规则。

### 与 `robot/develop` 集成前检查（2026-11-22）

- 远端 `develop` 与本地跟踪引用同为 `56e7e4ed4`。以阶段 6 提交 `b1dade391` 做 `git merge-tree --write-tree --name-only b1dade391 56e7e4ed4`，得到 13 个冲突文件。此命令没有变更工作树或分支。以下是解决冲突时需保留的行为；尚未做合并后的运行验证。
- Bubble：保留上游消息内容解析与渲染器匹配，并核对 `BubbleRenderers.Markdown`、逐消息 `contentAttributes` 和普通文本回退。上游 `2179c5a83` 还修复了 Safari 代码区键盘横滚；切到 `TrMarkdown` 后，实际接收焦点和方向键的应该是代码滚动容器，不能只保留旧渲染器的 `<pre>` 属性。上游 Bubble CT 对滚动样式、焦点属性和键盘操作的断言应迁移到实际滚动容器，并保留长标题和列表的断行验证。合并后复跑窄屏、主题及 WebKit 键盘验证。
- 窄屏诊断：旧 Bubble 容器在 375px 的完整中文语料中将文档撑到 1240px，Markdown 根宽度为 973px，表格也失去了内部滚动空间。合入时保留上游 `977d8143da` 的 `min-width: 0` 与 `minmax(0, 1fr)` 布局；通过实际 Bubble 的 `page.scrollWidth`、Markdown 根与表格/代码区 `clientWidth` / `scrollWidth` 复验，不能只检查 Markdown 根节点的相对尺寸。
- 测试：上游 CT 使用 `packages/test/component`，Markdown CT 位于 `packages/test/src/markdown-ct`。合并两套发现规则和页面初始化后，先用 `--list` 确认都能发现，再运行 Markdown、Bubble，以及 Markdown demo 的回归测试；检查 CT 专用 TypeScript 配置是否也覆盖 Markdown 用例。
- 构建与消费：以上游 `pnpm@10.34.5`、包 `exports`、Kit peer 依赖和 vanilla 构建为基础，保留 Markdown 导出和高级依赖的按需加载规则。先运行 `pnpm build:components`、`pnpm -F docs build` 和上游 `pnpm test:package-install`；再适配并运行 Markdown 浏览器消费检查。现有 `test-package-consumer.mjs` 核对 `pnpm@9.15.0`，不能原样套用到上游。包安装成功也不能单独证明 Markdown 样式和高亮在浏览器中正常。

## 生产收敛与发布验收

计划日期：2026-11-23。目标是产生可复核的发布候选，而非补足某个测试数量。本节是持续更新的执行规范。R1a–R1d 已按子阶段验收；R0、R1 和 R2 仍在进行中，不能由已通过的局部证据推断全部完成。

### 现状、缺口和执行位置

| 项目         | 已有证据                                                                                                                                                  | 下一轮必须完成                                                                                   |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| 单元测试     | 已有 138 项 unit，显式 scope 行/语句 98.15%、分支 95.20%、函数 97.24%；八个高风险文件逐文件 gate 通过                                                     | 其他自有逻辑按风险扩展；覆盖率仅代表配置中的文件，不能声称整个组件已有同等覆盖                   |
| 源码组件测试 | 2026-11-29 Shiki/Mermaid 候选完整 Chromium 为 79 passed、3 failed、2 opt-in skipped                                                                       | 修复真实 Bubble 三项失败；正式集成候选必须重新跑全套，focused 结果不覆盖整个套件                 |
| 跨浏览器     | 同一完整候选 WebKit 为 77 passed、5 failed、2 opt-in skipped；Shiki 两项旧失败已关闭，剩余 Bubble 三项及缺基线的两项截图测试                              | 三张 WebKit PNG 及 Linux 两浏览器基线均须建立并评审，正式集成后复验                              |
| 视觉         | 默认排版已修改，有固定截图和匿名 A/B 材料                                                                                                                 | 收齐三人独立评分；在真实 Bubble 集成后复验，不能只看独立组件                                     |
| demo         | 独立 Vite 项目已存在且使用源码 alias                                                                                                                      | 集成 worktree 的首页增强验收仍有数学懒加载失败待收口；验证端口与页面身份，再只迁移 demo 专属差异 |
| 构建消费     | 组件构建及 Vue 3.3.11/3.5.46 strict tarball consumer 通过；已验证 WASM/CSP/加载失败回退；Node/SSR diagnostic 明确记录入口失败                             | 最终 develop 集成包另行复验；Node diagnostic 通过不代表 SSR gate 通过                            |
| develop      | 有独立合并演练；历史演练解过 13 个冲突并跑过多项验证                                                                                                      | 重新确认上游目标；复核候选 diff 和 Kit CT 类型错误，完成正式集成及最终回归                       |
| CI           | 已有 Markdown 专用 unit/coverage/types、双 Vue consumer/build、双浏览器 source CT、demo E2E 和手动 Linux 视觉候选 workflow；CT/候选环境已对齐，尚未云执行 | 审核正式 Linux baseline；同 SHA 云执行与必选状态仍待后续授权                                     |
| 性能/安全    | 有 parser 微基准、chunk 试验和部分安全 CT                                                                                                                 | 补端到端性能预算、资源上限、iframe 外联/消息边界和失败注入                                       |

实施目录固定为 `/Users/song/Work/tiny-robot-markdown-comp`，分支 `feat/markdown-comp`；不为单测、demo 或评审再开同任务 worktree。`/Users/song/Work/tiny-robot-markdown-integration` 是已有 develop 演练，包含大量合并暂存内容及单独的未暂存 demo 修改。禁止整份复制暂存区、直接覆盖同名文件或对该目录执行无差别暂存/清理。需要复用其结果时，先记录源/目标 commit、staged/unstaged/untracked 清单，按目标文件当前版本逐项应用差异，验证后再决定是否清理源改动。

### 执行原则、优先级和交付定义

- 主 Agent 拆解任务、独立检视并验收；用户恢复实际编码后，由 GPT-5.6 Luna high 子代理实施。文档规划阶段不启动实施子代理。每阶段验收并更新状态后，做一次范围明确的本地提交；推送和正式发布遵循用户后续授权。
- `R0–R8` 是生产收敛阶段，避免与历史阶段 0–6 混淆。缺陷严重性使用 S0–S3：S0 为安全边界失效、宿主执行或敏感信息越界；S1 为内容错误/丢失、崩溃、关键交互不可用、安装契约不成立；S2 为明显视觉、局部功能或性能偏差；S3 为轻微问题。S0/S1 必须关闭；任何违反本轮必选门槛的问题不因标成 S2 就可放行。
- 每项测试登记为：已有且仍有效、需扩展、新增、条件适用或不适用。没有读过已有用例前，不把清单直接变成重复测试。新能力不是默认要求；先补契约与证据，再以失败为依据修改实现。
- 一项工作完成必须同时具备：预期契约、必要实现、失败前/后证据、主 Agent 检视、相关验证、文档状态和 commit。只有测试计划不算完成；只有 Agent 自报通过也不算验收。
- 发布记录必须为每个必选用例写下实际结果。条件项只有在能力未对外承诺且文档一致时才可记为 N/A；不得通过临时 skip、放宽断言或更新截图掩盖失败。已接受的低风险延期项须有负责人、影响范围和后续关闭条件。

### R0：冻结范围、证据和测试环境

**目标：** 让后续所有人验证同一组能力、同一个代码版本和可重现的环境。

**工作：**

1. 记录 feature HEAD、演练 HEAD、计划合入的 `robot/develop` SHA 和工作区状态。历史 `56e7e4ed4` 仅是当时的基线；执行时读取实际目标，不把“最新”写成永远不变的事实。
2. 清点公共 API 和默认配置：features、parserOptions 的优先级，default/bubble/article、两种代码块模式、两种高亮、流式预设、自定义组件/parser、HTML preview 的权限及启动方式。SSR 与浏览器支持矩阵当前无单一明确声明；R0 需要形成支持/不支持决策并同步文档，不能默认为已承诺 SSR 或 Firefox。
3. 在本节执行记录中冻结支持矩阵：Vue 最低/常用版本、Node 和 pnpm、浏览器版本、SSR 声明、CSP 部署约束、输入规模和允许语法。未决定项标为待定并阻断相关支持承诺。
4. 为下面的用例编号建立证据索引；记录现有 spec 对应哪条契约、缺什么分支、测试导入 src 还是 dist。相同 fixture 可以共享，断言应按责任层分开。
5. 测试服务使用独立端口、strictPort 和独立产物目录；验收运行关闭 `reuseExistingServer`，或校验页面中的工作树/commit 身份后才复用。远程图片和资源替换为受控本地 fixture，字体加载完成后截图。
6. 检查 Playwright runner、CT adapter、demo 的版本组合。当前 CT 两项精确为 1.62.0，demo 仍声明较宽的 `^1.40.0`；核对实际解析，避免转换器混用。锁定浏览器 revision、字体、OS、DPR 与 locale。
7. 决定依赖可复现策略。当前仓库忽略 lockfile，CI 使用非 frozen 安装；选择提交 lockfile 并冻结安装，或保存完整依赖快照与可复现安装材料。消费者仍另测 manifest 范围，不能用库自身的锁定替代消费者兼容。

**验收：** `--list` 能发现应有 Markdown/Bubble 测试；测试页面身份与目标分支相符；每项支持承诺有负责人和测试入口；没有把演练暂存内容混入本轮提交。R0 是文档/配置阶段，不必默认构建全部包。

**R0 记录（2026-11-23，初始盘点）：**

- 执行分支 `feat/markdown-comp`，初始 HEAD `06bcd8fa1`；`origin/feat/markdown-comp` 同 SHA。已有未提交改动仅为本路线和设计文档的生产计划，不得丢弃。
- develop 演练目录 `tiny-robot-markdown-integration` 的 HEAD 同为 `06bcd8fa1`，以当时本地 `robot/develop` 引用 `56e7e4ed4` 为合并基准；其 index 有 886 项 develop 演练暂存变更，另有 6 项未暂存变更和一张截图变化。该 index 不属于本阶段，不从中整体搬运或提交。
- 主功能 checkout 为 Node `v22.23.4`、pnpm `9.15.0`；feature 根包声明 pnpm 9.15.0，develop 演练根包曾改为 pnpm 10.34.5。当前 CI workflow 使用 Node 20、`pnpm install --no-frozen-lockfile`；仓库忽略 `pnpm-lock.yaml`，依赖快照尚未冻结。
- Vue peer 下限 `^3.3.11`。历史消费检查记录 Vue 3.3.11 有 `@vueuse/core/shared` peer 范围警告。当前 Playwright CT/runner 锁定 `1.62.0`，markdown-demo 声明 `^1.40.0`，需核对合并后安装解析及版本一致性。
- 当前已有 Chromium CT 源码 alias 与独立 WebKit opt-in 配置；默认普通 Playwright 配置仅 Chromium。生产 consumer 脚本仅打包验证功能分支当时的发布产物，需按合并后的 pnpm/包改写规则适配。
- Markdown CT `--list` 和 WebKit CT `--list` 已各发现 48 项/10 个 spec 文件；Page E2E config 的 `testDir: './'` 会发现整个 `packages/test` 下 Playwright 文件，执行 Markdown E2E 应显式指定 `src/markdown/index.spec.ts`，不能把所有 page tests 当成 Markdown 单测。
- demo 的 package range 是 `@playwright/test ^1.40.0`，当前安装实际解析为 1.65.1；`packages/test` 的 `@playwright/test` 与 CT adapter 为 1.62.0。此前 port 3399 被另一 Vite 服务占用，复用现存服务导致页面误测；demo 项目需要在 R0 修改/执行时用 strict port、独立产物目录及 workspace identity 检查，不能只靠设一个新默认端口。
- 支持声明初步决定：浏览器支持范围暂冻结为 Chromium 与 WebKit/Safari 行为路径，Firefox 需在发布前明确是否承诺；SSR 未找到组件级承诺，本次暂不扩大承诺，R0 结束前需通过文档/导入行为确认 client-only 或 SSR 兼容边界。
- 当前源码没有一般 URL protocol allowlist helper；现有 CT 用例使用 `javascript:` 内容验证降级边界。R1b 的 URL 单测前需由主 Agent 评审该策略是否适合抽成纯函数；不为覆盖率数字凭空重复引入一套与 DOMPurify/MarkdownIt 行为冲突的策略。
- 性能预算未量测确认；R5 的 10K p95 目标及 10% 回归触发值仍是待维护者确认的讨论值，不可作为已生效门槛。
- 初始账户/依赖和服务配置调查尚未完成全部版本锁定、`--list`、端口身份和语料清点，R0 状态仍为进行中。

**R0 测试责任映射（初稿）：**

| 覆盖面                                                     | 已有入口                                                                                              | R0/R1 处理边界                                                                                            |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| 静态 Markdown 基本语义、变体、组件覆盖、引用、alerts、脚注 | `tr-markdown-static.spec.ts`                                                                          | 保留浏览器 DOM 契约；parser adapter 增纯单测只验证 token→node 的消费属性                                  |
| raw HTML 开关与最终宿主净化                                | `tr-markdown-spike.spec.ts`、`tr-markdown-phase0.spec.ts`                                             | 保留浏览器净化执行/最终 DOM 断言；纯 attribute token 归一化可单测                                         |
| fence、incomplete tail、stream state                       | `tr-markdown-phase0.spec.ts`、`tr-markdown-phase1.spec.ts`、`tr-markdown-streaming.spec.ts`           | 纯 scanner/state helper 迁入 unit 并扩边界；流视觉和生命周期留在 CT                                       |
| token patch、grapheme 与队列调度                           | phase1 CT、动画 streaming CT                                                                          | patch/grapheme 已进入 R1a unit；scheduler 算法由 R1b 增 unit；Vue timer/lifecycle 仍由 CT 检测            |
| parse invalidation、adapter 并发、引用更新                 | `tr-markdown-phase2.spec.ts`                                                                          | 保留可控 Promise 和 parse count CT；增加纯 parser transform 合约，不重复组件装配                          |
| 代码高亮、复制、键盘滚动、HTML preview/source              | `tr-markdown-code-html.spec.ts`、`tr-markdown-phase4.spec.ts`                                         | source preservation、异步 stale request 与 iframe DOM 交互继续在浏览器测；纯 token/parser mapping 进 unit |
| Math、Mermaid、视频、图片画廊                              | `tr-markdown-rich-media.spec.ts`                                                                      | 动态模块失败、SVG/焦点/尺寸依赖真实 DOM，进入 CT/安全测试；算法工具可独立单测                             |
| Bubble、页面 smoke 与演示                                  | `packages/test/src/markdown/index.spec.ts`；独立 `packages/markdown-demo/tests/markdown-demo.spec.ts` | page E2E 只选 Markdown 文件；CT 与 demo 分别验证源码 alias；dist consumer 单独验证最终 tarball            |

**范围决策：** TinyRobot 当前文档只给出 Vue `^3.3.11` peer，没有 SSR 承诺或明确 Firefox 支持声明。生产验收按已明确的 Vue peer 下限/常用版、Chromium 与 Safari/WebKit 两条浏览器路径执行；不对外宣传 SSR 或 Firefox 支持。R6 必须检查 client-side import/use 在 Node 下是否会直接崩溃，并据结果确定是否需要写清 client-only 用法；若真实业务要求 SSR 或 Firefox，则在该能力被承诺前新增对应支持决策和验收矩阵。

**R0 仍未完成：** package manager 全仓目前无 lockfile 且 CI 使用非 frozen 安装，如何让最终 CI 依赖可复现属于跨仓库策略，暂列 R7 决策，不在 Markdown 单测提交里擅自改变。demo Playwright 依赖实际 1.65.1 与 CT 1.62.0 的不一致需在 R0 或 R7 收敛；服务 identity/strict port 需要由 demo 改动阶段落实。完成这些项并记录支持矩阵后，才能将 R0 标记完成。

### R1：独立单元测试与状态机契约

**目标：** 用快速、确定性的测试锁住自有算法，不依赖浏览器启动才能定位逻辑错误。

**工作：** 在组件包中增加 Markdown 专用 Vitest 配置，建议 `packages/components/vitest.markdown.config.ts` 和 `src/markdown/**/*.test.ts`，命令暂定 `test:markdown:unit`。复用现有工具链的版本约束，但配置只收集 Markdown；不将组件测试挪进 Kit。纯函数用 Node；需要 Vue 生命周期的 composable 使用可销毁 scope 或小型 harness。DOMPurify 和 iframe 的真实安全行为仍由浏览器验收。

| 编号 | 场景与输入                                                                                        | 必须断言                                                                               |
| ---- | ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| U01  | 空输入、空行、LF/CRLF/CR；反引号/波浪线 fence，0–4 空格缩进，长短闭合、非法尾随字符及 info string | scanner 的范围/偏移正确；代码体不误闭合；与声明支持的 markdown-it 围栏语义相符         |
| U02  | 对短围栏语料遍历每个 JS 字符串切分点；长语料用固定随机种子分片                                    | 无丢字/重复；stable 与 tail 可还原原文；finalize 后语义等价                            |
| U03  | append、清空、插入、删除、非前缀替换、快速连续 rewrite、active 反复切换                           | patch/reset 结果符合转换表；旧队列不跨回答泄漏；完成态不残留临时节点                   |
| U04  | 假时钟控制 smoothing/reveal/scheduler；后台暂停后恢复、取消、scope dispose                        | 顺序确定、队列收敛、任务取消有效；dispose 后无更新；测试不依赖真实延时                 |
| U05  | 中文、标点、emoji、ZWJ、组合附加符；跨 JS 切片边界                                                | 动画按约定 grapheme 显示；原文和最终复制不损坏；记录无 Intl.Segmenter 环境的回退       |
| U06  | token→node：列表 start=0/3、嵌套、任务列表、表格对齐、代码语言、引用/脚注、转义                   | 只断言消费契约所需的节点属性；定义支持子集，不复制整个第三方 parser 的快照             |
| U07  | 同内容改变展示选项/引用元数据；改变语法开关/adapter；异步解析逆序完成、reject、卸载               | parse count 与依赖边界正确；原始节点不被引用变换污染；只有当前请求提交；错误不冒充成功 |
| U08  | 链接、图片、视频、citation URL：大小写、空白/控制字符、实体编码、相对 URL 与危险协议              | 统一策略的允许/拒绝结果明确；覆盖 parser 外输入；最终 DOM 仍由 SEC01 检查              |
| U09  | 高亮请求 guard：源码/语言/主题/引擎/开关变化、空代码、卸载，Promise 逆序或拒绝                    | 新源码立即可读且不显示旧源码高亮；同源码过渡遵循契约；过期结果不提交                   |
| U10  | citation 多次应用/清空/重复索引，footnote 重复引用、HTML preview config、纯工具转换               | 不累积包装、不篡改输入；危险属性不流入下一层；配置优先级有例子                         |

**覆盖率标准与验收：** 覆盖率只针对本阶段定义的 Markdown 可执行逻辑源码，不把覆盖率当作行为正确、安全或 UI 可用的替代证据。R0 先生成并保存未改动基线；不因旧代码当前低覆盖而伪造“历史达标”，但不得让本次新增逻辑降低基线质量。

| 范围                                                                                                                     |                                         发布目标 | 处理方式                                                                                                           |
| ------------------------------------------------------------------------------------------------------------------------ | -----------------------------------------------: | ------------------------------------------------------------------------------------------------------------------ |
| 本次新增/实质修改的可执行 Markdown 逻辑                                                                                  | statements、lines、functions ≥90%；branches ≥85% | 对不能合理执行的 defensive branch 写明原因；关键分支必须有断言，不因数字达标跳过审查                               |
| 高风险核心逻辑：fence scanner、patch/diff、队列与调度、异步结果 guard、URL allow/deny policy、parser token→node 语义转换 | statements、lines、functions ≥95%；branches ≥90% | 采用表驱动边界、fake clock/deferred Promise、固定 seed 分片；恶意输入/拒绝/取消/失效分支必测                       |
| 整体 Markdown 可执行逻辑（纳入覆盖率的源码范围）                                                                         | statements、lines、functions ≥80%；branches ≥75% | 作为基线与趋势门槛，不用新增大量低价值测试追高数字；整体未达标时先报告基线与缺口，新增代码仍须满足本次新增逻辑门槛 |

覆盖率范围包括可由 unit 直接测的 Markdown `stream/`、parser 转换器与安全策略、纯工具和异步 guard；将可执行 Vue setup/composable 纳入 instrumented 范围时，必须有相应 CT/lifecycle 覆盖。排除 `.d.ts`、类型定义、生成产物、fixtures、测试文件、样式、纯 re-export/ barrel，以及只有通过真实浏览器有意义的 Vue template/DOM 分支；排除项须在配置中明确，不得为达标临时扩大排除范围。CT/E2E 不混进 Vitest unit 百分比，应在对应测试层独立列出结果。

**验收：** 上述实际适用算法有关键分支测试；已修 bug 先确认测试能捕捉错误再修复。短语料切片遍历与随机测试均输出可复现输入/seed。快照不代替语义断言。R1 建立覆盖率报告、稳定的 include/exclude 和阈值；阈值对本次代码修改生效，coverage 低于门槛的新增/修改代码不能合并。若整体历史基线低于目标，记录文件级基线与增量计划，后续只允许保持或提高，不以一次性重测宣称全项目达标。补测后只跑相关 unit、组件类型检查及受影响 CT，不默认重跑所有构建。

### R2：功能契约、异常和集成回归

**目标：** 保证真实 Vue DOM、公共配置和业务接入与单测假设一致。

| 编号 | 必选浏览器场景                                                                           | 断言与失败注入                                                                                                    |
| ---- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| C01  | 中英段落、软/硬换行、H1–H6、强调/删除线、引用、嵌套列表、任务列表、表格、行内与缩进代码  | 语义 DOM、编号、alignment、空内容更新、原文转义正确；以共享语料定位具体节点                                       |
| C02  | 每项 feature 的默认/关闭/开启；布尔与对象配置；运行时切换                                | 开关与文档一致；无残留节点/监听器；关闭重型功能不触发其运行时加载                                                 |
| C03  | overlay/full、展开/折叠、语言别名/未知语言、Highlight.js/Shiki、主题切换、自定义 actions | 精确代码文本；复制含缩进/换行；成功和拒绝反馈；默认 actions 兼容；旧着色不覆盖新内容                              |
| C04  | KaTeX/Mermaid 合法与非法输入、模式切换、多实例并行                                       | 有可读 loading/error/source fallback；加载/渲染失败不删后续段落；旧图/公式结果不能覆盖新内容；SVG/DOM id 不串实例 |
| C05  | HTML preview/source、copy/download、auto/live/defer、超限、快速改写                      | preview 用派生副本，source/copy/download 仍等于 fenced 原文；流式策略可预测，卸载/关闭后不继续更新                |
| C06  | 图片加载失败、慢加载、打开 gallery、切换、Escape、关闭；视频非法源/加载失败              | 布局、alt/说明和回退可理解；当前项正确，焦点按约定恢复，监听器/滚动锁释放                                         |
| C07  | citations、脚注回跳、alerts、thinking/artifact、颜色预览、自定义组件/props/hook/context  | 默认及覆盖路径都遵循契约；多文档 id 唯一；context 响应更新；扩展异常不会显示旧结果冒充当前内容                    |
| C08  | `parserOptions` 与 features 冲突配置、custom adapter 返回/拒绝、长时间 pending、组件复用 | 明确优先级和失败状态；只提交最新结果；组件状态不跨实例泄漏                                                        |
| I01  | Bubble 默认文本路由、显式 markdown、逐消息 contentAttributes、混合内容及尾随普通文本     | 真实正文与配置来自正确内容项；普通文本回退保留；新增 Markdown 不改变其他 renderer 选择                            |
| I02  | 两条消息分别生成/重写；一条关闭高级功能；移除并重新插入组件                              | 状态、图表、引用、焦点和配置不串消息；卸载清理；真实 Bubble 宽度约束有效                                          |
| I03  | docs 示例与独立 demo，各入口刷新/深链/切换案例                                           | 控件、源文、组件 props 和说明一致；demo 无隐藏样式修饰默认；延迟案例实际进入视口且渲染成功                        |
| I04  | 打包后的业务接入：主题 provider、全局 reset/CSS 并存、多组件同页                         | 未意外改变宿主样式；默认排版不要求额外手写 CSS；文档所需 CSS 导入完整                                             |

**实现方式：** 扩展现有 CT/story，避免把所有场景堆在一个超长测试。异步引擎用可控制的 deferred loader；浏览器网络/资源异常使用 route 或本地失败服务。`expect.poll` 等待明确状态，禁止无条件 sleep。记录 pageerror、unhandled rejection、console error 和异常请求；预期失败也要精确匹配，不能全局忽略。

**验收：** 每个声明能力至少有正常、关闭和适用的失败路径；每次修复有最小回归。单独运行及套件运行均可通过，不依赖顺序。语义等价比较忽略无业务意义的实例 ID，但仍单独断言 ID 唯一性和锚点可用。

### R3：安全边界、资源上限和可信扩展

**目标：** 不可信 Markdown 不能取得宿主权限，预览权限和外联行为符合产品声明。

本阶段先画输入→parser/transform→renderer→DOM/iframe 的数据流，列出每个 URL、innerHTML、SVG、srcdoc 和业务 hook 的信任边界。已安装 DOMPurify 不等于所有路径都已被净化；默认 sandbox 不等于网络隔离。

| 编号  | 测试设计                                                                                                                                 | 通过条件                                                                                                             |
| ----- | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| SEC01 | Markdown URL、raw HTML、citation、视频、图片、adapter attrs，覆盖 `javascript:`、编码/控制字符变体、事件属性、危险 SVG/MathML 和畸形嵌套 | 最终宿主 DOM 无可执行 payload；不依赖 parser 的单一防线；安全 URL、相对链接和普通公式不被误删                        |
| SEC02 | 净化后再经过节点转换、自定义节点属性处理，构造会重新引入危险属性的样例                                                                   | 最终注入边界策略仍有效；不把业务主动编写的恶意 Vue hook 当作内容净化可解决的威胁                                     |
| SEC03 | HTML preview 内脚本尝试访问 parent DOM、宿主 storage、顶层导航/弹窗；检查自定义 sandbox 危险组合                                         | 宿主权限不可得，权限策略与 API 一致；测试在隔离浏览器中执行，不含真实凭据；允许的 iframe 内脚本不误判为宿主 XSS      |
| SEC04 | iframe 图片/字体/script/fetch/form 指向本地 canary 服务；比较默认和授权模式                                                              | 先决定网络策略再断言：受限模式禁止的请求为零，授权模式只发生声明允许的请求；DOMPurify/sandbox 不能当作阻止外联的证据 |
| SEC05 | 第三个 iframe/另一个 Markdown 实例伪造高度消息；错误 source/id/type，NaN/Infinity/负数/超大值，高频消息及卸载后消息                      | 仅当前 frame 的合法有界高度生效；无跨实例修改、尺寸抖动或监听器泄漏                                                  |
| SEC06 | KaTeX 危险命令/宏展开、Mermaid HTML/链接及 scriptable SVG；引擎失败和再次渲染                                                            | trust/securityLevel 不放宽；不突破宿主净化和导航策略；保留可读源码回退                                               |
| SEC07 | 巨大代码块、深层嵌套、超宽表格、海量节点/脚注、复杂公式/图表、巨大 preview                                                               | 记录时间、内存和阻塞；在支持上限内可用，超限按冻结的策略提示或降级，不死循环、不静默截断复制原文                     |
| SEC08 | 复核直接/传递依赖版本、安全公告、许可证、动态资源来源                                                                                    | 可达路径上的未处置高风险问题阻断；误报/不可达有依据；升级后重跑相关契约及产物测试，不能只写“使用最新版”              |

**预期修改：** 视审查结果收窄 sandbox 覆盖，删除无必要 forms/modals 权限，或增加受限预览/CSP 策略；检查窗口消息来源及数值钳制；补 URI 策略遗漏；给复杂输入明确限制和回退。是否允许脚本、是否交互后启用以及何种外联属于产品决策，在 R0/R3 记录后实施，不能由测试作者临时猜测。

同步主线程 parser/高亮即使包一层 Promise 超时也不会停止阻塞。只有性能数据证明必要时才选择输入限制、纯文本降级或 worker；不要先搭通用 worker 平台。

**验收：** 安全 fixture 在发布 Chromium/WebKit 路径执行；宿主 XSS、跨实例/宿主权限越界或违反已定外联策略任一成功即不通过。保留输入、实际 DOM/权限错误/请求日志及定位，不上传业务原文。依赖扫描结果与手工边界检视一起评审。

### R4：UI 对齐、独立演示与无障碍

**目标：** 默认就有统一的 TinyRobot Markdown 效果，达到可读、精致、可交互的体验；界面差异有设计依据而非第三方默认样式的偶然结果。

**UI 设计与实施：**

1. 列一张节点设计表：正文、H1–H6、段落/块间距、列表层级、引用、表格、inline code、代码工具栏、alerts、脚注、citation、图表/公式/预览和错误态。记录 font/line-height/spacing、边框/背景/对比度、交互与主题 token；缺失值在现有 `markdown.less` 与主题系统收敛，避免新增大量公共 props。
2. LobeUI 参照固定仓库 commit 和样例。先看双方原生默认，再固定内容、字体、宽度和字号观察结构/密度；分别指出差异来自容器、token、节点结构、高亮调色或交互。只对有证据的差距修改，不以换 parser 代替排版设计。
3. demo 按基础语法、代码、高级块、流式、主题/变体、Bubble 和边界案例组织。每例说明目标、使用实际 props、可查看源文；默认模式不覆写字号/间距。高级功能独立懒加载，数学案例的验收等待其可见且实际渲染，不盲等 DOM。
4. 整理字体和平台基线；区分宿主 CSS reset 与真实产品主题。macOS 不能直接批准 Linux 像素基线。截图更新必须附差异原因，几何和交互断言不能因更新图片而删除。

| 编号 | 验收范围                                                                               | 标准                                                                                                                               |
| ---- | -------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| V01  | standalone 的 default/bubble/article；真实 Bubble；light/dark；375px 与 720px 内容宽度 | 默认核心语料逐组合截图；适用节点无截字/遮挡；层级、中文可读性、列表和表格密度一致                                                  |
| V02  | 320px 及 1280px 外层视口、长 URL/不可断串、中文长标题、嵌套列表、宽表格/代码           | 页面 scrollWidth 不超过 clientWidth（允许 1px 测量误差）；指定局部滚动区可达；不是全局 overflow:hidden 掩盖问题                    |
| V03  | 用户系统字体/字号变化、200% 文本缩放及重排检查、动态主题切换                           | 信息和操作不丢失；代码/表格可按适用条款局部滚动；图标和焦点/边界仍可辨                                                             |
| V04  | 流式 basic/animated：未闭合、闭合、rewrites、finalized；高级块 loading/error/source    | 不显示旧内容、不连续闪跳；最终排版与静态一致；截图/录屏覆盖转换而不只拍完成态                                                      |
| A01  | Tab/Shift+Tab/方向键/Enter/Space/Escape，普通/缩进/full 代码及 HTML/Mermaid 源码区     | 焦点可见且顺序合理；滚动区可操作；隐藏/折叠内容不进入序列；不劫持组合键或子控件按键                                                |
| A02  | 图库/弹层打开、切换、关闭，多个实例                                                    | 有名称和适当的对话框语义，适用时焦点限制在弹层；关闭回到触发点，滚动锁释放；不生成不可退出的键盘陷阱                               |
| A03  | 图片替代文本、代码/表格区域名称、复制反馈、脚注与 citation、错误状态                   | 名称/角色/状态可感知；重复 ID 不破坏读屏和回跳；流式不逐 token 宣读、不抢焦点                                                      |
| A04  | axe-core 扫描 + VoiceOver/Safari 人工走查，必要时用 NVDA/Chrome                        | 适用 WCAG 2.2 AA：普通文字对比度 4.5:1、大字 3:1，必要非文本控件边界 3:1；重点交互、重排和状态通过。扫描为零不等于完成全部人工验收 |
| A05  | reduced motion、关闭动画、动画中切换系统偏好                                           | 内容与 active/tail 状态保留，reveal 动画按策略停用；不会因减少动态效果丢文本                                                       |

**三人盲评：** 沿用历史阶段 3 的匿名 A/B，每人独立对中文可读性、层级/间距、列表/表格、代码、主题一致性打 1–5 分并标注问题。固定版本、图片条件及揭晓顺序；至少 3 份有效评分。建议采用“各维度中位数不低于 4、无未解决严重可读性/交互问题”作为绝对目标，在看分前由维护者确认。相对提升仅供选择，不能用平均总分抵消某一维度明显退步。记录少数意见和取舍，必要时修订后重评受影响样例。该评分门槛是建议值，尚未被用户确认或执行。

**验收：** 节点设计表、无污染 demo、前后截图、键盘/读屏记录和三人评分齐全；在实际 Bubble 检查页面及局部区域的滚动宽度。视觉阶段必须由人确认，Agent 不代填评分。

### R5：性能、体积与长时间运行

**目标：** 明确支持多大内容、多久可见、多久响应，以及高级功能真实下载成本。

**固定量测集：** 1K/10K/50K 字符中英混排，包含代码/宽表格/引用的复杂版本；100K 与更深嵌套作为探索性压力场景，R0 再决定是否进入正式支持范围。分别测静态、2/10/30 次每秒追加、burst、非前缀改写、10/50 条历史消息加一条生成消息。字符量、字节量和节点量分别记录，不混用。

| 编号 | 量测                                                                  | 验收方法                                                                                                                               |
| ---- | --------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| P01  | parser 次数/耗时、单次 DOM 更新、从内容更新到首个正确可见帧的 p50/p95 | 同机同浏览器，预热和冷启动分开；每组至少 20 个独立有效采样，发布报告记录原始数据，不只报最好值                                         |
| P02  | 首次文本/高亮可见、语言/引擎/主题切换                                 | 冷缓存、本地受控网络与约定的慢网配置分开；原文先可读，着色不阻塞基本内容；未知语言不无限等待                                           |
| P03  | 长任务和输入响应                                                      | 浏览器 trace 定位 >50ms long task；受支持常用场景无持续卡顿；超过预算定位到 parser/highlight/DOM/动画，后再选择优化                    |
| P04  | initial JS/CSS gzip、首次代码与各高级功能的新增请求和累计成本         | 在没有 demo manualChunks 的最小消费者中记录请求依赖图；纯文本、首代码、KaTeX、Mermaid、Shiki 分场景比较；库输出总和不当作首屏          |
| P05  | 100 次切换/打开关闭/重写/卸载，持续流式运行 10 分钟，多实例           | 监听器、定时器、观察器和队列可清理；支持工具下观察 GC 后内存趋势，排除有界缓存；缓存按条数与实际大小检查，不把 GC 前增长直接认定为泄漏 |
| P06  | 超限输入与依赖慢/失败                                                 | 不死循环；按策略提示/纯文本回退；资源上限不会静默破坏复制；Promise 超时不误报已终止同步计算                                            |

**预算制定：** 当前已记录简单 Node parser 微基准和局部 chunk 数据，不能直接给出浏览器端到端性能保证。R0/R5 先记录参考机、浏览器、低性能环境/CPU throttling、网络参数和支持输入，再在优化前冻结预算。建议起始讨论值为：常用 10K 混排文本温态首次正确内容 p95 ≤200ms、稳定流式更新可见延迟 p95 ≤100ms；同口径关键指标和 gzip 超过基线 10% 时触发评审，不能自动视为允许。50K 场景、冷高亮和各高级功能单独定绝对预算。以上均为待量测/待确认的建议，不是当前性能结论，也不能在看到候选数据后随意抬高。

预算冻结记录需填：场景/输入规模、设备与浏览器、冷/温/网络、统计方法、绝对上限、允许增量、基线和确认人。没有预算确认时可以完成测量和优化建议，不能标记性能门槛已通过。若 parser 非瓶颈，不引入块缓存；缓存须另外通过跨块引用、脚注和 rewrite 失效用例。

### R6：代码检视、兼容和正式集成

**目标：** 审查最终实现与上游交界，确认对外声明在实际安装和浏览器中成立。

**检视按数据流进行：**

| 检视面          | 必须回答的问题                                                                       | 交付物                             |
| --------------- | ------------------------------------------------------------------------------------ | ---------------------------------- |
| 公共 API/默认值 | 新增、废弃及优先级是否清楚？类型/文档/运行时是否一致？内部节点协议是否被过度承诺？   | API 差异表、类型消费者编译结果     |
| parser/renderer | 语义属性是否完整？transform 是否修改共享节点？自定义 adapter 的信任边界？            | 输入→节点→DOM 追踪及对应 spec      |
| 状态机/并发     | 哪个状态是事实来源？每条请求和队列由谁失效？卸载如何清理？多实例 id/cache 是否隔离？ | 状态转换表、竞态和生命周期证据     |
| 安全            | 每个 URL/HTML/SVG/srcdoc 的最后防线？预览权限/网络策略？业务扩展边界？               | R3 评审结论和未关闭问题            |
| 样式/交互       | 是否依赖 demo CSS 才正常？深色原生控件、长内容和焦点为何这样表现？                   | R4 默认截图和实测几何              |
| 包/依赖         | imports/exports/CSS/peer/external/lazy 是否在产物中成立？Vue 下限安装是否契约一致？  | tarball 清单、严格安装、请求记录   |
| 可维护性        | 重复规则、过宽 watch、静默 catch、无界缓存/调度、测试专用生产分支？                  | 必要的局部简化；不做无证据的大重构 |
| 测试质量        | 用例能否因目标错误失败？是否依赖顺序/真实网络/固定 sleep？skip/retry 是否掩盖问题？  | 缺口清单、可复现失败和处理结果     |

主 Agent 以最终 diff 独立检查关键实现和证据，不仅复述编码 Agent 报告。审查输出包括位置、触发条件、影响、严重性、修复/接受决定和回归编号。全量发布检视不代替每阶段的小范围 review。

**浏览器与环境矩阵：**

- Chromium 和 WebKit：完整 Markdown CT、核心 Bubble 集成、安全、键盘和默认视觉。WebKit 的已知 Shiki notation 差异必须关闭或明确改变承诺；普通高亮正常不能代替 notation 验收。
- Firefox：若在组件库支持范围内，增加 CT 或真实消费者主流程、安全和键盘验收；工具无法覆盖时记录实际浏览器人工验证及范围。不得默默不测却宣称所有现代浏览器等价。
- 真正 Safari/macOS 与触屏设备：WebKit 自动化之外，人工检查焦点、剪贴板权限、局部滚动、100%/200% 缩放；若承诺移动 Safari，至少一台真实 iOS 设备验证。模拟移动 viewport 不等于设备验证。
- Vue：声明下限 3.3.11 与选定常用版本，分别装包编译和浏览器验收；核对整个依赖图只用一份 Vue。当前 VueUse peer 冲突要通过依赖调整或正式修改兼容声明解决，不以全局 suppress/强制覆盖作为唯一验收依据。
- Node/pnpm：采用正式合并后的仓库声明，兼顾对外承诺的受支持 Node 版本。旧功能分支 pnpm 9.15.0 与演练 pnpm 10.34.5 的脚本不得直接混跑。
- SSR：先冻结是否支持。支持则测 Node 导入不访问 window/document，输出语义、安全降级与 hydration 一致，动态功能在客户端恢复；不支持则写明 client-only 接入，不据 docs build 推断支持。

**正式集成：** 先复核已有演练中每项冲突解决和 demo 差异；以用户可见的 feature worktree 为最终目标，保留上游 Bubble resolver、窄屏布局、键盘交互、两套 CT 发现规则与类型范围、Kit peer、exports 和发布脚本。修复 CT 类型检查中 Kit `status`/`data` 错误前确定问题归属，不通过排除文件绕过。功能级验证结束后再将目标上游整合到发布候选，重跑全部受影响门槛；若期间上游又变动，记录是否需要再次同步，避免无限追逐新提交。

**验收：** 合并无未解决冲突；类型检查、全部支持的浏览器路径、严格 peer 和独立检视通过。源码测试和打包消费分别报告。影响整个库的兼容调整单列变更范围，不能藏在 Markdown 样式提交里。

### R7：CI、打包消费者与发布候选

**目标：** 在干净环境对最终候选自动执行验收，并确保用户拿到的包可用。

**CI 分层：**

1. PR 快速层：受影响类型检查、Markdown unit、Chromium CT、必要 Markdown/Bubble/demo E2E；先显式 `--list` 或报告发现数，防止目录调整后零测试通过。新增 Markdown CT 和 demo 必须有实际 job 调用，不能认为 `pnpm test` 自动包含。
2. 发布/集成层：支持的跨浏览器、安全、固定环境视觉、组件依赖构建、docs/demo 生产构建、打包安装与浏览器消费者。性能在稳定 runner/参考机独立量测，不在波动的共享 CI 里硬判未经校准的毫秒值。
3. 周期/手工层：复杂压力、长时间内存、真实 Safari/iOS、人工视觉/读屏。每个发布候选必须有适用记录，不因不在每次 PR 运行而永久跳过。
4. CI 安装浏览器和 OS 依赖；产物按 commit/job/browser 分目录。保留日志、JSON/JUnit、trace、截图 diff、bundle/request 数据；发布前审查所有 retries、skips、预期失败和新增 console/network 错误。关键失败不能靠重试转绿结案。

| 编号 | 消费验证                                                      | 通过条件                                                                                                    |
| ---- | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| B01  | 构建组件及其必需依赖，pack 后检查 tarball/exports/.d.ts/CSS   | 无 workspace:* 残留；入口和样式文件存在；受支持的根/子路径在真实 consumer 编译；不把源码 alias 当作安装证据 |
| B02  | npm/pnpm 按仓库发布规则安装；Vue 下限/常用版；严格 peer       | 不依赖 monorepo 隐式 hoist；依赖完整、无重复 Vue、无未解释的 peer 冲突；当前范围问题闭环                    |
| B03  | 最小 Vite 消费者构建并运行生产预览                            | 正文、列表编号、Bubble、主题、代码复制、图表/公式/预览/画廊按承诺工作；静态资源路径正确，无未处理页面错误   |
| B04  | 纯文本→代码→语言→Shiki/KaTeX/Mermaid，慢网/404/chunk 加载失败 | 实际请求证明按需；未用功能不下载；加载失败时原文可用；CSS/字体随能力正确出现                                |
| B05  | docs 与独立 demo 生产构建并用 preview 验证                    | 文档契约与 API 一致；刷新/深链可用，数学懒加载和默认样式正确；demo 源码 build 与 dist consumer 分开报告     |
| B06  | 对有声明的消费者环境增加 smoke，如 SSR/特定 CSP               | 只检验实际承诺的环境；不新增无需求平台，也不把未测环境写成已支持                                            |

**验收：** 在同一候选 SHA 上通过所有必选 jobs 和消费者检查；CI build artifact 必须来自同一 SHA，防止下载旧包。测试日志中的 installed versions 与依赖快照对应。dist/构建配置/生产依赖变化后重建及重跑相应 consumer；仅改文档不默认重跑构建。

### R8：预发布、业务试用、正式交付与回退

**目标：** 验证真实项目的组合样式、内容和部署约束，产出可发布结论。

1. 按现有发布流程产出预发布包，版本和候选 SHA 一一对应；发布动作按用户授权执行。消费验证先在本地 tarball 完成，不能用“等待发布”跳过预检。
2. 选择至少一个真实 TinyRobot 聊天业务接入，优先覆盖目前混用 renderer 的场景；记录原 renderer→TrMarkdown 的 props/CSS/主题/流式接入差异和回退方式。业务语料脱敏，不把私有会话加入公开 fixture。
3. 预定一次完整的业务使用周期（例如 1–2 个工作日，执行前确认）：多轮对话、重新生成、长回答、主题切换、窄屏、代码复制、图表/公式、断网/加载失败。问题按同一缺陷表处理。
4. 使用受控诊断收集匿名错误类别、功能和耗时；默认不采集原文、代码、私有链接或完整 DOM。组件不内置向外发送内容的诊断服务。
5. 形成发布记录：能力及默认开关、支持矩阵、预算和实测、三人评分、检视结论、已知限制、完整证据索引、变更说明、迁移示例、回退版本和负责人。
6. 试用出现 S0/S1 或必选门槛回归即停止推广，按问题范围关闭高级能力/回退先前包并修复；改变包内容后生成新候选，重跑相关门槛，不能复用旧 SHA 的最终签收。

**最终准入：** R0–R7 必选项通过、R8 试用完成且无未关闭发布阻断项；视觉/业务/主 Agent 检视分别留下实际结论。该流程提高可信度，不承诺测试穷尽所有输入或生产绝不会出现缺陷。

### 测试组合与避免组合爆炸

| 层级    | 必测组合                                                                         | 可按风险抽样的组合                                       |
| ------- | -------------------------------------------------------------------------------- | -------------------------------------------------------- |
| 单元    | 分支、边界、时序、固定 seed；不依赖主题/浏览器                                   | 长语料随机分片扩大采样                                   |
| 静态 CT | 语法/feature 每项正常、关闭与失败；默认与覆盖入口                                | 每种语法与所有外观 props 的笛卡尔积                      |
| 流式 CT | basic/animated；append/rewrite/reset/finalize；默认/受控异步竞态；reduced motion | 各预设在全部语法上逐组合；先覆盖 preset 本身及最危险交互 |
| 安全    | 所有宿主注入/URL/iframe 路径，发布 Chromium/WebKit；新增危险路径不抽样           | 大 payload 的扩展集合                                    |
| 视觉    | V01 的核心静态语料全组合；高级块至少深浅主题、窄/宽                              | 高级块与所有无关 props 的全组合                          |
| 消费    | Vue 下限/常用版；核心静态与高级动态加载；正式包管理器                            | 未承诺的任意打包器/框架                                  |

优先交叉高风险对：rewrite×异步高亮、窄屏×真实 Bubble、dark×原生 task checkbox、低版本 Vue×gallery/生命周期、HTML preview×streaming、引用/脚注×文档重写。任意发现缺陷的组合升级为固定回归，不再只是抽样。

### 验证命令与执行次序

以下是在当前功能分支存在的入口；合并前后必须重读 package.json/配置确认别名与脚本，执行记录保存实际命令。命令块是未来运行清单，本次仅编写文档，没有执行。

```sh
# 先做发现检查，再执行；Chromium CT 是源码 alias。
pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --list
pnpm -F tiny-robot-test exec playwright test -c playwright-ct.webkit.config.ts --list
pnpm -F @opentiny/tiny-robot type-check
pnpm -F tiny-robot-test exec vue-tsc --noEmit
pnpm -F @opentiny/tiny-robot-markdown-demo type-check

# R1 已建立单元与 coverage 入口；覆盖范围见阶段记录。
pnpm -F @opentiny/tiny-robot test:markdown:unit

# 源码组件行为；运行前使用 R0 冻结的端口、浏览器和字体。
pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1
pnpm -F tiny-robot-test exec playwright test -c playwright-ct.webkit.config.ts --workers=1

# 页面集成与独立 demo：先修正服务身份检查/禁止误复用。
pnpm -F tiny-robot-test exec playwright test src/markdown/index.spec.ts --workers=1
TINY_ROBOT_MARKDOWN_DEMO_PORT=3400 pnpm -F @opentiny/tiny-robot-markdown-demo test --workers=1

# 源码验证通过后，发布候选再验证产物；构建含所需工作区依赖。
pnpm build:components
pnpm -F docs build
pnpm -F @opentiny/tiny-robot-markdown-demo build
node scripts/test-package-consumer.mjs
TINY_ROBOT_CONSUMER_VUE_VERSION=3.3.11 node scripts/test-package-consumer.mjs
git diff --check
```

补充约束：

- 当前 consumer 脚本硬校验 pnpm 9.15.0；正式集成前适配为合并后的包管理器和依赖 pack 范围，不为了跑旧脚本降级上游工具链。
- `pnpm test:package-install` 为 develop/演练侧入口，当前功能分支尚无该根脚本；合并后确认存在再运行。发布脚本测试和其他受影响组件测试也按上游规则保留。
- source CT、页面 E2E、demo（即使生产构建）均需检查 alias，不能默认代表 dist。最终发布证据必须包含脱离 monorepo 的 tarball 消费者。
- SSR/Firefox/安全/性能的新入口在对应阶段实现后登记实际命令；不提供看似已存在的虚构脚本。检查 lint 使用不带 `--fix` 的窄范围命令；根 `pnpm lint` 当前会自动修改文件，不作为只读验收默认入口。
- 先 unit/窄范围 type-check/受影响 CT，后完整回归、构建和 consumer。通过后只有新改动、失败或未解决风险才重跑；最终候选收齐一次完整、同 SHA 的验收证据。

### 发布阻断项与完成清单

| 门禁              | 必须满足                                                                                                         | 当前状态                                                                                                      |
| ----------------- | ---------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| G0 范围/可复现    | 支持矩阵、依赖快照、原文/预览信任边界、性能预算、服务身份冻结                                                    | 待执行                                                                                                        |
| G1 单元/功能      | U/C/I 适用用例通过；修复有回归；新增逻辑覆盖率达标；整体覆盖率达到目标，或对既有缺口有已批准且不下降的分阶段计划 | 156 unit、核心逐文件 gate 与队列/profiler gate 已通过；真实 Bubble 失败、其他逻辑覆盖范围和最终全套验收未关闭 |
| G2 安全           | SEC 全部适用路径通过，预览权限/外联策略明确，无可达未处置高风险缺陷                                              | 待专项审查与执行                                                                                              |
| G3 UI/无障碍      | 设计表、固定截图、真实 Bubble 几何、键盘/读屏、三人盲评完成                                                      | 自动化有部分基线，人工评审待完成                                                                              |
| G4 性能           | 冻结预算后，支持规模内延迟/体积/资源/稳定性达标                                                                  | 待端到端量测与预算确认                                                                                        |
| G5 检视/兼容/集成 | 独立检视结案；develop 集成、WebKit 差异、Vue peer 和 CT 类型问题收口                                             | Vue 3.3/3.5 strict consumer、Shiki WebKit 已通过；正式集成、Bubble 与最终检视未关闭                           |
| G6 CI/产物        | 所有必选 jobs 对同一 SHA 通过，tarball 安装/生产运行和懒加载成立                                                 | 本地组件构建/双 Vue 消费已通过；CI 未云执行，正式截图基线和最终集成候选待验收                                 |
| G7 业务/发布      | 实际业务试用、文档迁移、已知限制和回退材料完整                                                                   | 待执行                                                                                                        |

只有 G0–G7 完成，才能将本路线写为“可建议正式发布”。不以通过率、测试总数或完成百分比替代门禁；一个必选安全或兼容项失败就不能宣布就绪。对不准备交付的可选能力，可正式收窄导出/文档与支持矩阵，并验证安全回退后重新验收；不得继续承诺完整功能却把已知失败记为可忽略。

### 下一轮执行状态与证据模板

| 阶段 | 状态     | 下一步                                                                                                                                                      |
| ---- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R0   | 进行中   | demo 身份防串测已落地，Playwright runner/CT adapter 已对齐 1.62.0；依赖可复现策略、完整支持矩阵和全套服务证据仍待确认                                       |
| R1   | 部分完成 | 核心逐文件 95/90 gate、队列/profiler 95/90 gate 和高亮 90/85 gate 通过；156 项 unit 通过；显式 scope 行/分支/函数为 98.19/94.66/97.74%；整体未结案          |
| R2   | 进行中   | parser/highlight reject、KaTeX/clipboard/队列生命周期及 Mermaid 配置隔离已验收；四实例隔离/卸载重挂与10分钟长跑双浏览器通过；GC后资源趋势与集成仍待         |
| R3   | 进行中   | 直接 KaTeX 已升至 0.18.2；Mermaid core 当前动态解析传递 KaTeX 0.16.47，需评估修复版本替换；meta refresh/用户导航与依赖安全仍未结案，SEC04/G2 未通过         |
| R4   | 进行中   | axe 浅/深主题、交互命名、公式和错误态及私有颜色覆盖双浏览器通过；真实 Bubble/LobeUI 同语料运行态校准、读屏/缩放人工走查及三人盲评尚待                       |
| R5   | 进行中   | profiler有限窗口与双浏览器10分钟长跑通过；basic/animated分段诊断揭示WebKit长段落rewrite约3秒风险；SLO、稳定runner及GC后资源趋势仍待                         |
| R6   | 进行中   | Vue 3.3/3.5 strict consumer 与 VueUse 兼容已验收；Node 边界明确为 client-only；真实 Bubble 新增内容所有权/320/375px 三项失败；sanitizer兼容与正式集成待完成 |
| R7   | 进行中   | 历史 Chromium 全套 79 passed/3 Bubble failures/2 opt-in skipped；新增用例后最终全套待复跑；云 runner、正式截图基线与最终集成候选仍待                        |
| R8   | 待执行   | 预发布业务试用、发布建议与回退准备                                                                                                                          |

### R1a 记录（2026-11-23）：纯流式逻辑单测基础

- 在 components 包增加 Markdown 专用 Vitest 1.6.1 入口及 V8 coverage provider。Vitest 版本与 components 当前 Vite 5.4.21 配套；首次试跑发现 workspace 已解析的 Vitest 4.1.12 需要更新的 Vite `module-runner` export，无法在 Vite 5 环境启动，因此采用 Vite 5 可运行的 Vitest 1.x。该工具版本选择仅用于开发测试，不进入生产依赖。
- 新增 13 项纯逻辑用例，覆盖 `markdownFenceScanner`（空/非 fence、开放与闭合、CRLF/CR 偏移、marker/闭合规则、info string、helper）、`streamTokenPatch`（append/delete/replace/equal/empty/identical）、token birth remap，以及 grapheme 的 CJK、组合符、肤色/ZWJ emoji 和 `Intl.Segmenter` 不存在时的 unicode-segmenter fallback。
- 纳入 coverage 的三个高风险纯模块由显式 `include` 选择，不使用目录级排除；语句、分支、函数和行覆盖均为 100%，高于 R1 对核心模块 95%/90% 的门槛。报告输出到 ignored 的 `packages/components/coverage/markdown-unit`。
- 独立验收：`pnpm -F @opentiny/tiny-robot test:markdown:unit:coverage`（13 passed，四项 coverage 均 100%）；`pnpm -F @opentiny/tiny-robot type-check`（通过）；`pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-phase1.spec.ts`（4 passed）；`git diff --check`（通过）。
- 覆盖边界：这是显式选取的 stream 核心源文件 unit coverage，不是整个 Markdown 组件或所有新增代码的覆盖率声明；Playwright CT 不计入该百分比。R1b 扩展 scheduler 与 parser token-node 转换；URL 策略及异步 parser/highlight guard 仍需审查更适合 unit、CT 还是现有浏览器测试，不为追逐数字重复策略。
- 状态：R1a 已由主 Agent 检视并通过；R1 整体继续进行中。R0 仍待完成 API/语料/支持声明与依赖复现策略冻结；本记录不改变其状态。

### R1b 记录（2026-11-23）：scheduler 与 parser adapter 契约

- 扩展 `useStreamTokenScheduler` 的纯函数结果测试，覆盖 idle/deletion、inactive reset、append birth 时间保留、最大前置时间截断、已排程追加、同 revision 的 replace/delete patch、grapheme 对齐、revision 改变与 birth 数量错误后的 reset。测试约束其算法输出，不代替 Vue 动画生命周期 CT。
- 新增 `markdownItAdapter` 实际 parser 调用测试：有序列表 start、任务项、GFM 表格对齐样式、围栏代码文本/语言/源码位置、嵌套 inline 语义及受支持标签、关闭 HTML 时的字面文本、math/footnote 开关、video 允许属性与 thinking/artifact 节点映射。表格对齐在当前节点映射中以 `style: text-align:*` 表示，测试按实际消费者契约断言；没有把 parser 节点私有形状扩大为公开 API。
- 覆盖率范围显式拆成两套配置：`test:markdown:core:coverage` 对四个高风险 stream 算法、`parser/markdownItAdapter.ts` 和 `utils/url.ts` 逐文件执行 lines/statements/functions 95%、branches 90%（`perFile: true`）；`test:markdown:unit:coverage` 对当前纳入的 stream + parser adapter + URL 源码执行整体逻辑线 80%、分支 75%、函数 90%、语句 80%。核心 gate 不改变阈值或排除规则，六个高风险文件均已达到逐文件门槛；没有通过降低核心阈值或宽泛排除 parser 来获得通过。
- 独立验收：`pnpm -F @opentiny/tiny-robot test:markdown:unit:coverage`（6 个文件、108 passed；范围阈值通过）；`pnpm -F @opentiny/tiny-robot test:markdown:core:coverage`（6 个文件、108 passed，`perFile: true` 逐文件 95/90 gate 通过）；`pnpm -F @opentiny/tiny-robot type-check`（通过）；`pnpm -F tiny-robot-test exec vue-tsc --noEmit`（通过）；phase1 + static CT（10 passed）；`git diff --check`（通过）。
- 独立检视结论：测试对照当前实现和 renderer 消费节点形状；adapter 不做生产代码修改。表格对齐、HTML literal、列表 start 与 task list 同时由已有 CT 或新增 parser contract 保护。R1b 时未抽出 URL allowlist；后续 R3b 在 adapter/props 最终渲染路径确认真实缺口后增加集中 URL 校验。不能沿用初期审查替代该修复；异步 parse/highlight 的 mounted/unmounted 与旧 Promise 竞态由具备浏览器生命周期的 CT 验证更合适。`highlightRequestGuard.ts` 已是独立纯函数；无需新增与其几行实现一一对应的镜像测试，关键结果仍须由实际消费者时序断言保护。
- 状态：R1b 已验收并提交；R1 剩余工作限定为按缺陷审查 URL 多层契约和确认 async request guard 的 unit 边界，不因此阻塞已有明确的浏览器契约。R1 整体及 R0 均未完成。

### R1c/R1d 记录（2026-11-23）：流式切片不变量与纯工具契约

- R1c 增加 stream config、incomplete hold、smoother、active/finalized 状态测试。对空文本、CRLF、反引号/波浪线围栏、中文和 ZWJ emoji 的短语料逐个 JS 切分点检查 `stable + tail === prefix`；固定 seed `0x5eed` 分片混合文档，finalize 后用真实 adapter 比较一次性解析结果。这是纯 state/adapter 契约，不能替代可视流式队列、字素 reveal 与卸载 CT。
- 候选优先级用更早的开放 fence 与后续 image 验证。link/image 要求匹配内容末尾，同一行可能拥有相同 holdIndex，测试不将该细节误写为通用 link 优先级。
- R1d 新增 17 项 citations、footnotes 和 HTML Preview 纯工具测试。覆盖冻结原始树不被污染、嵌套投影、重复应用、从原始树清空、数学区间跳过；脚注 sub-id/回跳锚点与配置；preview 配置、HTML fence body 原文和 srcdoc 派生注入。没有修改生产实现或引入新依赖。
- 主 Agent 独立验收：`pnpm -F @opentiny/tiny-robot test:markdown:unit:coverage`（5 文件、58 passed）；`test:markdown:core:coverage`（58 passed）；phase0 + phase1 + streaming source CT（13 passed，日志 `/tmp/markdown-r1c-ct-review.log`）；组件 type-check、Prettier 与 `git diff --check` 通过。覆盖率日志 `/tmp/markdown-r1cd-unit-review.log` 与 `/tmp/markdown-r1cd-core-review.log` 是本地临时证据，长期可由上述入口重跑。
- 显式 unit scope 的 statements/lines **93.63%**、branches **92.42%**、functions **97.56%**；核心四个 stream 算法 statements/lines **98.28%**、branches **96%**、functions **100%**，95/90 门槛保持不变。footnotes/preview utils 为四项 100%，citations 为 99.05%/98.52%/100%。这些数值不是整个组件、Vue template 或 dist 的覆盖率。
- R1b 时 parser adapter 基线为 statements/lines 82.84%、branches 80.91%、functions 94.11%；R1e 后该文件已达到阶段 95/90 目标。当前仍较低的是 smoother branches 88.46% 与 stream state Vue wrapper 的逐文件 unit coverage；其生命周期和可见状态由浏览器 CT 承担，不能用总体百分比替代逐路径审查。
- R1e adapter 补充公共 parser 输入语义后，主 Agent 独立全量复跑为 97.05% statements/lines、90.74% branches、100% functions；adapter 达到阶段 95/90 门槛。整体 unit scope 为 97.84/94.97/98.8%，核心 stream scope 为 98.28/96/100。少量未覆盖 token 防御分支无法由正常 Markdown 输入生成，保留为合理不可达项，不构造私有 token 假测。新增 Vue runtime wrapper 的逐文件覆盖仍需 R2/R7 评估其 CT 证据是否充分。
- R0 demo Playwright runner 固定到 1.62.0，与 CT runner/adapter 版本一致；显式选 Chromium，保留本地 channel 覆盖。demo 2 项测试、type-check、build 通过。Playwright 浏览器 revision 随 runner 固定；仓库依赖可复现策略仍未解决，因此 R0 不结案。
- R2b 的 highlight failure CT 验证 current reject 后精确源码可读、错误旧 HTML 不残留、后续成功恢复、stale reject 不影响新结果及卸载不泄漏；主 Agent 独立复跑 phase1 CT 6 passed，test vue-tsc 通过。
- R5 初始微基准（2026-11-23）：`TINY_ROBOT_MARKDOWN_BENCH=1 pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=line src/markdown-ct/tr-markdown-phase2.spec.ts -g 'opt-in parser benchmark report'` 通过。量测在 Playwright 的 Node worker 内执行，并非浏览器执行上下文；macOS Darwin、Node v22.23.4；每档 2 次 warmup + 7 次计时；markdownItAdapter.parse median：1K **0.296ms**、10K **0.534ms**、20K **0.687ms**。原始样本暂存 `/tmp/markdown-r5-parser-baseline.log`；该数字仅为 parser 微基准，不含 Vue/DOM 更新、浏览器帧、流式调度、懒加载或生产 bundle，不构成性能 SLO。正式性能预算仍须在同一 reference machine 记录端到端 p50/p95、初次文本可见和请求图后由维护者冻结。
- R5 浏览器诊断（2026-11-23，旧样本撤回）：此前记录的 Chromium Long Task 数字无效。旧实现每个样本以 `buffered: true` 重建 observer，重复消费历史 entry；因此出现 static marker 数毫秒但 Long Task 86ms、stream 累计总时长远超 marker 的污染证据。此前记录的 Long Task p50/p95 不得引用，WebKit 的不支持状态仍应写为 null。性能 spec 现改为每样本 fresh `buffered: false` observer，按样本 `performance.now()` 区间过滤 entry，warmup 也排空并断开 observer，marker 区间读取不会关闭 observer，finalization 区间读取会断开；测试结束另有兜底清理。raw sample 通过 Playwright attachment 保存。样本量保持每场景 2 次 warmup + 20 次 measured。`completionMs` 表示 mount/update API completion，`finalMarkerMs` 表示实际 marker 文本出现；streaming 还分别记录从 stream update 起到 finalized 的 `elapsedToFinalizedMs` 与 marker 到 finalization 的 `finalizationWaitMs`，不宣称首次绘制、完整帧或任意 token 到达延迟。修正后的 Chromium/WebKit opt-in 结果需重新采集后再记录；该诊断不是生产 SLO、低端设备保证或 CI 阈值。
- R5 浏览器诊断（2026-11-28，修正后证据）：性能 spec 每个样本建立 fresh `buffered: false` Long Task observer；warmup 同样采集并在样本结束排空/断开；entry 按与样本区间的实际重叠过滤（`startTime < intervalEnd` 且 `startTime + duration >= intervalStart`），marker 读取保持 observer，finalization 读取关闭 observer，测试结束有兜底清理。raw samples 与 report 通过 Playwright `testInfo.attach` 输出，JSON reporter 可复核原始 attachment。Chromium opt-in benchmark：`TINY_ROBOT_MARKDOWN_BROWSER_BENCH=1 pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=json src/markdown-ct/tr-markdown-performance.spec.ts`，1 passed，2 warmup + 20 measured/scenario；static 10K final marker p50/p95 **4.1/6.7ms**、50K **10.2/14.8ms**，stream append marker **377.1/416.2ms**、`elapsedToFinalizedMs` **845.0/927.9ms**，rewrite marker **48.2/408.3ms**、`elapsedToFinalizedMs` **832.5/935.7ms**。按区间统计的 Chromium Long Task：static 两档均 0/0 count 与 0/0ms；append through-finalization **3/3 count、443/472ms**；rewrite **3/3 count、401/454ms**。WebKit 同一性能命令使用 `playwright-ct.webkit.config.ts`，1 passed（2.5 分钟）；WebKit 不支持 Long Task API，结果应为 null。以上是本机 Playwright 浏览器诊断，非稳定发布 runner、生产 SLO、低端设备保证或 CI 阈值；streaming 指 props update 后 marker 出现及 finalized 的区间，不是首绘、完整帧或任意 token 到达延迟。
- R5/Shiki focused 复核（2026-11-28）：Chromium `tr-markdown-code-html.spec.ts -g 'notation semantics|exact source|renders full code blocks'` 为 **2 passed**；WebKit 为 **1 passed、1 failed**，失败是官方 notation transformer 在 `[!code highlight]` 上未生成 `highlighted` class（实际 `.line`），不是等待问题。组件继续使用官方 `@shikijs/transformers`，显式 JavaScript regex engine `ES2018`，没有自写 HAST fallback，也没有弱化失败断言。WebKit 的 `enableTransformer: false` 精确源码用例通过；因此建议默认保持 `enableTransformer: false`，仅在已接受 Chromium/当前 WebKit 差异的场景显式开启 transformer，不能把 WebKit transformer 组合标为跨浏览器通过。该差异属于 Shiki 2.5/WebKit 组合限制，后续应升级/复核上游后再决定是否扩大支持声明。
- 发现并登记：preview `defaultHeight` 曾将负数/NaN 透传，srcdoc 字符串测试也不能证明 iframe 网络隔离；这些缺口由 R3a 收口。

### R3a 记录（2026-11-23）：HTML Preview 默认隔离与资源边界

- 默认 sandbox 收窄为 `allow-scripts`，保留已有 inline helper/preview script 与 auto-height，同时保持 opaque origin；forms、modals、popups、same-origin、top navigation 等宿主权限不可由自定义字符串恢复。自定义配置只保留 `allow-scripts`、`allow-downloads`、`allow-orientation-lock`、`allow-pointer-lock`、`allow-presentation`，未知 token 丢弃。
- srcdoc 使用固定合法 shell，并在其 head 首位注入 CSP：`default-src 'none'`，仅 `script-src 'unsafe-inline'` 与 `style-src 'unsafe-inline'`；img、media、font、外部 script/style、connect、object、frame、child、worker、manifest 和 form action 均禁止。`frame-ancestors` 未放入 meta CSP，因为该指令在 meta 中无效；iframe opaque sandbox 负责宿主隔离。真实 CT 证实 meta refresh 仍可产生 iframe 导航请求，因此本阶段只通过资源请求隔离，SEC04 完整网络隔离与 G2 继续未通过。
- 默认高度和配置高度归一化为有限整数 `120..1200px`，auto-height 消息使用同一上限；恶意负数、NaN、Infinity、超大配置和超大内容均有回归。
- 新增真实 Chromium/WebKit CT：`page.route('**/*')` 观测并阻断 `/canary/` 请求，fixture 覆盖图片、音频、视频、stylesheet、外部 script、fetch 和 form，确认请求数为零；验证 inline script、parent DOM/top navigation/popup 阻断、合法 auto-height 和跨实例 postMessage 隔离。主 Agent 后续独立复跑 Chromium code/HTML + copy 17 passed；WebKit 安全 focused 6 passed，另含 head 前恶意 script/img、注释伪 head、显式空 sandbox 与 meta refresh 导航边界用例。
- 默认高度、内容报告高度负值/NaN/Infinity/超大值均受限；unit/CT 对照 `120..1200px` 区间。设计文档明确 meta CSP 不依赖无效的 `frame-ancestors`。
- 主 Agent 独立复跑组件 type-check、test vue-tsc、HTML Preview unit 及 R1 全量 unit/core coverage、diff check 均通过。组件生产 build 已通过；尚未对最终候选运行 tarball consumer，不能据构建成功宣称发布包消费已验证。R3a 资源边界修正提交 `4b66b9f67`；SEC04/G2 自导航策略仍未通过。
- 状态：R3a 资源请求/权限/高度子项通过；SEC04/G2 自导航策略未通过，R3 整体仍进行中。R4/R5 已开始，R6–R8 尚未完成。

### R3b 记录（2026-11-23）：内建节点 URL 最终边界

- SEC01/SEC02 审查确认：Markdown 内容、引用元数据、远程媒体和自定义 parser adapter 返回的 `href/src/poster` 会进入 Vue `h` 属性绑定；`DOMPurify` 只覆盖 raw HTML 注入，不能替代这些节点路径的最终 URL 校验。`componentProps` 会在内建 renderer 前合并，因此也纳入同一最终边界；业务自定义组件和 render hook 仍按设计声明视为受信扩展代码，不在本项净化范围内。
- 新增集中式 `sanitizeMarkdownUrl`：link 允许 `http/https/mailto`、相对/片段 URL；image 允许 `http/https`、相对/片段 URL 和常见 raster `data:image`；video `src` 与 `poster` 允许 `http/https`、相对/片段 URL。危险、未知或畸形协议按 `undefined` 降级，覆盖大小写、控制/空白、HTML entity、百分号编码、`vbscript`、HTML/SVG data URL；保留原始安全 URL 拼写，不解码路径。
- 内建 link/image/video/citation renderer 在 component props 合并后重新校验；图片 gallery 收集器复用同一策略，避免预览 Teleport 路径重新引入未校验 `src`。没有修改 HTML Preview CSP 或 sandbox。
- 红灯先行的 URL CT 覆盖 Chromium/WebKit：adapter 恶意 `href/src/poster`、citation URL、componentProps 覆盖、事件执行观察，以及普通 `https/mailto/relative`、安全 raster data URL。Chromium 3 passed、WebKit 3 passed；URL unit 44 passed，单文件 coverage 为 99.12% statements/lines、98.11% branches、100% functions，达到 URL 核心 95/90 门槛。Markdown unit 全量 coverage 现为 108 passed，97.9% statements/lines、95.06% branches、98.87% functions、97.9% lines；URL 文件已加入显式 coverage include。
- 状态：R3b 内建 URL 修复与浏览器回归通过；R3/G2 仍需继续完成其他安全路径、依赖审查和最终候选验收。

### R3d 记录（2026-11-23）：Mermaid 11.16.1 安全修复评估

- 将 `packages/components/package.json` 的 Mermaid 从 `11.15.0` 精确升级到 `11.16.1`；未修改 KaTeX、root override、其他 manifest 或 tracked lock 策略。`pnpm install` 完成后，本地解析为 Mermaid `11.16.1`，Mermaid 内部仍解析 KaTeX `0.16.47`。
- 新增独立 Mermaid CT：默认关闭与动态加载；flowchart/sequence；architecture 正常语法及公告中的 `__proto__` payload；有限 XY chart/radar 语法；themeCSS sibling 边界；light/dark 主题、preview/source 切换与错误回退契约。Chromium **6 passed**，WebKit **6 passed**。有限 XY/radar fixture 只证明兼容渲染，不构成 DoS 安全证明；无限循环/超大 ticks payload 不进入主 Node/test 进程，需独立有界 browser job 才能验证。
- `pnpm audit --prod` 对 Mermaid 相关公告复核：GHSA-c4c3-pg64-4m4v、GHSA-6x64-9x62-f2gx、GHSA-3rrr-jr9j-h3q3、GHSA-2v8p-3f2j-5mp7、GHSA-rhh3-jpg6-66xh 均不再出现；KaTeX GHSA-238p-pmpm-9mq7 仍存在，命中直接 KaTeX `0.17.0` 和 Mermaid 传递 KaTeX `0.16.47`，本阶段不 override、不升级。
- 组件 `vue-tsc --noEmit` 与生产 build 通过。剩余风险：KaTeX 条件性原型污染公告、Mermaid DoS 的隔离长耗时验证，以及完整最终候选的依赖/产物/业务门禁仍未结案。
- 状态：Mermaid 最小升级子阶段通过；R3/SEC08 继续进行中。

### R3e 记录（2026-11-23）：第一方 KaTeX 公告修复

- 将直接 KaTeX 从 `0.17.0` 精确升级至 `0.18.2`，未设置 pnpm override，也未改变 Mermaid `11.16.1`。依赖树现为直接 `katex@0.18.2` 与 Mermaid 下 `katex@0.16.47`；Mermaid 发布 bundle 还内嵌 KaTeX 0.16.45，故本阶段仅修复第一方 `renderKatex.ts` 动态 import 的路径，不能宣称旧 KaTeX 从最终图表包完全移除。生产构建输出两份约 258 KB（各约 77.6 KB gzip）的 KaTeX chunks，仅用于能力首次加载；本地消费者报告仍显示 Mermaid core/cytoscape 分块较大，需由 P04 单独记录与决策。
- 公告 GHSA-238p-pmpm-9mq7 覆盖 `>=0.11.0 <0.18.2`，前提为已有原型污染/renderer options 原型被控制。隔离 Node 子进程探针覆盖 `trust/maxExpand/maxSize/default/processor` 污染，不污染测试 runner。回归保留合法 inline/block 公式、非法公式源码 fallback，并验证 `trust:false` 的 `\href` 仍不会生成 anchor 或 href 属性。
- 验收：Chromium/WebKit rich-media 各 6 passed，组件 type-check、组件及依赖 production build、Vue 3.5.46 tarball consumer 通过。当时 `pnpm audit --prod --json` 未列出 KaTeX、Mermaid 或 GHSA-238p-pmpm-9mq7，但这不足以证明传递路径已修复；R3f 已复核 Mermaid 实际仍解析到受影响的 `0.16.47`，以依赖路径及消费者证据为准。npm registry 元数据确认 KaTeX 0.18.2 为 MIT。截图基线不适用本依赖阶段。
- Mermaid 传递 KaTeX 风险仍未关闭。后续 R3f 已纠正运行路径：当前默认 core 入口动态导入 external `katex@0.16.47`，不运行 `mermaid.esm` 内嵌版本；可先评估对这条 external 依赖的修复版本替换及实际消费验证，不应仅因包内另有旧 bundle 就断言必须升级 Mermaid major。R3/G2 继续进行中。

### R3f 记录（2026-11-29）：Mermaid 数学实际依赖路径与原型污染探针

- 根据 Mermaid `11.16.1` 的 `exports["."].import`，默认入口是 `dist/mermaid.core.mjs`。该入口引用的 `dist/chunks/mermaid.core/chunk-I66GZJ75.mjs` 使用 `await import("katex")`；从 Mermaid 包解析得到的实际依赖是 `katex@0.16.47`。包内另附带的 `mermaid.esm/katex-FWVWKTT3.mjs` 内嵌 `0.16.45`，不能将这份附带 bundle 等同于当前组件调用路径。
- 根 overrides 可以改变本仓 external 依赖解析，但不会自动约束安装组件库的其他项目；也不能重写已内嵌代码。下一步须选择可传播到真实消费者的修复方式，并在 fresh tarball consumer 核对实际模块版本，不能仅凭本仓 audit 或升级直接 KaTeX 判断传递路径安全。
- 在现有 Mermaid security spec 增加实际数学回归：先用 `$$E=mc^2$$` 等待 `ready`、SVG、KaTeX 和 MathML 并观察 KaTeX 请求，再受控安装 `Object.prototype.trust=true`，将单反斜杠 `\href{javascript:...}{click}` 和 `\htmlClass{probe}{x}` 放入 Mermaid 数学标签。测试要求两个公式实际渲染、无 script/javascript href/事件属性，宿主 canary 不变，并在 finally 恢复原 descriptor 和事件监听。该前提用于模拟公告条件，不代表普通 Markdown 能自行污染宿主原型。
- 主 Agent 最终独立 Chromium/WebKit 验证均为 security **7 passed**，与 accessibility **7 passed**、static **6 passed** 合计每浏览器 **20 passed**。此结果只证明当前 fixture 经渲染及最终净化后的行为，不将受影响依赖版本记为已修复。R3/SEC08/G2 继续进行中。

### R3g 记录（2026-11-29）：传递 KaTeX 修复候选与发布约束

- 子代理审计后，主 Agent 独立读取 npm registry 的 Mermaid `11.16.1`、`11.17.2`、`12.2.0`、`12.4.0` manifest。对应 KaTeX 范围分别为 `^0.16.45`、`^0.16.47`、`^0.18.0`、`^0.18.0`。11.x 候选仍在受影响范围；12.2/12.4 虽允许安装安全 patch，也允许 `0.18.0/0.18.1`，不能仅凭本机 fresh install 解析到新 patch 宣称安全下限已成立。
- 12.2/12.4 均声明 Node `>=22.12.0`，与当前 Markdown workflow 的 Node 20 环境冲突。initialize/parse/render 的公开类型形状相近不足以证明 major 升级兼容；本阶段未更改 manifest、Node 版本或消费方约束，未把直接升级 major 当作已完成修复。
- 保持 Mermaid 11、external 发布方式和 Node 20 的情况下，未找到可通过普通组件 manifest 将安全 KaTeX 强制传播到所有消费者的方案。根 overrides/packageExtensions 只能约束采用该配置的安装，组件直接依赖或 peer 不能替换 Mermaid 自身的子依赖范围。维护 fork/重打包可以改约束，但会新增上游同步、许可证、分块和消费兼容责任，尚无证据支持立即引入。
- 后续决策：核实上游安全下限修订及兼容版本；如必须自行修补，先以独立候选证明实际产物和 fresh consumer 的全部可达 KaTeX 路径，再评审维护成本。是否限制数学/图表能力须作为明确产品变化评审，不能悄然删功能使测试变绿。当前依赖风险保留，R3/SEC08/G2 未通过。

### R3h 记录（2026-11-29）：HTML preview 导航边界说明校正

- `resolveHtmlPreviewSandbox` 注释由泛称禁止 navigation 改为禁止 top-level/ancestor navigation，明确 iframe 仍可导航自身（链接、meta refresh 等）。这与已有 SEC04 实测及设计文档保持一致；只修正文案，不改变 sandbox/CSP、公开默认行为或源码复制内容。
- 当前预览仍不是完整网络隔离。静态化预览、显式启动和交互模式的产品取舍仍待设计；任何后续实现都须保留原始代码的 source/copy/download 保真，并补真实请求级导航回归，不能以字符串正则或 sandbox 属性断言替代网络边界验证。SEC04/G2 继续未通过。
- 主 Agent 复核静态/交互候选后，将处理链、CSS/SVG 与 auto-height 限制、源码保真和双浏览器请求验收补入设计文档的“受限静态预览候选”。没有采用行为重复的三模式 API，也没有承诺新默认值或实现已完成；下一阶段先冻结可保留静态能力和迁移契约，再由编码代理实施。

### R3c 记录（2026-11-23）：raw HTML inline 安全边界

- 审计确认 `html-inline` 经 `sanitizeMarkdownHtmlElement` 先用 DOMPurify 过滤标签和属性，再交给 Vue `h` 创建元素；`html-inline-raw` 与 `html-block` 经 `sanitizeMarkdownHtml` 后才进入 `innerHTML`。同时发现被净化器拒绝的 `html-inline` 原先返回 `undefined`，会被 `renderNode` 的通用 fallback 再次按原始 tag 创建；现在返回 Vue comment vnode，阻止 `script`、`iframe`、`object` 被重建。受信 parser adapter 仍被视为扩展边界，但其返回节点也经过内建 raw HTML 净化。
- 独立 CT 覆盖三条实际路径：普通 Markdown inline `<span>/<a>/<img>`；受信 adapter 返回 `html-inline`（恶意事件属性、危险 href）及 `html-inline-raw`（script 与安全 mark）；前一条已有 block raw HTML fixture 继续覆盖脚本、SVG/MathML、iframe/object、事件属性和危险协议。每条均断言安全语义保留、危险元素/属性/协议不存在，且 `window` canary 未执行。
- 红灯验证曾恢复 `undefined` 路径，adapter 的恶意 `script/iframe/object` 实际进入 DOM（三个元素均出现）；修复后 Chromium 独立 raw HTML security spec 3 passed，WebKit 3 passed。组件与测试包类型检查、格式检查通过。该证据只覆盖上述 inline/raw adapter fixture，不等于全部 DOMPurify 配置、复杂嵌套或受信自定义 Vue hook 的全面安全证明；依赖审计和其余 SEC01/SEC02 边界仍待 R3 收口。
- 状态：R3c 子项通过，R3/G2 仍进行中。

### R4a 记录（2026-11-23）：节点视觉规则源码盘点

- 锁定 LobeUI 比较基准 commit `5c034056a78a085dab26d9d714e51759958786ca`，检视 `src/Markdown/markdown.style.ts`、`style.ts` 与 `Markdown.tsx`；TinyRobot 规则以当前 feature 候选源码为准。
- 在设计文档新增节点规则表，覆盖正文/变体、标题、段落列表、引用/alerts、代码、表格、媒体、脚注/citation、高级块与焦点动态效果。明确 LobeUI default 为 16px/1.8、chat 为 14px/1.6；TinyRobot default 当前 14px/1.8，Bubble 行高当前 1.5。两者标题倍率相似，字号与容器/组件结构、token、交互会造成显著外观差异，parser 不是优先调节项。
- 检视参考截图 `/tmp/markdown-phase0-webkit.png` 为 TinyRobot WebKit 720px 语料图，只能用于结构和间距观察；截图来自 Story 容器且字体/平台不同，未与 LobeUI 在同浏览器、同字体和同内容宽度下对照，不能据此批准视觉质量或生成正式基线。
- 本阶段是源码事实盘点，不是视觉验收。真实 Bubble 几何、两边运行态同语料截图、节点对比度计算、axe/VoiceOver、200% 缩放和三人盲评均未做，R4 继续进行中。

### R4b 记录（2026-11-23）：代码复制状态反馈

- 代码复制控件保留原有图标与 tooltip；增加始终挂载的 `role="status"`、`aria-live="polite"`、`aria-atomic="true"` 隐藏状态区，成功播报 `Copied`，失败播报 `Copy failed. Try again.`，不改变工具栏布局。
- Chromium CT 验证复制成功及精确源码；失败用例同时拒绝 Clipboard API 与 `execCommand` fallback，随后恢复 Clipboard API 并重试，断言精确换行源码与 `Copied` 状态。Chromium focused copy 2 passed，WebKit focused copy 2 passed；组件/test 类型检查、Prettier 和 diff check 通过。
- task list checkbox 保持只读展示语义：继续使用 `disabled`、`tabindex=-1` 和非交互样式，避免 AI 输出被误编辑；移除原先会把状态从无障碍树隐藏的 `aria-hidden`，并为未完成/已完成项提供对应的 `aria-label`。Chromium/WebKit static CT 均通过，覆盖 checked、disabled、名称和非焦点序列。
- 主 Agent 独立复跑 Chromium code/HTML Preview + copy 17 passed；WebKit 独立 focused Preview 6 passed、URL 3 passed、copy 2 passed。WebKit 较宽套件另有既有 Shiki v3 notation diff 转换断言失败，保持记录，不归因于本阶段改动。
- 状态：复制反馈子项通过；源码节点规则表已在 R4a 记录；R4 整体仍需完成主题/宽度同语料校准、真实 Bubble 几何、键盘/读屏人工验收和三人盲评。

### R6a 记录（2026-11-23）：独立集成检视与下一批任务

本次检视针对 feature 候选 `2fb72b2d1` 与现有 integration 演练。演练工作区有大量 staged 上游改动和另有未暂存内容，不能把整个 index 当作 Markdown patch，也不能将 feature 的验收结果外推到最终合并候选。以下事项仍未关闭：

| 优先级     | 问题与证据                                                                                                                                            | 下一步与验收                                                                                                                                                                                                                                                          |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 阻断       | 组件声明 Vue `^3.3.11`，当前 VueUse 13.9.0 的 core/shared peer 要求 Vue `^3.5.0`；develop 和 integration manifest 也保留此冲突                        | 默认优先保留已公布 Vue 下限，评估包含 Vue 3.3 的 VueUse 版本及现有用法兼容；如要提高 Vue 下限，单列兼容变更和迁移说明。必须用最低版本 strict peer 安装、类型消费者和浏览器验证，不能抑制警告结案                                                                      |
| 范围待确认 | Node 导入/SSR/hydration 尚未正式验收；不承诺 SSR 仍需写清客户端接入                                                                                   | 首先做 final tarball 的 Node 导入与 SSR boundary smoke，记录失败属于组件、依赖解析还是浏览器能力。SVG 包目前只声明 `module`/`types`，Node 原生 ESM 不认 `module`，其默认入口失败不是 dist 缺文件，也不否定 Vite consumer 已通过；SSR 支持范围须据此决定并同步组件文档 |
| 必须修     | feature 与 integration 的 Bubble resolver、`contentAttributes.markdown`、store 和窄屏布局存在交界；只迁移最新 Markdown 提交不自动获得上游 Bubble 修正 | 在已存在 worktree 中按合并目标整合，保留上游 resolver、`min-width:0` / `minmax(0,1fr)`、空内容 fallback；按 I01/I02 复验真实 Bubble 与 320/375px 页面和局部滚动。不得覆盖演练中其他任务的未提交内容                                                                   |
| 必须修     | integration 有旧 Bubble sanitizer 的 `schema-card`/`schema` 兼容映射，而 feature 的 context/text renderer 未包含同一实现                              | 作为独立兼容补丁整体评审 provider/context/renderer 与 CT；仅保留既有受限扩展，不为了兼容暴露任意 ADD_TAGS/ADD_ATTR 公共接口；必须同时验证事件/script 被拒绝及 inline fallback 不重建                                                                                  |
| 必须补验收 | workflow 现有 Markdown/consumer/demo lanes 尚未覆盖正式集成后的 Bubble 页面 E2E、最低 Vue strict consumer、Node/SSR 边界                              | 新入口落地后显式纳入 CI，先 --list 核对发现范围；在同一最终候选构建/pack，重跑支持浏览器、Bubble、docs/demo 与严格消费者，云 runner 不通过则 R7 不结案                                                                                                                |
| 发布收口   | feature 没有最终 CHANGELOG/迁移/回退签收；上游发布脚本和 package manager 在演练中发生大量变化                                                         | 合并后适配现有发布脚本而非搬入全套演练 index；发布前必选 job、版本/tag/SHA 和包内容对应，保留产物安装及回退版本。未授权发布前只准备本地材料                                                                                                                           |

自动源码检查通过不关闭上表。此次检视也确认主 Agent 的 Vite tarball consumer 已通过；单独运行 components build 不等于构建所有 workspace 依赖，Node 原生包解析、源码 alias 与 Vite consumer 是不同证据。R6 进入进行中，尚未完成正式集成与全量独立检视。

### R6b 记录（2026-11-28）：Vue 3.3 peer 下限与 VueUse 兼容性收口

- 组件仍声明 Vue `^3.3.11`，此前直接依赖 `@vueuse/core@^13.1.0` 会解析到 13.9.0；该版本的 `core` 与 `shared` peer 要求 Vue `^3.5.0`，因此最低 Vue consumer 会产生 peer 冲突。
- 依赖审查确认 `@vueuse/core@11.3.0` 的 peerDependencies 不包含 Vue，依赖 `vue-demi >=0.14.10`；12.8.2 和 13.9.0 仍要求 Vue 3.5。上传按钮使用 VueUse 11 的 `useFileDialog({})` 后由本地 `open(options?)` 合并当前 props 默认值并允许选项覆盖；SuggestionPills 将动态 item 监听改为显式注册，并用 scope/unmount 幂等清理，避免异步 watch 回调中的生命周期注册风险。
- 主 Agent 两次独立复跑新增兼容 CT，均为上传按钮失败、pills 通过，因此前一轮子代理提前写入的“Chromium/WebKit 各 2 passed”结论已撤回。真实缺陷定位到 ActionButton 多根模板不自动透传 `click`，现已在 tooltip/普通按钮两条路径显式 emit 点击事件。修复后的真实 filechooser 回归覆盖点击、Enter、exposed open/选项覆盖、文件选择与 reset、动态 props 和禁用按钮；pills 回归验证替换元素、事件切换、关闭/重启及卸载时同一 element/type/handler 被移除。修复后主 Agent 独立复跑 Chromium/WebKit focused 各 `2 passed`，组件和 test 类型检查、受影响文件 ESLint/Prettier 均通过；完整 source CT 继续单独记录结果。
- `packages/components/package.json` 将 `@vueuse/core` 调整为 `^11.3.0`，保留 Vue `^3.3.11` peer 下限；没有修改全仓 Vue 版本，也没有使用 peer suppress 或强制覆盖。主 Agent 已通过 components build、完整 test 包类型检查与两版本 strict tarball consumer（Vue `3.3.11`/`3.5.46`）。产物检查覆盖列表、主题、gallery 和高亮按需 chunk，不据此外推全组件或 SSR 通过。该子阶段不关闭 R6 的 Bubble、正式集成及云 runner 缺口。

### R6c 记录（2026-11-28）：真实 tarball 的 Node/SSR 边界

- 新增 `scripts/test-package-node-boundary.mjs`，打包已构建的组件与 SVG 包，脱离 workspace 严格 peer 安装 Vue 和同版本 `@vue/server-renderer`，分别检查原生 Node ESM 根入口与最小服务端正文渲染。没有修改 SVG manifest、替换 dist 或使用源码 alias 绕过包解析。
- 主 Agent 在 Node `22.23.4`、pnpm `9.15.0`、Vue `3.5.46` 下独立复跑：默认 diagnostic 返回 `0`，识别出的限制是 SVG 包仅声明 `module`，Node 寻找不存在的 `@opentiny/tiny-robot-svgs/index.js`；组件根入口也被同一 SVG 依赖链阻断。SSR smoke 因导入失败而未执行，不记为通过。Node 内置 `navigator` 的存在只记录为环境事实，不用来推断浏览器 DOM 可用。
- `TINY_ROBOT_NODE_BOUNDARY_MODE=gate node scripts/test-package-node-boundary.mjs` 独立复跑返回 `1`，明确拒绝将该候选记为 Node/SSR 通过。默认 diagnostic 仅容许这一有 manifest 与错误链证据的已知入口限制，未知导入异常、SSR 输出缺正文、进程异常或超时均失败；后续 SVG 入口策略改变后必须重新测量。
- 组件使用文档明确当前客户端接入边界，SSR 应用在客户端入口动态加载并挂载。最低 Vue `3.3.11` 的 strict 安装与 Node diagnostic 亦已由主 Agent 独立复跑，返回 `0` 并识别同一 SVG 入口限制。此阶段关闭的是边界调查与说明，未获得 SSR/hydration 支持，也未宣称修复 SVG 包发布入口。云 Node 20 runner与正式集成候选仍待复验。

### R6d 记录（2026-11-28）：真实 Bubble 内容所有权与窄屏回归

- 新增真实 Bubble fixture 与 `bubble-markdown-compat.spec.ts`，调用链为 `TrBubbleProvider → TrBubble → BubbleContentWrapper → Bubble Markdown renderer → TrMarkdown`。fixture 只限定外层宽度和字体，不向 Bubble 子节点注入布局修复。
- 主 Agent 独立运行 `pnpm -F tiny-robot-test exec playwright test -c playwright-markdown-bubble-ct.config.ts --workers=1 --reporter=line src/markdown-ct/bubble-markdown-compat.spec.ts`：`1 passed, 3 failed`。scoped Markdown 配置优先级与动态更新通过；`markdown.content` 可覆盖 resolver 正文，内容所有权失败；320/375px 的实际 Bubble box 均为 `625.34375px`，超出可用宽度。失败断言保留，不改为 skip/xfail，也不把新发现从默认 CT 门禁中排除。
- 最小后续补丁已定位：Bubble Markdown renderer 过滤顶层及 scoped `content`，确保正文由 resolver 唯一提供；Bubble grid/content/box 收敛 `min-width: 0` 与 `minmax(0, 1fr)`，保留代码和表格自身横向滚动。legacy `mdConfig` 与仅限 `schema-card`/`schema` 的 sanitizer 映射仍需与 adapter 一起验收，不接受任意标签/属性扩展。
- 当前 `packages/components/src/markdown/AGENTS.md` 明确规定正常 Markdown 任务不修改 Bubble source，除非用户明确要求 Bubble 修改。因此此阶段仅形成回归与最小修改范围，不在 TrMarkdown 中探测父组件绕过边界，也不修改集成演练 worktree 的暂存/未提交内容。后续正式集成或明确的 Bubble 修复授权后，必须让上述三项失败转绿并重验多实例/混合内容/安全路径。R6/G5 仍未通过。

### R2c 记录（2026-11-28）：KaTeX 异步渲染与 scope 清理

- 独立检视发现 `useKatexRenderer` 虽用 revision 阻止旧公式覆盖新公式，但卸载时没有使 pending 任务失效。本次增加 scope dispose 失效处理，resolve/reject 都检查实例存活和 revision，不在卸载后回写公式 HTML、错误或状态。真实 renderer 仍为默认路径，测试注入仅位于未公开导出的内部 composable。
- 新增 7 项确定性 effect scope 回归：卸载后 resolve/reject、不产生未处理 rejection、真实 rejection 后恢复、KaTeX 错误结果回退、displayMode 单独变化、空公式使旧结果失效、逆序完成、多实例隔离及 scope 停止后的 watcher 清理。测试直接调用真实 composable，未通过重写宿主 DOM 或延时猜测异步顺序。
- 主 Agent 独立执行 unit coverage：`115 passed`；显式纳入 `useKatexRenderer.ts` 后整体语句/行 `97.98%`、分支 `95.03%`、函数 `98.90%`，该文件语句/行/函数 `100%`、分支 `94.11%`。核心六文件逐文件 gate 继续通过。既有 Chromium Markdown CT 单独复跑为 `76 passed, 2 opt-in skipped`，该次不包含新增 VueUse 与 Bubble 兼容 describe，不能代替最终全套结果。
- R2 的本项生命周期缺口已修复；Mermaid/高亮/解析/集成的其他异常路径仍按原门禁收敛，R2 整体不因此结案。

### R2d 记录（2026-11-28）：复制异步任务、fallback DOM 与计时器清理

- `useClipboardState` 在 scope dispose 时失效 pending request 并清理 restore timer，卸载后调用 `copy()` 直接返回；较早的剪贴板 Promise 不再触发 DOM fallback 或回写新请求状态。新请求开始时取消旧 restore timer，避免旧计时器提前清除新反馈。fallback textarea 的 `select/execCommand` 无论返回 false 或抛错均通过 `finally` 移除，失败不重复执行 fallback。
- 新增 10 项单测覆盖 pending resolve/reject 后卸载、disposed 调用、无 Clipboard API、拒绝后 fallback、copy command false/throw、重叠请求、旧 timer 取消和零时长反馈。正常用户使用时源码复制内容保持原值，未引入组件公共 API 或更改 copy 源文。
- 主 Agent 独立复跑 `125 unit passed`；整体显式 scope 语句/行 `97.90%`、分支 `94.79%`、函数 `98.96%`。新增 composable 同时进入 unit 与 core coverage include，逐文件为 `96.39%` 语句/行、`90.62%` 分支、`100%` 函数，七个高风险模块的 `95/90` gate 通过。核心 scope 汇总为 `97.66/93.37/100%`。
- Chromium/WebKit 复制 focused CT 各 `3 passed`，覆盖代码复制反馈、源码一致、失败宣布及恢复；components build 与 Vue `3.3.11`/`3.5.46` strict tarball consumer 通过。该子项修复异步生命周期，不关闭真实 Bubble、Shiki WebKit 与视觉/业务验收门槛。

### R6e 记录（2026-11-28）：Shiki 官方引擎隔离比较

- 新增独立 `playwright-ct.phase4-highlight-spike.config.ts` 与 phase4 fixture，位于默认 Markdown CT testDir 之外。主 Agent 独立运行两个 project，各 `1 passed`：Chromium 的 JS/WASM 引擎均产生四类正确 notation；WebKit JS 引擎的行尾注释被拆分为多个 token，原 marker 仍在，官方 v3 transformer 无法识别；同语料的官方 Oniguruma/WASM 引擎能生成正确行 class。没有修改生产引擎、UA 分支、公共 API、依赖版本或断言来掩盖缺陷。
- 两引擎在 transformer 启用时仍将字面量字符串内的 `// [!code ++]` 识别为 marker；关闭 transformer 则两者保留完整源文。这是独立于 WebKit tokenization 的上游语义限制，换引擎不消除。生产默认 `enableTransformer: false` 保持。
- 此原型采用 `shiki/wasm` 内联运行时，不产生单独 WASM 请求；安装包 `onig.wasm` 为 `466610` bytes，内联模块 gzip 约 `231226` bytes。完整 CT fixture chunk 约 `1213.4 KB / 339 KB gzip`，包含 Shiki core/语言/主题/两引擎，不能称为组件或 WASM 的实际增量。两个浏览器单次四渲染约 115/140ms，仅为本机诊断样本，不是 SLO。
- 下一步在生产候选评估仅显式 transformer 路径使用官方 WASM 的资源增量、加载失败回退、缓存/流式以及 CSP；现有原型未设置 CSP，不据此宣布 restrictive CSP 通过。只在这些门槛通过后决定是否接入；当前生产 WebKit notation 两项失败仍保留，R6/R7 未通过。

### R6f 记录（2026-11-29）：Shiki 生产路径与真实消费者异常回退

- 普通 Shiki block 保持 JavaScript ES2018 引擎，仅显式 `enableTransformer: true` 选择独立的官方 Oniguruma singleton 与动态 `shiki/wasm`。默认 Highlight.js、transformer 默认关闭、公共 API、语言/主题白名单和复制原文保持原契约；没有引入 UA 分支或自写 notation 正则。既有异步 request guard 继续处理主题/引擎/原文变化与卸载失效。
- 新增 10 项高亮 unit，核对 ES2018、官方 v3 参数、并发 singleton、引擎/transformer/主题缓存隔离、未知语言、按需 loader 的真实 grammar/主题及 Highlight.js alias 函数 identity、引擎拒绝与缓存淘汰。未用“创建 highlighter 时加载所有模块”的 mock 追高覆盖率。`highlight.ts` 新增单文件 `90/85` gate，主 Agent 独立复跑该文件语句/行 **100%**、分支 **97.59%**、函数 **93.33%**；未执行的三个静态语言 loader 函数不声称已覆盖。
- 主 Agent 独立 source CT：Chromium 与 WebKit 的 code/HTML + phase1 两文件各 **22 passed**，包括 diff/highlight/focus、notation 字符串已知限制、精确复制、异步逆序/拒绝/禁用/卸载。引擎切换解决了旧 WebKit 两项 notation 失败，不消除官方 transformer 对字符串 marker 的误识别；需要原样显示时仍须关闭 transformer。
- `scripts/test-package-consumer.mjs` 打包真实组件/SVG tarball、脱离 workspace 严格安装并以 Vite 5.4.21 构建，通过 Rollup `chunk.modules` 映射官方 engine 与 `wasm-inlined`，不依赖文件名猜测或开发 alias。主 Agent 已独立复跑 Vue **3.5.46 / 3.3.11**：普通路径无 WASM 载荷请求；transformer 路径加载载荷并着色；fresh context 的载荷 404/abort 仍显示精确原文且可复制，无未捕获错误/rejection；严格 `script-src 'self'` 得到 `blockedURI=wasm-eval` 并安全降级，增加 `wasm-unsafe-eval` 后 notation 可用。最低 Vue 最终脚本另核对 highlight/focus/diff add/diff remove、marker 移除、复制全文相等与唯一载荷 URL 去重。该证据覆盖 Chromium 生产消费者，不外推全部 CSP/browser 组合。
- 实际消费者成本：普通 Shiki 引擎模块 `452 + 57167` bytes（分别 gzip `266 + 20181`），另共享 Oniguruma glue `6941` bytes（gzip `2684`）；Shiki 2.5 core 静态引用该辅助模块，不能宣称普通路径完全不请求 Oniguruma 代码。真正的内联 WASM chunk 为 **622336 bytes / 230293 gzip bytes**，普通路径请求数为 **0**，仅显式 transformer 冷上下文加载。这里是本次构建的引擎/载荷成本，未包含 core、语法、主题、transformer 等所有高级功能请求，不能当作整体首次高亮成本或性能 SLO。

### R2e 记录（2026-11-29）：Mermaid 多实例全局配置隔离

- 确定性回归确认：原实现的两个实例交错 `initialize → await parse → render`，后一个深色实例会覆盖前一个浅色实例的全局配置。Mermaid 自身仅为 parse/render 分别排队，不能保护不在内部 queue 中的 `initialize`。
- 用可恢复 Promise mutex 包围完整 `initialize + parse + render`，等 render resolve/reject 后再进入下一任务。异常仍交由原实例显示错误，不将 reject 改为成功；parse/render 失败均不堵住后续实例。保持 `securityLevel: strict`、`startOnLoad: false` 与原始 id/code，不修改公开 API 或扩大图表能力。
- 新增 3 项 deferred unit，覆盖并发浅/深主题、parse 拒绝后恢复、render pending 时不得提前初始化下一实例、render 拒绝后恢复及原始 source/id。主 Agent 独立复跑总计 **138 unit passed**；显式 unit scope 语句/行 **98.15%**、分支 **95.20%**、函数 **97.24%**，`renderMermaid.ts` 四项 **100%**。该文件进入核心逐文件 `95/90` gate；八文件 gate 通过（核心 scope 汇总 `97.74/93.53/100%`）。这些百分比不代表整个 Markdown 目录覆盖率。
- Chromium/WebKit rich media CT 各 **6 passed**；组件与测试类型检查、组件构建通过。独立 demo 的类型检查、生产构建与 E2E **2 passed** 已复跑；demo 手动 vendor chunk 会合并 Shiki 模块，不能用于证明消费者懒加载。mutex 只保护 TinyRobot 的调用，无法隔离业务自行使用同一 Mermaid singleton 改配置，也不会取消已排队的第三方工作。生命周期/长时间资源测试与依赖安全继续按其他门禁验收，R2/R3 不因此整体结案。

### R4c 记录（2026-11-29）：真实主题 axe 扫描与链接对比度修复

- 新增 dev-only `@axe-core/playwright@4.14.1`，测试 story 使用真实 ThemeProvider 和实际 surface 背景。浅/深两个用例均断言 html 色模式，扫描正文、普通链接/citation 的静态和 hover 状态，未禁用 axe rule。受控图片不依赖外网；成功公式要求 inline/block MathML 和原始 TeX annotation，不只检查 ready 标记。
- 实际发现浅色链接 `#1476ff` 在白底对比度约 `4.14:1`，citation 在浅蓝底约 `3.64:1`。将 Markdown 私有 link token 映射为主题 link 与 primary text 的 `84/16` 混合，hover 为 highlight 与 primary text 的 `72/28` 混合；普通链接、脚注、citation 共用该链。现有默认 fixture 静态对比度约为浅色白底 `5.27:1`、citation 浅蓝底 `4.63:1`、深色 surface `5.74:1`；这些值不保证任意用户自定义背景达标。
- Alert 视觉标题由 header 改为同 class 的 div，保留外层 note/alert role，避免产生多余 banner landmark。新增独立断言验证代码复制/引用/脚注/图片控制的名称、复制 status、图库 dialog 名称与键盘打开/Escape 后焦点回收、合法公式、alerts 和 Mermaid/Math error state；父容器私有颜色覆盖同时影响 link/citation，公共主题 link token 保持原值。
- 主 Agent 独立 Chromium/WebKit 各 **20 passed**（accessibility 7、Mermaid security 7、static 6），test vue-tsc、components build 及 Vue `3.5.46` fresh tarball consumer 通过。该 CT 使用源码 alias；consumer 验证实际构建包但不执行整套 axe。主 Agent 已查看浅/深临时 fixture 截图，未更新正式 baseline；截图沿用 CT 原生字体环境，不能替代 LobeUI 同字体对照或人工视觉签收。
- 状态：R4c 自动化子项通过；VoiceOver、200% 缩放、真实设备、三人盲评与 Bubble 几何仍待验收，R4/G3 未整体通过。

### R7a 记录（2026-11-23）：Markdown 专用 CI 门禁初版

- 新增 `.github/workflows/markdown-quality.yml`，仅申请 `contents: read`，支持 PR 路径触发和手动触发，不发布、不部署。工作流拆分 unit/core coverage 与类型检查、组件/demo 构建及 packed consumer、Chromium source CT、WebKit source CT 和独立 Markdown demo E2E 五个 job；没有 `continue-on-error`，WebKit 已知失败和 packed consumer 失败都会阻断并保留报告。
- source CT 与 demo E2E 明确使用 Vite 源码 alias；组件和 demo build 仅验证构建边界，packed consumer 在组件构建后打包真实 tarball 并脱离 workspace 安装运行。`scripts/test-package-consumer.mjs` 已纳入 `markdown-build`，失败会阻断 job。
- CI 使用 Node 20、pnpm 9.15.0 和显式 pnpm store cache；仓库未跟踪 `pnpm-lock.yaml`，因此仍使用 `--no-frozen-lockfile`，依赖可复现性限制通过 notice 记录，未在本阶段修改全仓依赖策略。触发路径覆盖 components、svgs、kit、test 和 markdown-demo，避免主题、图标及 workspace 依赖变化漏跑。
- 本地静态验收：YAML 解析、5 job 唯一性、Prettier 和 `git diff --check` 通过；Markdown CT discovery 为 75 tests/14 files，demo discovery 为 2 tests/1 file。unit/core coverage、类型检查、`build:svgs`、components build、demo build 及 demo E2E 2 passed；packed consumer 已在本机通过，完整 CI cloud runner 尚未执行，完整 WebKit job 仍待主 Agent 串行验收。
- 主 Agent 对来源码候选完整 Chromium source CT 曾复跑 75 项，其中 74 passed、1 项 opt-in parser benchmark skipped。gallery Escape 修复后的 WebKit 全量复跑：75 项中 71 passed、3 failed、1 skipped；1 项 Shiki `[!code ++/--]` diff transformer 断言失败，另 2 项因仓库没有对应 WebKit screenshot baseline 而失败。Shiki 失败经浏览器内输出证实是 transformer 产物未消费 marker（非异步等待问题），已增加仅处理残留 marker 的 HAST fallback，并扩展断言同时覆盖 add/remove 与 marker 清理；focused Chromium/WebKit 各 1 passed。三个 WebKit 实际图只作诊断，已移出仓库至 `/tmp/markdown-r7-webkit-baseline-actuals/`，未加入未审阅基线。此处是修复前的历史记录；后续完整复跑见下一条。截图候选需人工视觉审核，因此 R7 未通过。
- Shiki 修复后、KaTeX 更新后的完整 Chromium source CT：76 项，74 passed、2 个 opt-in benchmark skipped，无失败。完整 WebKit source CT：76 项，72 passed、2 项 screenshot baseline 缺失导致失败、2 个 opt-in benchmark skipped；其中不含 screenshot baseline 的非视觉 WebKit CT 为 70 项，69 passed、1 skipped，无失败。最新浏览器图已从仓库临时快照目录移至 `/tmp/markdown-r7-webkit-baseline-actuals/`；三张图已由主 Agent 检查，未发现明显截字或遮挡；此检查不能替代维护者视觉验收，正式基线仍须确认字体/OS 规范后建立。当前不把缺图失败改成 skip，也未提交基线图。
- 主 Agent 独立执行 `pnpm build:components` 与 `node scripts/test-package-consumer.mjs` 均通过。tarball consumer 使用 Vue 3.5.46，验证 workspace SVG 版本重写、dark theme、有序列表编号、图片 gallery 与 TypeScript/Python/Shiki 按需 chunk。该证据覆盖本机打包产物，不代表 develop 合并候选；仓库实际没有 `pnpm test:package-install` 根脚本，该命令仅属 develop/演练侧计划入口。
- demo 项目的 Playwright E2E 实际命令在 CI 草案中经 `pnpm -F ... test -- ...` 转发，报告了 2 passed；workflow 已将 `PLAYWRIGHT_HTML_REPORT` 定到实际 artifact 路径。云 runner 仍需首次验证，特别是 Node 20 与 macOS source CT 版本/字体截图环境差异。
- 主 Agent 独立重跑 standalone demo `type-check`、production build 与隔离端口 E2E，分别通过，E2E 2 passed。build 显示 demo 手工 vendor chunks 中 Mermaid 约 3157 KB、Shiki 1272 KB、KaTeX 518 KB（gzip Mermaid 859.76 KB、Shiki 176.46 KB、KaTeX 155.46 KB）；这是 demo 配置下高级能力 chunk 的成本，不等同于库初始包，但应纳入 P04 真实消费者资源图评审。
- 主 Agent 独立复跑 Markdown unit coverage（108 passed）与核心 coverage gate：整体 unit scope 97.9% statements/lines、95.06% branches、98.87% funcs；核心 scope 汇总为 97.77% statements/lines、93.65% branches、100% funcs，六个文件分别达到 95/90 门槛。source CT 为 Chromium 74 passed/2 opt-in skipped；WebKit 非截图 CT 69 passed/1 skipped，完整套件剩余两项失败仅为仓库尚无 WebKit baseline 文件。
- 当前 `markdown-quality.yml` 尚未运行 GitHub 云 runner；本机 Vue 3.5.46 tarball consumer 已通过，但 R7 的本地候选证据不能替代同 SHA 云 job。现已将 consumer 接入 `markdown-build`，由 Node 20/pnpm 9.15.0 runner 安装 Chromium 后执行；云 runner 首次执行仍需确认 staging 网络、浏览器安装和依赖安装行为。
- 2026-11-28 当前候选（`9e8bf1949`）主 Agent 全量 Chromium CT 为 `84 tests: 79 passed, 3 failed, 2 opt-in skipped`。三项失败均为 R6d 真实 Bubble 内容覆盖与 320/375px 几何；兼容测试已包含在全量发现中，没有用排除/预期失败把 suite 变绿。两版本 strict tarball consumer、components build、类型检查、115 unit 和 coverage 门禁已通过，但不关闭 G5/G6。
- 同一候选主 Agent 全量 WebKit CT 为 `84 tests: 75 passed, 7 failed, 2 opt-in skipped`：R6d 三项 Bubble、两项 Shiki notation transformer、两项缺失 WebKit baseline 的截图测试。前述“完整套件只剩缺图”的历史结论不适用于本候选；默认关闭 transformer 不等于显式开启的承诺通过。Playwright 缺图时自动生成的三张 WebKit 实际图已移至 `/tmp/tiny-robot-webkit-review-20261128`，未提交为正式基线。
- 新增只读手动 `.github/workflows/markdown-visual-candidates.yml`，以固定 Ubuntu 24.04/Playwright 1.62.0 容器分别生成 Chromium/WebKit 的三张 Linux phase0 候选图，显式检查三个非空 PNG 并上传候选/报告。主 Agent 静态审阅与 screenshot discovery 通过；本机无 Linux 容器运行时，未执行候选采集或云 workflow。正式 CT 当前仍是非容器 `ubuntu-latest`，环境对齐、候选人工审核与正式基线合入后重跑为待办，不将候选 job 绿色当作视觉或发布验收。

### R7b 记录（2026-11-29）：正式 CT 与视觉候选运行环境对齐

- 本地提交 `3abc0c566` 将正式 Chromium/WebKit CT 与手动视觉候选统一为 `ubuntu-24.04` runner、`mcr.microsoft.com/playwright:v1.62.0-noble` 容器及 `/ms-playwright` 浏览器目录。`CI=true` 保证不使用开发机 Chrome channel；字体与 fontconfig 使用同一容器环境。主 Agent 已独立检视两份 workflow，YAML 解析和 Prettier 检查通过；未安装 actionlint，未执行该工具。
- Chromium 报告目录统一为 `playwright-report/chromium`，WebKit 为 `.cache/playwright-ct-webkit/report`；手动候选 matrix 按浏览器选择对应报告路径，修正此前 WebKit artifact 与配置不一致的问题。保留严格失败、三个非空 PNG 检查及人工审核要求，正式测试不使用 `--update-snapshots`。
- 该提交仅完成配置对齐，没有生成或批准 Linux/WebKit 正式基线。本机未执行 Linux 容器或 GitHub workflow；同版本容器 tag 也不代替最终依赖快照、同 SHA 云测试和人工视觉验收。R7/G6 继续进行中。
- 2026-11-29 主 Agent 独立重跑 Shiki/Mermaid 候选完整 source CT：Chromium **84 tests / 79 passed / 3 failed / 2 opt-in skipped**，WebKit **84 tests / 77 passed / 5 failed / 2 opt-in skipped**。Chromium 三项均为真实 Bubble 内容所有权和 320/375px 几何；WebKit 同三项加两项缺正式 baseline 的截图测试，旧 Shiki 两项失败已关闭。三张自动生成的 WebKit actual PNG 移至 `/tmp/tiny-robot-mermaid-shiki-final-webkit-20261129`，未提交或批准为 baseline。此次结果不替代后续 develop 集成候选或云 CI。

### SEC08 依赖审查初始记录（2026-11-23，未结案）

- `pnpm -F @opentiny/tiny-robot list --depth=0` 与本地安装的 manifest 交叉核实：markdown-it 14.3.3、DOMPurify 3.4.18、KaTeX 0.17.0、Mermaid 11.15.0（后由 R3d 精确升级至 11.16.1）、Shiki/transformers 2.5.0、Highlight.js 11.12.0、markdown-it-footnote 4.0.0、unicode-segmenter 0.14.5。这是本机当时解析结果，不代表 peer range 消费者或未来 CI 必然安装同版本。`pnpm-lock.yaml` 存在于本地但被 Git 忽略，尚无提交的锁文件保证。
- 上述直接依赖 manifest 的许可证依次为 MIT、`MPL-2.0 OR Apache-2.0`、MIT、MIT、MIT、BSD-3-Clause、MIT、MIT；尚未完成所有传递依赖与发布产物的许可证清单审查。
- 主 Agent 实跑 `pnpm audit --prod --json`，全 workspace 返回 2 high、13 moderate、6 low（退出码 1）；原始结果暂存在 `/tmp/markdown-dependency-audit.json`。该总数含 docs、其他组件及其开发服务器路径，不能全归因到 Markdown，也不能直接视为 Markdown 安全通过。
- 与 Markdown 直接相关的 Mermaid 11.15.0 曾命中 [配置原型污染](https://github.com/advisories/GHSA-c4c3-pg64-4m4v)、[CSS 注入](https://github.com/advisories/GHSA-6x64-9x62-f2gx)、[Architecture 原型污染](https://github.com/advisories/GHSA-3rrr-jr9j-h3q3)、[XY Chart 无限循环](https://github.com/advisories/GHSA-2v8p-3f2j-5mp7) 与 [Radar DoS](https://github.com/advisories/GHSA-rhh3-jpg6-66xh)；R3d 精确升级至 11.16.1 后，这五项不再由当前 `pnpm audit --prod --json` 报告。升级仍需结合 SEC08 路径审查和回归评估，不把 `securityLevel: strict` 当作独立不可达证明。
- KaTeX 直接版本 0.17.0 与 Mermaid 传递版本 0.16.47 命中 [既有原型污染可能绕过 trust](https://github.com/advisories/GHSA-238p-pmpm-9mq7)，审计建议 `>=0.18.2`；该公告有原型污染前提，须结合调用配置分析，不能仅凭 `trust: false` 或 severity=low 关闭。
- 当前 `vite.config.ts` 将 markdown-it/DOMPurify 及重型运行时 external，高级模块源码使用动态 import；组件 build 已通过。external/lazy 不等于漏洞不可达，最终 tarball 消费与 chunk/资源图仍待验证。SEC08 与 G2 保持未通过；不自动升级 Tiptap/Vite 等其他包来混入本次 Markdown 修复。
- KaTeX 公告复核：GHSA-238p-pmpm-9mq7（CVE-2026-103923）受影响版本 `>=0.11.0 <0.18.2`，触发前提为已有原型污染或 renderer options 原型被攻击者控制。第一方 `renderKatex.ts` 动态加载直接依赖最初为 `katex@0.17.0`，现已升级 `0.18.2`；传入 own `trust:false` 并 catch 渲染异常。Mermaid 11.16.1 默认 core 入口则动态导入其 external `katex@0.16.47`，与发行包附带的 `mermaid.esm` 内嵌 0.16.45 是不同路径。pnpm override 无法重写内嵌 bundle，但可改变当前 core 的 external 依赖解析；仅修改本仓 override 也不会自动约束组件库所有消费项目，仍须设计发布边界。运行时探针和净化成功是减轻因素，不能将旧版本记为已修复。两条路径及最终消费者依赖策略未关闭前，SEC08/G2 保持未通过。

顺序：R0→R1/R2；R3/R4 可以在范围冻结后独立准备，R5 基线应在性能修改前采集；R6 检视贯穿各阶段并在集成后收口；R7 对最终候选执行，R8 接在必选技术门槛之后。能力/依赖/构建或主题变动会使对应旧证据失效，需按影响重验，不机械重复所有历史试验。

每个实际验收项在执行时追加如下记录，保存在本路线的阶段日志或 CI artifact 中；日志只保存长期结论和证据索引，不把大量二进制/运行输出提交进源码：

```text
阶段/用例编号：R? / U01、C03、SEC04……
状态：待执行 / 进行中 / 失败 / 通过 / 条件不适用（理由）
候选 commit / 上游基线 / 是否含未提交生产差异：
依赖快照、Node/pnpm/Vue/浏览器/OS/字体/DPR：
测试层：unit / source CT / source E2E / dist consumer / 人工
输入 fixture / 配置 / chunk 序列或随机 seed：
实际命令与开始结束时间：
预期不变量 / 实际结果 / 错误与重试：
日志、trace、截图、请求图、性能原始数据的路径或 artifact：
缺陷严重性、位置、修复 commit 和回归编号：
主 Agent 检视结论 / 人工验收人：
预算或兼容例外、范围、负责人和关闭条件：
下步与文档进度更新：
```

编码子代理的阶段提示至少包含目标契约、允许文件范围、现有测试、需新增的具体用例编号、禁止回归的安全/源码保真边界、建议窄范围命令及必须回报的证据。主 Agent 验收后更新本表再本地提交；编码完成但验收失败应继续标记进行中。

## 每阶段工作记录模板

实施者每阶段在 PR 描述或工作记录中填写：

```text
目标与问题：
影响的公开契约/API：
源码路径：
实现选择及未选方案：
Fixtures/测试：
验证命令与结果：
性能或截图证据：
风险、回滚方式：
设计/路线文档更新：
```

## 开发反馈闭环

实现过程中遇到的问题按以下顺序处理，避免只把纠正写成下一位 Agent 可能忽略的说明：

1. **描述可复现失败：** 记录输入、配置、状态转换、实际结果和预期结果。对于 Markdown streaming，保留每个 chunk 的输入而不是只记录最后字符串。
2. **先建最小验证：** 用 CT、纯函数测试或固定 fixture 锁定 bug；需要视觉判断时冻结截图条件，需要状态推理时画转换表/状态图。
3. **修复根因：** 检查重复的解析规则、两套状态来源、过宽 watcher、异步失效和节点协议映射，不只覆盖当前例子。
4. **沉淀可执行护栏：** 判断是否需要类型/API 收窄、lint 规则或架构依赖规则。只有反复出现且规则有清晰替代路径时才新增全局禁令。
5. **让评审看到证据：** 报告相应测试、截图/录屏、profiler 或构建输出；说明仍未覆盖的边界。
6. **补充文档原因：** 将 API 意图、权衡和运维/升级限制记入设计文档；不要复制已有测试可以表达的行为规范。

### 本路线优先沉淀的错误类别

| 错误类别                             | 可执行约束                                | 评审证据                                  |
| ------------------------------------ | ----------------------------------------- | ----------------------------------------- |
| fence scanner 把代码体内容当闭合标记 | 纯函数 chunk 序列回归与完整静态解析一致性 | 每个 chunk 的 stable/tail 结果、final DOM |
| 旧异步高亮覆盖新代码                 | deferred Promise 逆序完成 CT              | 展示内容和 language/engine 对应最新请求   |
| 展示 prop 触发无关 Markdown parse    | parse count CT                            | 同一 fixture 下功能切换前后 parse count   |
| token→node→Vue 丢失语义属性          | parser/renderer contract CT               | 起始编号、表格 alignment 等 DOM 断言      |
| demo 和生产默认不一致                | 默认 props 的 demo/e2e visual baseline    | 无额外 style override 的截图              |
| streaming finalized 状态残留临时内容 | 原文与 finalized snapshot 等价测试        | stream 前/后状态截图或 DOM 文本比较       |

### 状态图与注释约定

- Streaming 可视状态至少覆盖 `idle → streaming → settling/finalized`、append、rewrite/reset 和异步任务取消。新增状态或转换前更新转换表和相应测试。
- 复杂时序先画轻量 Mermaid state diagram；图不取代测试，也不要求给每个简单组件状态都画图。
- 注释保留给算法不变量、安全策略和非显然取舍。若某个注释只是解释“为什么这段明显代码存在”，优先改进命名或结构；若注释陈述必须始终成立的行为，尽量同时由测试/断言保护。
- 不将“一概禁注释”“一概禁定时器”“一概禁某 API”作为默认治理方式。先定位重复故障；全局规则需明确适用范围、错误信息和允许的受控出口。

## 不允许跳过的决策

- 默认视觉改变：先有同条件基线和多场景截图。
- 解析器或流式库新增：先列出替代/删除的自有代码及未覆盖语义。
- 高亮引擎变更：先冻结 token 主题与代码外框，报告消费构建体积。
- 任意 HTML/sanitizer 变更：先执行安全 fixture 和 sandbox 行为验证。
- 引入节点缓存：先证明跨块引用/脚注等依赖如何失效；rewrite 不满足即不能上线。

### R2a 记录（2026-11-23）：异步 parser 失败回退

- 缺陷：自定义 parser 同步 throw 或 Promise reject 会从 watcher 向外抛出；当前内容更新失败时仍显示上一个成功文档，容易让用户把旧答案误认为最新结果。
- 修复：仅对当前 request 捕获失败，提交当前 source 作为 Vue text node，并同步 `parsedStableContent`。Vue 文本渲染按文本转义，不经过 HTML 注入。失败不计入成功 parse count/profiler；正常成功路径、pending 显示不变。过期请求和卸载请求不能改写当前状态。
- CT 新增 4 项：current async reject 与 script-like source 回退；同步 throw 回退并恢复；新请求成功后旧请求 reject；卸载后 reject。每例检查 `pageerror` 与 `unhandledrejection`。phase2 原逆序解析测试已调整为真实的 latest-first resolve、stale-later resolve。
- 主 Agent 独立验收：failure + phase2 source CT **12 passed、1 个既有 opt-in benchmark skipped**（`/tmp/markdown-r2a-review.log`）；组件 type-check 与 test `vue-tsc` 通过；Prettier 与 `git diff --check` 通过。此为源码 alias CT，不表示 dist 或独立消费者已验证。
- 状态：R2a 子阶段验收通过；R2 整体继续进行中，后续还须核实 parser 失败时 stream/profiler 状态可观测性、highlight failure、组件复用、多实例及 Bubble 集成。

### R2f/R1 记录（2026-11-29）：队列卸载清理与四实例生命周期

- 缺陷与修复：`useStreamRevealQueue` 的 finalize timeout 原先在 Vue effect scope 停止后仍回调；现在在 `onScopeDispose` 清理该计时器。新增回归在停止 settling scope 后推进 10 秒，要求不再 finalize，并验证另一实例计时器不受影响。该修复不改变正常实例的 finalize 时序。
- 9 项新增 unit 覆盖 scope/watch 清理、禁用队列、排队/动画/streaming 状态、空块、错误 key、尾块追加、profiler 去重和 reset。主 Agent 独立 unit coverage：11 个测试文件、147 passed；队列行/语句 97.20%、分支 90.26%、函数 100%；显式纳入范围行/语句 98.01%、分支 94.50%、函数 97.45%。核心 coverage gate 与组件 type-check 通过。这里的百分比不代表全部 Markdown 源码覆盖率。
- 新增四实例 CT 保留每次更新后的真实输入，逐一 append/rewrite/finalize，并检查其他实例 text、parseCount、snapshot、rewrite/reset/pending 不变；有 pending 时卸载后 DOM roots 为零，重挂后状态重新建立。主 Agent 在 Chromium/WebKit 分别运行 lifecycle + streaming：各 5 passed。测试包 vue-tsc 通过。
- 主 Agent 另完成组件 production build 和 Vue 3.5.46 fresh packed consumer，包含高亮懒加载/异常回退验证；该 build/consumer 发生在后续 profiler 修改之前，仅作为本队列修复及既有路径证据，不验证后续 profiler 改动。
- 资源边界：本项验证 scope 计时器清理与实例隔离，不以 DOM 归零推断全进程无内存泄漏。profiler 有界记录与 P05 真正 10 分钟持续运行仍待独立验收；R1/R2/R5 未整体结案。

### R5b/R1 记录（2026-11-29）：profiler 有界记录与指标语义

- 代码检视发现 `trackedBlockKeys` 在长期 session 中保存所有历史 key，`maxEvents: Infinity` 也会使内部事件数组失去有限上限。新增归一化将 maxEvents 的有限值向下取整并钳制在 8–256，非有限值回退默认 48；resolver 和直接 creator 都走同一处理。内部事件 buffer 最多 256，公开 timeline 仍最多展示 48，不能仅凭 timeline 长度证明内部 buffer 上限。
- block key 使用最近 256 个 distinct key 的有界窗口，重复 key 刷新位置；`trackedBlockCount` 因此不再表示整个会话历史块总数。现有消费者用于诊断展示，不用于内容渲染；累计 event/commit 计数不因窗口淘汰丢失。`reset()` 清空窗口和累计状态；关闭采样暂停记录，重新启用保留既有 session。已同步公开类型注释、API/设计文档与诊断面板文案。
- 9 项新增 unit 通过公开 recorder 保护归一化、真实 timeline 收窄后的最近条目和累计计数、重复 key/资源上限、响应配置、reset、实例隔离、禁用全部 recorder、parse/diff/frame/FPS/root/block/token 聚合及 Date fallback。主 Agent 独立全 unit coverage：12 文件、156 passed；profiler 行/语句 99.13%、分支 95.62%、函数 100%，已纳入明确 include 和单文件 95/90 gate；当前总显式 scope 行/语句 98.19%、分支 94.66%、函数 97.74%。既有核心 gate 保持通过，未降低阈值或通过排除代码达标。
- 主 Agent 已完成组件 type-check、组件 production build 和 Vue 3.5.46 fresh packed consumer；来源码持续运行 CT 另按 P05 记录，不能将本项有界窗口结论写成整体无内存泄漏。最终全套、稳定设备/SLO、监听器/观察器与 GC 后内存趋势仍须按 R5 继续验收。

### R5c 记录（2026-11-29）：多实例持续运行与分段诊断

- 新增长跑入口：`TINY_ROBOT_MARKDOWN_SOAK=1 pnpm -F tiny-robot-test exec playwright test -c playwright-ct.config.ts --workers=1 --reporter=json src/markdown-ct/tr-markdown-soak.spec.ts`。WebKit 使用 `playwright-ct.webkit.config.ts`，两条 lane 顺序执行；未设置精确值 `1` 时默认跳过，常规 CT 不隐式增加 10 分钟。
- 固定 seed `0x5eed`，4 个独立 animated 实例，每轮 2–5 次真实 prefix 更新、定期 rewrite/finalize；至少 100 轮且真实持续至少 10 分钟。alpha 使用同一组件 key 保持整个 session，其余实例每 25 轮重挂；最后检查所有实例 finalized/pending=0，并与对应 static 的文本及语义 DOM 对比（保留链接 href、有序列表、表格对齐等）。输入最长 12K 是 fixture 支持范围，不外推到任意文档规模。
- Chromium 主 Agent 首轮真实执行 **1 passed（10.1 分钟）**；该轮使用 line reporter 的 body attachment 未生成独立 JSON，保留通过结果，但不填写未读取到的交互/资源最大值。随后仅修正报告保存方式：先在 `testInfo.outputPath` 写 JSON 再 path attach，不修改测试时长或交互逻辑。WebKit 主 Agent 随后完整执行 **1 passed（10.0 分钟；总命令约 10.05 分钟）**，raw report 已实际落盘并复核：600154ms、566 轮交互、1944 次真实更新、330 次 rewrite、566 次 finalize、22 轮部分实例重挂；pageErrors 为空，最大 DOM 节点 160、source 2451 字符、tracked keys 103、timeline 48。这里实际 source 最高约 2.5K，12K 只是防止 fixture 无界增长的上限，不能写成已验证 12K 长跑。WebKit 不支持本报告的 heap API/GC，相关值为 null。
- 报告记录 source 长度、DOM text 长度、DOM 数、累计事件、timeline、tracked keys/当前块数、pageerror 和浏览器可用 heap 信息。timeline 必须有界；DOM 数只作为趋势观测，不作为内存预算。未 monkey-patch 框架 timer/RAF/listener，不把全局计数误认为本组件资源；本次不能关闭 GC 后内存趋势、所有监听器/观察器或完整 P05 门禁。队列 timeout 清理由 R2f 独立 fake-clock 回归保护。
- 下一项定向诊断：以完全相同的 2K→10K append/rewrite 语料比较 basic/animated，从已 settled 的 initial 状态开始，分别记录 update→marker、marker→deactivate API 完成、deactivate API 完成→finalized；两个时点保留 profiler。每场景 2 warmup + 20 measured，Long Task 仅保留完整 entry 列表并标注分段重叠，跨界任务不可重复相加；不支持 API 的浏览器使用 null。各段 p95 必须直接由各段原始样本计算，不能相减两个 p95。该 probe 已由主 Agent 独立在两浏览器执行（各 1 passed），下列数据仅作诊断，未做生产优化，不构成性能准入通过。

#### R5c 分段诊断结果（2026-11-29）

每组 2 warmup + 20 measured；同一浏览器内 basic/animated 使用完全相同 source。初始先 inactive/finalized，再同内容激活并让出一帧，之后才开启 observer。append 明确前缀关系、rewrite 明确非前缀关系；animated input profiler 同时断言 append/rewrite 计数。数据单位为毫秒，以下均为各区间原始样本直接计算的 p95。

| 浏览器/操作      | 模式     | update→marker | marker→deactivate API完成 | deactivate API完成→finalized |
| ---------------- | -------- | ------------: | ------------------------: | ---------------------------: |
| Chromium append  | basic    |           5.1 |                       2.8 |                          3.2 |
| Chromium append  | animated |           5.8 |                       3.1 |                        370.0 |
| Chromium rewrite | basic    |           4.6 |                       3.0 |                          2.4 |
| Chromium rewrite | animated |         501.9 |                     286.5 |                        436.4 |
| WebKit append    | basic    |            19 |                         4 |                            2 |
| WebKit append    | animated |            20 |                         8 |                          367 |
| WebKit rewrite   | basic    |            20 |                         3 |                            2 |
| WebKit rewrite   | animated |          3123 |                        41 |                          108 |

- Chromium rewrite animated 的区间 Long Task count p95 为 2/1/1，其他三组均为 0；跨区间任务以同一 raw entry index 标识，不把三个计数或耗时简单相加。WebKit 不支持 Long Task API，报告 entries/counts 为 null，不能描述为没有长任务。
- Chromium animated 的 parser 平均值中位数约 0.4ms，block diff 约 0.13ms。它们不解释 0.5–3 秒量级差异；生产优化优先采集 rewrite 的浏览器 trace、grapheme span 数和 Vue patch 调用栈，再评估已稳定前缀合并为文本/少量分段节点。不能仅凭此数据断言已经证明具体函数是唯一瓶颈。
- marker 通过 textContent/locator 可观察，文本可能已在 DOM 中但仍透明或处在 tail；它不是完整内容用户可见帧。该 warm probe 与早期 active-initial benchmark 的输入形状、准备状态不同，5.8ms 不能与历史 416ms 对比后宣称优化提升。WebKit rewrite 到 marker 更晚，之后只余 108ms 不代表其 settle 实现更快。
- frameMaxMs 当前仅量测文本节点 post watcher 的采样片段，不含 computed/Vue patch/layout/paint，也不是整个 RAF。源码事实与设计文档已校正，不能用约 0.1ms 的该指标否认浏览器实际阻塞。
- raw/summary 均通过 testInfo.outputPath 写文件并 path attach；主 Agent 已另存 Chromium/WebKit 原始 JSON 到本机 /tmp 备份。此结果不关闭 R5，WebKit 长段落 rewrite 为下一轮明确优化目标；暂不优先引入 parser cache 或替换 parser。

### R0/R7c 记录（2026-11-29）：打包消费者依赖证据与安装重放

- 现有 consumer 增加显式 opt-in：`TINY_ROBOT_CONSUMER_EVIDENCE_DIR=/tmp/markdown-consumer-evidence node scripts/test-package-consumer.mjs`。未配置时维持原流程；配置后在成功或失败清理前保存 tarball、SHA-256/SHA-512 integrity、source/packed manifests、source manifest 哈希、git SHA/dirty、Node/pnpm/浏览器版本、registry origin、选定 runtime/peer/传递依赖的版本与 license metadata、Mermaid 实际 core 入口和 nested KaTeX 路径。
- artifact 包含 `consumer/package.json` 和该次安装的 pnpm lockfile，local tarball 相对指向旁边 `tarballs/`。主 Agent 独立完整 packed consumer（Vue 3.5.46）通过，随后在保存的 consumer 目录以 `pnpm install --frozen-lockfile --strict-peer-dependencies --ignore-scripts` 重放成功，并重新确认 Mermaid→KaTeX 仍为 0.16.47。tarball SHA-256 已逐个重新计算核对一致。
- 初版证据 helper 曾误用 pnpm symlink 路径导致 runtime 无法 resolve、`pnpm list --depth Infinity` 无界展开报 Invalid string length；主审发现后改为 realpath 锚点和 depth 1 有界 graph。graph 明确标为 truncated，完整安装解析由保存的 lockfile 描述；不把有界 graph 当完整依赖树。关键 metadata/core 导入或 graph 失败会让 opt-in evidence 返回非零，同时保留原 consumer 错误、browser/preview/临时目录清理。
- 最终元数据 helper 已由主 Agent 使用保存后重放的真实 consumer 独立执行；直接 KaTeX 0.18.2、Mermaid 11.16.1→KaTeX 0.16.47 均被正确记录。import-only/type-only 包区分 entryResolved 和 metadataResolved，不把没有 require 入口误判为未安装。peer licenses 已记录；khroma 的安装 manifest 缺少 license 字段，保留 unknown，仍需核实 license 文件，不能外推全依赖许可证审查已完成。模拟缺依赖/consumer 失败也实际产生 evidence-failed 和原始错误。
- 脱敏范围：registry 仅保留 origin，诊断和 module audit 删除 workspace/consumer/pack/home 绝对路径，主 Agent 检查最终 JSON 未保留本机用户名或临时路径前缀；不会读取凭据配置。证据只保存本机临时目录，未提交 lockfile/tarball 或改变全仓依赖策略。
- 限制：该快照证明一份实际产物和一次安装结果，不保证未来 unlocked 安装、其他 registry、其他 peer 版本或其他 bundler 相同。暂不接云 workflow，不关闭 R0/G0 或 R7/G6；同 SHA 最终候选、可复现依赖策略、完整许可证/安全处置与正式截图基线仍待。

#### R5d 页面内部 marker 与 RAF 诊断（2026-11-29）

- 新增 `TINY_ROBOT_MARKDOWN_RENDER_TIMING=1` 的独立 opt-in spec，使用与 R5c rewrite 完全一致的 10059 字符输入；2 warmup + 5 measured，只作瓶颈判别。MutationObserver 以 root.textContent 检查 marker，先记时间再采 DOM；下一 RAF callback 用 performance.now 单独采样，并保留 callback timestamp；locator 时点独立记录。先前独立 fixture 因 marker 前双换行只观察到小尾部 DOM，已撤回，不能用于解释 R5c。
- 主 Agent 独立 Chromium/WebKit 均 1 passed。两者在 marker 第一次出现时均有 9691 元素节点、9501 grapheme span，finalized 后降到 190 元素。Chromium 五个 measured 样本：内部 marker 约 15.6–16.7ms，update API 188–220ms，marker 后下一 RAF 49–70ms，locator 434–484ms。WebKit：内部 marker 14–15ms，update API 1555–1607ms，marker 后下一 RAF 1558–1719ms，locator 3034–3174ms。保留 raw 数据和异步 marker/finalized 截图，主 Agent 已查看 WebKit finalized 图。
- 结论：不能把 locator 的 3 秒全部作为正文第一次进入 DOM 的延迟；内部 marker 很早出现。但 WebKit 下一 RAF 仍推迟约 1.6 秒，update API 也有类似等待，大量动画 span 的浏览器工作值得优先归因和优化。探针包含 DOM 计数及最多 8 个 getComputedStyle opacity 读取，会扰动 style/layout；当前尚无调用栈 trace，不能宣布单个函数已被证明为唯一瓶颈，也不将此诊断作为 SLO。
- 下一实现候选：仅在当前文字节点内部将已完成动画的连续 grapheme 合并为文本/少量分段节点，为实际新插入或仍 fading 的区间保留 span；保留 block/inline 语义边界、已有 birth 时序、append 不重播、rewrite patch/reset、emoji/grapheme、选择/复制及 reduced motion 行为。先形成数据结构与回归，再做同语料双浏览器前后对照，不能直接关闭动画、更改 preset 或删功能来使性能测试通过。

#### 下一轮执行顺序与优化前审查

1. **R5 动画 DOM 原型：** 先审查 scheduler births 在 rewrite 后是否单调，不能假定可二分；不先扩大公开 controller API 或引入 token identity 系统。优先以文字节点为边界生成纯 render plan，将已完成连续字符合并，保留真实 fading 字符及未到 birth 的隐藏时序。只有已显示前缀合并不足以减少初次 rewrite 的 9501 个同时 fading span 时，才评估同 birth 连续字符分组；分组必须保持换行、空白和原有节奏，不能无条件 inline-block 改版。先 unit 验证文本/grapheme守恒、prefix/middle/suffix、patch/reset、非零 offset，再接 Vue 与双浏览器 CT/截图和相同 phase/timing 对照。需要稳定 token identity 的方案须证明收益与选择/键值契约后再改 scheduler，不直接按研究建议扩大改动。
2. **R3 静态预览：** 先完成字体/Flex/Grid/border/calc 的真实视觉保留 fixture，再修订 CSS 策略并做解析阶段零外联 canary；当前临时原型不接生产。两阶段分别保护 static 默认和显式 interactive，原始 source/copy/download 不变。Mermaid 传递 KaTeX 风险另行收口，不能用本地 override 冒充 fresh consumer 修复。
3. **R6/R7 集成：** 真实 Bubble 三项失败、最终 develop 集成和 sanitizer peer 边界继续保留，不能在 Markdown 内绕过父组件所有权；正式 Linux/WebKit 基线、同 SHA 候选、依赖复现策略、人工读屏/UI及业务试用仍未通过。当前所有提交仅本地，未推送/运行云 CI/发布。
4. **本轮收口证据：** 队列/profiler 修复、双浏览器长跑、phase/timing 诊断及消费者 evidence 均已独立验收并本地提交。最后复跑核心 coverage、组件与测试类型检查、独立 demo 类型/production build 和 E2E（2 passed）通过；没有对新增用例后的完整 source CT 作全绿声明。156 unit 和当前显式 scope 覆盖率仍适用，正式整体准入保持进行中。
