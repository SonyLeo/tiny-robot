---
outline: deep
---

# TrMarkdown 当前设计

本文记录 TinyRobot Markdown 的当前架构决策、职责边界、用户体验契约和实现约束。实施顺序、阶段任务与验收门禁见 [Markdown 实施路线](/guide/markdown-rendering-roadmap)。本文以 `feat/markdown-comp` 当前实现和 2026-11-22 技术评审为基准；代码与本文冲突时，应先确认代码是否有意改变契约，再同步更新本文和路线图。

## 产品目标

`TrMarkdown` 是 TinyRobot Vue 组件库的第一方 Markdown 视图层，服务独立组件和 Bubble 消息。用户只提供 Markdown 内容及少量场景选项，就应获得统一、易读、安全、适合 AI 回答的默认输出。组件库负责默认排版、交互、主题适配、能力开关和流式行为；业务可以通过受控组件映射与 token 定制真实需求，但不应被迫自行挑选 renderer、重写 Markdown CSS 或分别接入代码块、公式和图表。

对标 LobeUI 的对象是体验与能力完整度，不是 React 实现、DOM 结构或所有默认视觉。可见差异应通过同语料截图确认。解析器选择主要影响语法正确性、节点语义和扩展成本；CSS、组件结构、主题值与交互状态才直接决定大部分外观。

### 成功标准

- 独立 `TrMarkdown` 与 Bubble Markdown 在同一变体和主题下遵循同一套默认排版与组件行为。
- AI 常见回答在静态、生成中、重写和完成后均语义正确，没有旧内容残留或临时解析状态泄漏。
- Markdown 节点由 Vue 组件渲染，代码块、媒体和增强能力有清楚的默认交互与可访问状态。
- 不启用的重型功能不进入初始同步执行路径；新增依赖需证明其减少的维护或改善的行为大于加载、升级与安全成本。
- 功能、视觉、性能和安全都有可重复的测试语料，不以单一 demo 截图或“感觉更好”作为验收。

## 当前架构

主数据流如下：

```text
content + public options
  -> streaming state (stable content + temporary tail)
  -> markdown-it parser adapter
  -> TrMarkdownRenderNode[]
  -> citation/node transforms
  -> Vue node and feature components
  -> themed DOM
```

animated 模式在解析稳定内容后继续经过 block diff、reveal queue、token scheduler 和文本动画。非文本节点遵循明确的跳过或独立呈现策略。基础流式模式与动画流式模式是同一解析语义上的两种呈现策略，不得引入另一套静态/流式 Markdown 语法解释器。

### 职责划分

| 层           | 当前职责                                                                         | 主要位置                                                                                                                             |
| ------------ | -------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| 公共组件/API | props 默认值、能力配置、上下文、独立/Bubble 共用入口                             | `TrMarkdown.vue`、`index.type.ts`、`context.ts`                                                                                      |
| 输入与流状态 | stable content、临时 tail、未完成结构 hold、平滑边界                             | `runtime/useMarkdownStreamStateRuntime.ts`、`stream/useMarkdownStreamState.ts`、`useIncompleteMarkdown.ts`、`useMarkdownSmoother.ts` |
| 语法解析     | markdown-it 规则/插件及 token 到 TinyRobot 节点的转换                            | `parser/markdownItAdapter.ts`、`parser/*Plugin.ts`                                                                                   |
| 内部节点协议 | parser 与 Vue renderer 之间的当前约定                                            | `TrMarkdownRenderNode`，定义于 `index.type.ts`                                                                                       |
| 渲染         | 按节点类别分发到语义组件，集中处理默认与覆盖组件 props                           | `utils/render.ts`、`utils/renderers/*`、`NodeRenderer.ts`                                                                            |
| 高级呈现     | 代码围栏、HTML 预览、Mermaid、KaTeX、脚注、alerts、图片 gallery、citation        | `components/*`、`utils/*`                                                                                                            |
| 主题和排版   | TinyRobot theme tokens、Markdown 私有 CSS variables、default/bubble/article 变体 | `styles/markdown.less`、主题 provider                                                                                                |
| 质量面       | 组件契约、集成 smoke、固定 fixture、演示及性能观测                               | `packages/test/src/markdown-ct/*`、`packages/test/src/markdown/*`、`packages/markdown-demo/*`                                        |

`TrMarkdownParserAdapter` 目前是实现插槽，不是成熟稳定的任意 parser 扩展协议。适配器必须产生 renderer 认得的当前节点协议。未通过真实第二实现验证前，不把内部节点协议升级为公共通用 IR，不为理论上的多 parser 提前增加版本、能力协商或通用插件面。

## 技术选择

### Markdown 解析

当前保留 `markdown-it` 和 `markdown-it-footnote`。markdown-it 有稳定的 token、插件和规则边界，足以承载现有组件映射。它不负责输出视觉，也不提供 AI 增量/重写语义。更换 parser 需要逐项迁移 GFM 细节、脚注、数学、任务列表、媒体、自定义语义块、位置数据、引用变换、安全和回归语料。

