---
outline: [1, 3]
---

# Markdown 组件

`TrMarkdown` 是 TinyRobot 的第一方 Markdown 渲染基座。

它同时服务两条路径：

- 独立组件直接渲染
- `BubbleRenderers.Markdown` 作为 Bubble 的 markdown adapter

当前公开能力已经覆盖：

- 常规 markdown 结构
- raw HTML 显式开关
- code block / snippet / custom actions
- HTML Preview / Mermaid / Math / Footnotes / Alerts
- image gallery
- animated streaming
- `components` / `componentProps` / `renderOptions`

## 使用方式

```vue
<template>
  <TrMarkdown :content="content" />
</template>
```

正文、标题、列表、表格和代码块使用组件库提供的排版。默认 `variant="default"` 适合通用内容；独立组件可以显式选择 `bubble` 或 `article`。Bubble 的 Markdown adapter 默认使用 `bubble`。演示页默认展示这套生产排版，关闭「production defaults」后可单独对比自定义字号、行高、标题比例和间距。

启用高级能力或完整代码块时，可以按需配置：

```vue
<template>
  <TrMarkdown
    :content="content"
    :features="{
      htmlPreview: { enabled: true },
      mermaid: { enabled: true },
      math: { enabled: true },
    }"
    :code="{
      blockMode: 'full',
      highlight: { engine: 'shiki' },
    }"
  />
</template>
```

默认用 Highlight.js 着色，支持 Python（`python` / `py`）、SQL、YAML（`yaml` / `yml`）等语言。也可选用示例中的 Shiki；两个引擎的支持语言不同，未识别的语言以纯文本显示。Shiki 的 `enableTransformer` 默认为 `false`；开启后会按 Shiki 的 notation 规则解释 `[!code ...]`，其中看起来像注释的字符串文本也可能被当作 notation。需要保留源码显示时请关闭 transformer；复制操作始终使用原始源码。系统要求减少动态效果时，生成中的 Markdown 继续更新，但不会逐字播放。

开启 Shiki transformer 时会额外按需加载官方 Oniguruma/WASM 运行时，以保持 WebKit 中 notation 的行为。严格 CSP 部署需要允许该 WASM 的编译（例如在现有 `script-src` 中加入 `wasm-unsafe-eval`）；组件不会自动调整站点 CSP。若运行时加载或编译被拒绝，代码块显示原始源码，复制仍可使用。普通 Shiki 和默认 Highlight.js 路径不需要这个 WASM 运行时。

直接安装组件包时，项目需满足组件包声明的 Vue `^3.3.11`、`markdown-it ^14.1.0` 和 `dompurify ^3.3.1` peer 依赖，并在应用入口引入 `@opentiny/tiny-robot/dist/style.css`。普通 Markdown 的原始 HTML 默认关闭；`features.htmlPreview` 单独控制 fenced HTML 的沙箱预览。

## 流式诊断

`streaming.profile` 用于开发诊断，可设为 `true`，或传入 `{ enabled: true, label: 'answer', maxEvents: 48 }`。`maxEvents` 默认 48，有限值向下取整并限制在 8–256；`NaN`、无穷值等回退默认值。根节点诊断快照的 `timeline` 最多展示最近 48 项，事件和 commit 计数继续累积。`trackedBlockCount` 是最近最多 256 个不同 block key 的窗口数量，不是页面现存块数，也不是会话历史块总量。诊断字段不作为业务逻辑依赖。

## Node 与 SSR 边界

`TrMarkdown` 当前按客户端组件使用。组件包没有 SSR 支持承诺；应用使用 SSR、预渲染或 Node 原生 ESM 导入时，应在客户端入口动态加载并挂载 Markdown 组件，避免在服务端模块图中直接导入它。浏览器中的 Vite 消费检查不等于 Node 原生导入或 hydration 通过。

在组件和 SVG 包已经构建后，可以用真实 tarball 做一次边界诊断：

```bash
node scripts/test-package-node-boundary.mjs
```

脚本会把 `@opentiny/tiny-robot` 和 `@opentiny/tiny-robot-svgs` 打包到临时项目，脱离 workspace 安装，然后用 Node 原生 ESM 导入两个包。安装启用严格 peer 检查。默认 diagnostic 模式只把“SVG manifest 仅有 `module`，Node 根导入寻找 `/index.js`，并且组件错误链明确来自该 SVG 包”识别为已知限制并返回 0；其他导入错误、probe 异常退出、超时、或服务端渲染失败都会返回非零。脚本只记录 Node 中观察到的全局状态，不把某个 Node 版本提供的 `navigator` 等全局误判为浏览器可用。需要把它作为未来 SSR 发布门禁时运行 `TINY_ROBOT_NODE_BOUNDARY_MODE=gate node scripts/test-package-node-boundary.mjs`；该模式要求 SVG 和组件包导入成功、probe 正常退出且 `TrMarkdown` 的最小服务端渲染通过。即使 gate 通过，也只证明该最小 smoke，不代表完整 SSR、hydration 或高级 Markdown 功能已经获得支持。

## Bubble 集成

Bubble 集成不需要修改 Bubble 源码，推荐通过 `BubbleRenderers.Markdown` 接入。

如果要统一给 Bubble 内的 markdown 注入私有配置，优先通过 `content-attributes` 传递 `markdown` 命名空间配置：

```ts
const contentAttributes = () => ({
  markdown: {
    code: { copyable: false },
    link: { target: '_self', rel: 'nofollow' },
    features: { htmlPreview: { enabled: true } },
  },
  style: {
    '--tr-markdown-font-size': '15px',
  },
})
```

旧的直传 markdown props 仍兼容，但后续应逐步迁移到 `markdown: { ... }`。

## 设计与进度

- 设计说明：[/guide/markdown-rendering-design](/guide/markdown-rendering-design)
- 实施阶段与验收：[/guide/markdown-rendering-roadmap](/guide/markdown-rendering-roadmap)