默认 adapter 只在稳定源文、adapter 本身或有效语法配置变动时重新解析；数学和脚注的展示配置不影响语法开关。自定义 adapter 按完整有效 options 变化更新。引用元数据通过最近一次解析成功的原始节点单独计算，主题及展示选项也独立更新。解析仍按调用创建实例，便于保持文档状态隔离。

**只有出现硬需求才评估 Unified/remark/rehype 或 Comark。** 例如：现有生态缺少无法合理补齐的必需语法、多个内容来源必须共享 mdast/hast transforms，或服务端预解析文档能实测改善首屏。React 的 `react-markdown` 不能直接作为 Vue renderer。

生产依赖声明、实际安装版本、lockfile 和发布边界必须一起审查。当前源分支的 `packages/components/package.json` 仍声明 `markdown-it` `^14.1.0`，而外部调研讨论过 15.x。不要把上游最新版的修复算作当前消费方已获得的修复；版本升级需检查 breaking changes、安全公告、peer 范围、lockfile 和消费构建。

### 流式语义

流式状态被拆成四类问题，分别设计和验证：

1. **临时语法呈现：** 未闭合的结构可以暂缓进入正式节点树，或通过仅用于预览的补全字符串呈现。
2. **增量成本：** 何时重解析、如何稳定节点身份、是否缓存已完成区块，由实际 profiler 数据决定。
3. **重写正确性：** 非前缀更新、插入、删除和整体替换必须使受影响状态失效；正确性优先于复用缓存。
4. **完成态收敛：** `active=false` 时以原始、未补全内容执行正式解析；输出必须与同一原文一次性静态解析一致。

当前实现通过 `stableContent` 与独立 `StreamTail` 隔离未完成内容，支持 link、image、table、code fence 等 hold，并提供 basic 与 animated 模式。`useIncompleteMarkdown.ts` 和 `useMarkdownSmoother.ts` 共用围栏扫描规则，识别行首围栏并保留原始输入偏移；最终 Markdown 语义仍由 parser 判定。系统要求减少动态效果时，流式内容使用基础呈现并保留 tail 和 active 状态。隔离试验表明 `remend` 可以补全部分未终止行内语法，但无法替代当前围栏、表格和尾部处理，且生成的链接或图片占位值需要额外的呈现策略。本轮不引入；若后续试验，补全只作用于临时显示，finalized 仍解析原文。

不得因为“按块缓存”看似更快就直接引入哈希缓存。文档级引用定义、脚注、前置 HTML、表格结构等可能影响先前区块。优化前先量测 parse count 和 parse cost；若采用缓存，必须证明依赖边界，非 append 更新采用保守失效。

### 代码高亮与代码块

普通代码高亮通过引擎接口独立于 Markdown parser。当前默认 Highlight.js，可选 Shiki，语言/主题按需加载。Highlight.js 补齐了 Python、SQL 和 YAML；Shiki 仍按自己的白名单工作。未知语言以纯文本显示。新代码等待着色时立即显示原文；同一源码等待主题或引擎变化时可继续显示原有高亮。只有最新请求能更新展示，禁用和卸载使等待中的请求失效。语言覆盖、主题、token engine、代码块容器和工具栏是不同变量。

Shiki 的普通 block 路径使用 JavaScript ES2018 regex engine；显式 `enableTransformer: true` 时选择官方 Oniguruma engine 并按需加载 `shiki/wasm`，两种引擎的 singleton 分开维护。Shiki 2.5 core 本身静态引用 Oniguruma 辅助代码，普通 Shiki 的消费者构建可能加载该共享辅助 chunk；按需门禁针对真正的 `wasm-inlined` 载荷，不能把辅助代码请求误报为 WASM 已编译。Oniguruma 路径用于避免 WebKit 将 notation 行尾注释拆分成多个 token，导致官方 v3 transformer 无法消费 marker 的问题。默认引擎仍是 Highlight.js，transformer 默认关闭。官方 transformer 会将字符串中类似注释的 `[!code ...]` 也解释为 notation；需要显示完整字面量时保持关闭，复制始终读取原始源码。

官方内联 WASM 模块作为异步 JavaScript chunk 下载并在浏览器编译，不会产生单独 `.wasm` 请求；不能仅用“没有 WASM 请求”判断能力未加载。严格 `script-src` 下，WASM 编译需要宿主 CSP 明确允许（例如 `wasm-unsafe-eval`）；组件不修改宿主策略，加载或编译失败沿用精确原文回退。资源图、CSP 拒绝与允许场景均须在真实 tarball 消费者验证，不能由开发服务或隔离原型推断。额外体积只在显式 transformer 场景产生，实际增量以消费者构建记录为准。

先比较现有 Highlight.js 主题、调优后的 Highlight.js 与现有 Shiki 路径；同容器、同字体、同代码、同主题背景评估可读性，再量测首次文本可见、完成着色时间和实际消费构建的异步 chunk。只有产品明确要求生成过程中高亮增长中的代码块，才评估 `@shikijs/stream` 的 token recall 协议；它不处理整篇 Markdown 流式状态。

代码节点按交互分型：短代码/snippet、普通多行代码、完整交互代码块、Mermaid、HTML document preview。普通块默认提供合理的语言标识和复制能力；高级交互不得令短代码产生不必要的大面板。生成中的未闭合代码块先按 plain tail 展示、完成后高亮是当前可接受基线；若体验验证需要连续高亮，再独立试验流式 token renderer。

### 视觉与主题

Markdown 的视觉基线属于产品契约，不是下游项目的自由拼装选项。正式默认值应在 `TrMarkdown` 的 default/bubble/article 场景中定义，demo 展示这些默认值；除非 demo 是展示某一明确配置，不得注入一套与产品默认不同的字号、标题比例或间距后把它当作标准效果。

- `default`：通用内容展示。
- `bubble`：聊天密度，正文继承容器字号；标题按实际继承的字号计算，标题缩放系数为 `0.25`。默认值的人工视觉复核见实施路线。
- `article`：更舒展的阅读排版。
- CSS variables 只作为少数有稳定语义的主题/密度 token。组件库要规定默认值；不把每个 CSS 细节都升级成公共 prop。
- 视觉回归覆盖独立与 Bubble、light/dark、桌面/窄屏、普通及高级节点、流式完成前后。
- LobeUI 截图仅用于对照，不照搬 Ant Design token 或认为 CSS-in-JS 天生优于 Less。

截图比较分两层：双方原生默认视觉用于参考设计；统一基础 token 后用于隔离节点结构/能力差异。主题字体、容器宽度、line-height、标题比例和间距须固定，避免变量污染。

普通链接、脚注链接和 citation trigger 共用 Markdown 私有 `--tr-markdown-link-color`，hover/focus 共用 `--tr-markdown-link-hover-color`。默认值将主题 link/highlight 与 primary text 混合，以修复现有浅色主题的文字对比度；不改写公共主题 token。业务仍可在容器覆盖私有 token，但覆盖后的颜色与背景须重新验证。自动 axe 用例必须挂载真实 ThemeProvider、断言浅/深模式并扫描实际 surface；成功公式需保留 MathML/原式 annotation，图片预览需验证对话框名称和键盘焦点回收。自动扫描不替代 VoiceOver、缩放和视觉评审。

### 安全

- raw HTML 默认为关闭。开启后通过 DOMPurify 净化并以受控节点路径呈现；不要把 raw HTML 直接透传到 `v-html`。
- 如果 sanitization 后仍有其他会生成/改写 HTML 的处理步骤，sanitizer 必须位于最终 DOM 注入边界或对最终输出再次验证。
- fenced HTML preview 使用 sandbox iframe，不与 Markdown DOM 共用执行上下文。更改 sandbox token 必须有安全评审及 XSS/导航测试。
- URL 协议对 links、images、audio/video、补全产生的临时链接分别验证；未知或危险协议按文本/禁用链接降级。
- KaTeX `trust` 不因内容渲染失败而打开；资源限制保持明确。Mermaid 保持安全模式，不为解决图表兼容问题放宽 security level。
- 安全语料是任何 renderer/预处理候选的一票否决门禁。

Mermaid 使用模块级共享运行时，`initialize` 会修改全局配置。组件将每次 `initialize → parse → render` 作为完整临界区串行执行，等待 render 完成后才初始化下一实例；Mermaid 自身只对 parse/render 单次调用排队，不能保护两次调用之间的配置。当前任务的异常继续传播给实例错误态，队列在 resolve/reject 后均释放。该隔离只覆盖 TinyRobot 自有调用；业务直接调用同一 Mermaid singleton 修改配置仍属于受信扩展边界。实例卸载和旧结果丢弃继续由组件 revision 负责，排队不代表可中止已开始的第三方同步工作。

Mermaid 数学依赖与第一方公式依赖分别验收：`11.16.1` 默认 core 入口动态导入 external KaTeX，目前解析到受公告影响的 `0.16.47`；第一方公式的直接依赖已为 `0.18.2`。发行包附带的其他 ESM bundle 内嵌旧版不等于当前运行路径。默认 strict 渲染和最终 SVG 净化的探针结果仅是减轻因素；依赖修复须能传播到组件库消费者，并通过脱离 workspace 的实际产物验证，不能用本仓 override 或单一 audit 结论替代。

## 公共 API 边界

公开 props 和导出都视为长期 API。新增能力前先从真实调用方需求出发，不为了第三方 API 镜像而公开全部选项。

- `content`、`variant`、`streaming`、`features`、`code`、`link` 是第一方使用入口。
- `components`、`componentProps` 是受控的标签/节点展示覆盖，不等同于任意 parser plugin API。
- `renderOptions` 仅开放已有稳定调用场景支撑的 render hook。
- `parser` 输出须遵守当前 `TrMarkdownRenderNode` 协议；文档明确这是当前适配契约。
- `useMarkdownContext` 为公开响应式读取接口，改动要覆盖 consumer prop 更新。
- Bubble 是适配层，Markdown 的解析状态、私有配置和功能事实应留在 Markdown 子树。不得为正常 Markdown 迭代修改 Bubble 通用核心。
- root `data-stream-*` summary attrs 有 CT/E2E 消费者；除非有迁移计划，不删除、不扩张成无约束的 profiler 协议。

## 性能与发布边界

- 先区分核心路径和按需高级功能；Mermaid、KaTeX、Shiki、Highlight.js 子语言等不得无意进入不需要它们的初始 chunk。
- 每个高级功能核对源码 dynamic import、Vite/Rollup external 和最终 consumer build，不能仅依据源码里有 `import()` 就宣称发布包已按需。
- 解析性能通过 parse count、单次耗时、输入长度及节点数记录；生产逻辑不依赖 profiler telemetry。
- profiler 使用有界诊断窗口：`maxEvents` 默认 48，有限值向下取整并限制在 8–256，非有限值回退 48；快照 `timeline` 最多展示最近 48 项。`trackedBlockCount` 记录最近最多 256 个不同 block key 的窗口数量，不再表示整个会话的历史 distinct 总量；重复 key 刷新近期位置。event/commit 等累积计数仍按当前 session 统计，`reset()` 清空记录并开启新 session。关闭 profile 暂停采样，重新启用沿用已有 session；快照表示最后一次采样状态，不能用其 `enabled` 推断当前配置。
- `frameAvgMs/frameMaxMs` 当前只量测 `StreamAnimatedText` 的 post watcher 内部采样片段，不含 computed items 重建、Vue patch、layout/paint，也不是完整 RAF 耗时；帧间隔按各文本节点记录，不能把样本数量当作全局 RAF 次数。浏览器 Long Task/trace 才用于主线程阻塞归因。marker 的 textContent 可观察只证明文本进入 DOM，不证明透明度动画已结束或用户看到了完整内容。
- 对更新频率高的场景，分别量测 parser、highlight、DOM patch 和动画调度，定位瓶颈后再缓存/节流。
- 上游包体积页面、npm unpacked size 不等于 TinyRobot 实际 gzip。选型报告必须注明构建配置、入口和异步 chunk 触发点。

## AI 辅助开发约束

Markdown 维护会逐步增加自动化开发的比例，因此代码、API 和验证入口都应让正确实现更容易复用、错误实现更容易被发现。规则文件用于解释目标和需要判断的边界；可确定的行为优先落实为代码级约束。

- 每次修正 Agent 或开发者的错误时，判断它是否代表可重复的失败模式。若是，为其增加最小回归测试、类型约束、lint/依赖规则或更窄的 API；若只是单次特殊场景，不要把偶然修正提升为无条件规则。
- 优先修根因和消除歧义；测试错误输入与边界状态，不只测试理想路径。错误提示应指出受违反的不变量或建议的修复方向。
- 状态交互应先写状态/转换表；如状态较多或涉及用户可见流程，补状态图，再按转换表建立测试。图用于审阅和沟通，自动化测试才是可执行契约。
- 代码审查同时看验证产物：相关 CT/E2E 结果、关键状态截图或录屏、性能/包体数据、安全 fixture 结果。产物应能对应到具体场景和代码变更，不以“Agent 说已验证”替代结果。
- 文档用于说明为什么、阶段顺序和未覆盖限制。已有测试或静态规则能表达的事项，不应只记在 Markdown 文档或 AGENTS.md 中。
- 留下简洁且长期有效的注释，说明非显然算法不变量、安全边界或不易从代码推断的决策原因。禁止为了规避过期风险而一概禁用注释；不要用注释为临时绕过架构的代码背书。
- lint、类型规则和架构禁令应针对仓库中已观察到的反复错误，并提供合理替代方式。不要因为某次 Agent 选错 API 就全局禁用该 API。

对 `TrMarkdown`，优先将这些原则应用于围栏扫描、异步高亮请求、parse invalidation、节点语义映射和 stream lifecycle。每项实施后要留下对应测试或验证产物，避免把个案修补成只有文字描述的“规范”。

## 当前需处理的实现缺口

路线图以源码复核后再关闭以下事项：

Bubble 默认排版仍需按同语料截图完成人工评审。高亮视觉调色属于独立候选；当前结果支持补齐语言，尚不支持替换默认引擎。

这些是实现清单，不构成承诺所有行为已有回归失败；路线逐项定义验证方式。

## 生产就绪契约（待验收）

本节规定开发版进入正式生产版本所需的目标，不代表当前代码已经满足。实施项、用例编号、预算制定和证据索引统一见 [实施路线：生产收敛与发布验收](/guide/markdown-rendering-roadmap#生产收敛与发布验收)。历史阶段 6 的技术验证只对当时的代码和环境有效，不能代替最终合并候选验收。

### 输入、扩展与信任边界

- Markdown 内容、引用 URL、远程媒体地址和 HTML preview 内容按不可信输入处理。业务提供的 Vue 组件、render hook 和 parser adapter 属于受信任扩展代码；不承诺将任意恶意业务 JavaScript 沙箱化。内置路径仍须对 adapter 返回的 URL/HTML 在最终使用边界执行约定策略。
- 原始输入是复制、下载及完成态语义的唯一来源。临时补全、显示层着色和控制消息脚本不得写回源文。已收到的 Markdown 原文、JS 字符串切片和传输层字节解码是不同边界；组件不承担 SSE/UTF-8 字节解码职责。
- 允许语法、默认开启的能力、最大支持输入和超限行为须明确记录。支持的 CommonMark/GFM 子集与自定义语法逐项列出，不宣称完整兼容所有第三方扩展。
- 每个异步结果须绑定当前内容、配置和存活实例；状态切换、重新生成及卸载后，旧结果不得提交。扩展异常不得无提示地留下旧答案冒充新答案。

### HTML preview 权限与外联

- raw HTML 的宿主 DOM 净化与 fenced HTML 的 iframe 预览是不同安全模型，分别验收。预览即使允许脚本，也不得访问宿主 DOM、宿主存储或驱动顶层导航。
- 当前默认 sandbox 为 `allow-scripts`，保留 inline script 运行所需能力，同时保持 opaque origin；forms、modals、popups、same-origin 与 top navigation 均不授予。`sandbox` 配置仍可传入，但组件只保留 `allow-scripts` 及明确列入安全白名单的非宿主 token（当前为 downloads、orientation-lock、pointer-lock、presentation），未知或危险 token 会被过滤，不能借配置恢复宿主权限。
- sandbox 不等于完整网络隔离。HTML preview 的 `srcdoc` 在规范化 shell 的 head 首位注入 CSP：`default-src 'none'`，仅允许同文档 inline `script`/`style`；图片、媒体、字体、外部脚本/样式、`fetch`/XHR/WebSocket、frame、worker、manifest、object 与 form action 均禁止。meta CSP 不承担 `frame-ancestors` 等仅响应头有效的指令；iframe 自身的 `location`、meta refresh 和导航链接仍可能发起导航请求，这是当前 srcdoc 架构的已知边界，不能将此能力描述为完全不联网。opaque iframe 隔离、CSP 与真实请求拦截 CT 共同构成默认资源请求边界。默认权限、CSP、启动方式或 sandbox 覆盖规则的调整属于需同步文档的行为变更。
- preview 默认高度会归一化为有限整数 `120..1200px`（120px 保证最小可用预览，1200px 避免配置或消息占满页面）；auto-height 消息也受同一上限约束。消息处理校验发送窗口、实例标识、类型和数值；opaque origin 不可单独作为信任依据。卸载后移除监听，伪造消息不得改变其他实例。
- 宿主净化、KaTeX trust、Mermaid security level、危险 URL、iframe 隔离和敏感内容外联策略均是发布安全边界。不得因渲染失败放宽安全配置。

#### 受限静态预览设计（SEC04，实施前决策）

当前宿主隔离和资源 CSP 无法证明 iframe 零外联，且输入契约将 HTML preview 视为不可信内容。因此保留现状只能作为兼容行为，不能关闭默认受限预览门禁。后续候选应区分“静态派生预览”与“显式交互预览”；若增加公开配置，优先两个具有实际行为差异的模式，避免同时引入行为相同的 `sandboxed` 和 `interactive`。现有 `defaultMode: preview/source` 仍只控制展示页签，不兼任权限开关。本段记录实施目标；当前源码尚未实现，不能按目标宣称已有安全行为。

- 静态候选：原文单独保存，使用 DOMParser 和 DOMPurify 的明确 HTML allowlist 生成预览副本；不把未经净化的解析结果挂入宿主文档。预览 iframe 不授予脚本、same-origin、表单、弹窗和导航祖先权限；移除 script、事件属性、meta refresh、base、嵌套浏览上下文、表单行为及 anchor/area 的导航能力。SVG/MathML/foreignObject 默认不纳入，若要开放须有独立策略和请求级验证。资源 URL、CSS 的 url/@import、转义和 data SVG 必须单独验证，不能用简单正则或 DOMPurify 的 HTML 配置宣称 CSS 安全。
- 静态模式不执行现有 storage shim/auto-height 脚本；先保留受约束的配置高度和局部滚动，再独立验收高度策略。静态内容的排版、颜色和布局应有视觉保留测试；JavaScript 驱动的交互无法原样保留，必须在迁移说明中明确。
- 交互候选：由调用方显式启用当前 inline script 能力，继续 opaque sandbox/CSP 及宿主隔离，并明确 iframe 自导航属于允许边界。提示或点击确认只用于告知/启动，不能被记为网络隔离措施。自定义 `sandbox` 不得恢复宿主权限，也不得让静态模式重新执行脚本。
- 源码保真：三种操作 source/copy/download 始终读取原始 fenced body；静态净化、流式临时补全与控制 shell 只进入派生预览。测试保留 CRLF、末尾换行、BOM、特殊字符、未闭合输入、切换页签和流式完成，不将净化文本写回原文。
- 验收以 Chromium/WebKit 的真实 canary 请求为准：覆盖 meta refresh、anchor/area、脚本 location/assign/replace、表单、CSS URL/import/转义、外部资源、SVG/data SVG、nested frame/object 和重定向。静态受限路径不发生被禁止请求，交互路径保留声明允许行为并继续验证宿主隔离。现有自导航探针继续作为当前兼容行为的证据，不能删除后将缺少探针当成安全通过。

主 Agent 实施决策（2026-11-29）：组件处于开发阶段，按生产安全目标采用 `features.htmlPreview.mode: 'static' | 'interactive'`，默认 `static`；仅显式 `interactive` 启用当前 inline JavaScript 能力。该决策独立于 `defaultMode` 页签选项，保留 HTML/CSS 静态展示能力，也保留显式运行 JavaScript 示例的路径。静态模式使用 `sandbox=""`，调用方自定义 sandbox 不能恢复脚本；固定高度继续限制在 120–1200px，超出局部滚动，不注入 auto-height 或 storage 脚本。交互模式保留现有受限 sandbox、资源 CSP、消息来源校验和自动高度，并明确允许 iframe 自导航，不宣传零联网。

静态允许展示普通 HTML 结构、排版、颜色、边框、布局和表格；删除事件、导航属性、提交和嵌套上下文，默认不开放 SVG/MathML。图片仅评估明确 allowlist 的 raster data URL，外部资源默认不保留。CSS 必须通过 AST 解析和明确允许规则/属性/函数策略；未知、Raw、解析失败和资源相关值应拒绝，不能把 CSS parser 本身当作 sanitizer。优先验证 `css-tree` 的浏览器 lazy 路径、许可证和实际增量，完成原型及 escape/嵌套/坏输入测试后才引入；不沿用构建工具的传递依赖。净化前的 HTML 解析阶段同样属于零外联验收范围，须验证它不会提前发起图片/iframe 请求。

实施顺序：先固化正常视觉与恶意请求 fixture，再实现独立 HTML/CSS 派生文档构建器和 source 保真回归；之后接入 mode、更新交互示例和迁移说明，最后在 Chromium/WebKit 复跑真实 canary、流式三策略、多 iframe 生命周期及生产消费者。既有脚本用例只在语义确属交互时显式设为 `interactive`；必须新增无 mode 配置的默认静态安全测试，不能把所有旧用例改成 opt-in 后漏验默认行为。视觉保留与安全请求均通过前 SEC04/G2 保持未通过。

静态 CSS 原型评审（2026-11-29）：临时 `css-tree` allowlist 原型通过恶意输入及资源边界单测，但字体属性全部被删除、Grid display 和 Flex 对齐缺失，calc 与独立 border 属性也有正常值被拒绝。它不满足 HTML/CSS 视觉保留目标，尚未接入源码或新增运行时依赖。后续以真实完整 HTML 固定以下保留矩阵后再扩展：quoted/unquoted 字体列表、字号/字重/样式/行高与 font 简写；Flex/Grid 及 align/justify/place；四边 border、颜色与渐变；有限尺寸与 calc。每项同时验证 style 元素和 style 属性，使用 computed style/几何与截图检查视觉，并保留 URL/escape/Raw/坏输入请求级对照。正常字体必须可显示，不能因为整个属性被删而将 style breakout fixture 记为序列化安全通过。响应式 media 和自定义变量闭包需明确支持策略，不能默默丢弃后仍承诺通用 HTML 预览。当前原型只作为未采纳研究材料，正式设计真相留在本文。

### 体验与无障碍

- 不额外写业务 CSS，默认、Bubble 和 article 变体即可得到一致的主题与交互。对齐 LobeUI 的可读性、层级、能力和状态完整度；TinyRobot 保留自己的设计 token 与语义。
- 页面不得因代码、表格或长 URL 产生横向溢出；允许明确标识的代码/表格局部滚动。局部区域可用键盘操作，焦点可见，折叠区域退出焦点序列；画廊和预览有可访问名称及适当的焦点管理。
- 按适用的 WCAG 2.2 AA 条款验收键盘、名称/角色/状态、对比度、重排和动态效果；自动扫描加人工检查不等于整站合规认证。实时内容更新不逐 token 触发读屏播报，不强制夺取焦点或滚动位置。
- 复制、模块加载、图表/公式错误及媒体失效有可理解的反馈与可读回退。失败局限于当前功能节点，不令整条消息消失。

### 节点视觉规范与对照口径（R4a 初稿）

本表从当前源码提取，描述现状并明确后续验收对象；不是已经完成人工验收的设计稿。参照 LobeUI 固定为 `5c034056a78a085dab26d9d714e51759958786ca` 的 `Markdown/markdown.style.ts`、`Markdown/style.ts` 和 `Markdown/Markdown.tsx`。后续参照版本改变时应单独记录，不自动刷新比较基准。

| 节点/状态                 | TinyRobot 当前规则                                                                                                | 对齐目标与验收重点                                                                                                                                                |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 正文与变体                | default 使用 `--tr-font-size-sm`（当前 14px），行高 1.8；bubble 继承 Bubble 的字号、行高与颜色；article 调整间距  | 独立 default 与聊天密度分别评审。LobeUI default 为 16px/1.8，chat 为 14px/1.6；比较原生默认后，再固定字体/字号/内容宽度比较结构，不能把字号差异误判为 parser 差异 |
| H1–H6                     | 行高 1.25；默认字号倍率为 2.5/2/1.5/1.25/1/1；bubble 的 heading scale 为 0.25；粗细来自主题 token                 | 保留语义层级和 TinyRobot token。LobeUI 采用同类倍率；检查长中文标题、连续标题与前后留白，避免只因较大 H1 获得“更精致”的结论                                       |
| 段落/块间距               | 段落基准 `4px 0`，相邻段落间距 0.5em，bubble 0.4em、article 0.56em；letter-spacing 0.02em                         | 固定语料测实际几何，区分 margin collapse、组件 wrapper 和嵌套节点；不能只比较 CSS 声明。LobeUI default 的段落间距倍率更宽，chat 更紧凑                            |
| 列表/任务                 | 层级缩进 1em，li 另有 1em 起始缩进；无序列表为短横线，有序列表保留原始 start；任务框 14px、只读并提供完成状态名称 | 三级嵌套、两位数编号、任务项混排在窄屏仍可读；任务控件名称与视觉一致。不要为了像素基线删除语义断言                                                                |
| 引用/alerts               | 引用 4px 边线、1em 内边距与次级文字；alerts 按语义色使用边线、背景、标题和图标                                    | 引用层级清楚，light/dark 下正文和语义色对比度可读；alerts 的 14px 圆角与额外内边距是 TinyRobot 当前选择，需由视觉评审决定是否过重                                 |
| inline code/代码块        | inline code 背景/边线来自 Markdown token；代码字体 12px、行高 1.7；简洁/完整模式共享工具与状态行为                | 不把高亮调色优劣与 parser 混为一谈；正文与代码密度协调，滚动和复制可达；加载、失败、未知语言均保留原文。分别测 Highlight.js 和 Shiki                              |
| 表格                      | 外层 wrapper 局部横向滚动；单元格最小宽度 120px、最大 36ch、内边距 12px/16px；表头、网格与边线使用主题 token      | 三列宽表格在 375px 下不撑宽页面；对齐语义保持。LobeUI 由 table 自身滚动、内边距采用 em，结构差异需要实际键盘与几何验证                                            |
| 图片/视频/画廊            | 媒体宽度受容器约束、圆角/阴影来自 token；画廊增强由独立开关控制                                                   | 图片替代文本、加载失败和长 caption 可读；弹层打开/切换/关闭及返回焦点有对应验收，不以图片展示成功替代交互验收                                                     |
| 脚注/citation             | 脚注区次级文字、0.95em 字号、12px 列表 gap；citation 以可交互上标胶囊呈现                                         | 多实例 ID/回跳独立；上标与正文间距、焦点可见、读屏名称分别验证；不照搬 LobeUI 的固定色脚注样式                                                                    |
| Math/Mermaid/HTML preview | 高级块共享 source/preview、工具栏及 loading/error surface；外层间距为 0.75em                                      | 状态转换不显示旧结果；source 与复制原文一致；动态主题与窄屏不遮挡工具。安全边界单独按 R3 验收，外观一致不代表安全通过                                             |
| 焦点/动态效果             | 控件与局部滚动区存在各自焦点规则，部分工具栏在 hover/focus-within 时显示                                          | 按控件逐项检验 Tab、Enter、Escape、200% 缩放与 reduced motion；自动截图只能覆盖可见状态，VoiceOver 与三人评分由真实参与者记录                                     |

实施时先在独立 demo 复用相同原文，分别采集原生 default、匹配字号的 default、bubble/article 和真实 Bubble；每组记录主题、内容宽度（375/720px）、字体、字号、浏览器与候选 SHA。demo 只控制外层容器，不覆写 Markdown 内部排版。使用正文、标题、嵌套列表、表格、代码及高级块的实际计算样式和边界框定位问题，再修改对应 token 或节点结构。颜色对比度需使用最终合成背景计算，不能从 `color-mix()` 的字符串推断通过。

截图基线必须区分运行平台。当前 phase0 仓库基线是 Darwin Chromium 的三张图，Ubuntu CI 不会把 `*-chromium-darwin.png` 当作 Linux 基线；Playwright 会按项目和平台寻找对应的 `*-chromium-linux.png` 或 `*-webkit-linux.png`。候选图使用独立的手动 workflow 生成：固定 `ubuntu-24.04`，运行在 `mcr.microsoft.com/playwright:v1.62.0-noble`，Node 20、pnpm 9.15.0，Chromium/WebKit 分别复用 `playwright-ct.config.ts` 和 `playwright-ct.webkit.config.ts`。每个浏览器只执行 phase0 的两个截图测试（默认 standalone/Bubble 与 375px Bubble dark），通过 `--update-snapshots` 生成三张 Linux PNG；不顺带执行 phase0 的安全、流式或其他 CT。候选 workflow 在上传前精确检查当前浏览器恰好有三个非空 `*-linux.png`，并上传 PNG 和 HTML/report 产物，测试失败时另上传诊断产物。R7b 已将正式 `markdown-quality` 的两个 CT lane 与候选的 runner、容器、浏览器目录及报告路径配置对齐；本机尚未运行 Linux 容器或云 job，配置相同不能替代同一依赖快照与 SHA 的运行证据。候选仅用于同一 SHA 的人工视觉审核，不是正式发布门禁，也不自动替换 Darwin 或合并 baseline；审核通过后再合并 Linux baseline，并用同一 SHA 运行正式 Chromium/WebKit workflow。正式门禁不使用 `--update-snapshots`。

当前仅完成源码规则盘点；尚未完成双方运行态同语料截图、完整节点对比度计算、真实 Safari/VoiceOver、200% 缩放与三人视觉评分。R4 保持进行中。

### 兼容、性能与可复现性

- 发布声明、最低 Vue 版本、传递依赖 peer 和严格安装结果保持一致。浏览器能运行不代表依赖契约已满足；必要时调整依赖版本或正式调整支持声明并提供迁移说明。
- 浏览器、Node、包管理器、SSR 能力和输入规模的支持范围在发布前冻结。若不承诺 SSR，应明确客户端使用方式；若承诺 SSR，须独立验证服务端导入、渲染、安全回退和 hydration，VitePress build 通过不能代替这些验证。
- 量测源码解析、DOM 更新、着色、长任务、内存趋势和真实消费者 chunk。预算在优化前确定；使用固定环境的中位数/p95及重复采样，不能以简单语料微基准推断完整体验。
- 可选功能关闭时，不预先下载其重型运行时；首次开启和失败回退均在打包消费者中验证。不同消费者的 manualChunks 不能掩盖库入口的静态依赖问题。
- 应用 lockfile 与库消费者的依赖范围是两层问题。上线前选择仓库依赖锁定策略，保存可复现依赖快照，并验证声明范围的消费者安装；不将工作机实际安装版本当作发布端锁定版本。

### 发布证据与回退

- 每个验收项关联候选 commit、依赖快照、测试层级、环境、结果和证据。与旧结果相关的生产代码、构建配置或依赖变化后，相关证据重新生成。
- 所有必选验收通过、阻断缺陷关闭、三人视觉评审完成、独立代码检视结束后，才可建议发布。可选能力若不满足声明的支持范围，须修复或明确收窄交付能力；不得保留失败后宣称完整支持。
- 先在真实业务使用预发布包，再执行正式发布流程。库消费者可回退到已验证的前一版本；同时记录高级功能关闭或回退纯文本的临时止损方式。新引入的全局开关、远程日志或降级协议须有实际需求，不为验收预建运维平台。

## 不做的事

- 不因视觉差异而先换 parser；不为对齐 React 技术栈而引入 Unified 全家桶。
- 不在静态路径和流式路径使用语义不一致的两个 Markdown parser。
- 不直接采用完整 Vue Markdown renderer 作为 TinyRobot 默认 UI，除非它在统一主题、语义、安全、SSR、体积和维护门槛上全面胜出。
- 不默认引入 Comark、Markstream、`streamdown-vue` 等候选；仅通过独立原型证明具体收益后再决策。
- 不在未经 CJK/货币/嵌套语料验证时让 remend 改写正式内容。
- 不为了体验连续而给每次流式代码追加同步运行完整 Shiki，也不将 `@shikijs/stream` 误作 Markdown stream engine。
- 不预先建设通用 IR、通用插件平台、AST diff 或缓存框架。

## 维护规则

架构、公共边界和当前实现契约写在本文；阶段顺序、工作项状态、实现步骤和验收写在 [Markdown 实施路线](/guide/markdown-rendering-roadmap)。组件 API 使用方式写在 [Markdown 组件文档](/components/markdown)。历史调研 HTML 可作为候选线索，不能覆盖仓库当前 manifest、测试或源码事实。新发现的实现与本设计冲突时，先记录差异和目标决定，再同步文档和测试。
