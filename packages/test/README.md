# Tiny Robot 测试

这是 Tiny Robot 组件库的测试项目，使用 Playwright 覆盖 E2E 与 Component Testing。

## 功能特性

- ✅ 基于 Playwright 的 E2E 测试
- ✅ 基于 Playwright Component Testing 的 `TrMarkdown` 单组件契约测试
- Chromium 是默认测试项目；可选 WebKit CT 单独验证浏览器兼容边界
- ✅ 包含完整的 Container 组件测试用例
- ✅ 支持 CI/CD 集成
- ✅ 提供测试报告和调试功能

## 快速开始

### 安装依赖

在项目根目录运行：

```bash
pnpm install
```

### 启动测试应用

```bash
# 在 packages/test 目录运行
cd packages/test
pnpm dev
```

应用默认将在 http://127.0.0.1:3341 启动；如需覆盖，可设置 `TINY_ROBOT_TEST_PORT`。
Playwright 配置会自动为 `127.0.0.1` / `localhost` 补充 `NO_PROXY`，避免本地代理把 webServer 探活误判为可用服务。

### 在 packages/test 目录运行

```bash
cd packages/test
```

> 本地非 CI 默认通过 Playwright 的 `channel: 'chrome'` 直接使用系统 Chrome。
> 只有在需要 bundled browser / CI 环境时，才需要额外安装 Playwright 浏览器。

```bash
# 仅安装chromium
npx playwright install chromium
```

```bash
# 仅安装chromium shell及 系统依赖
npx playwright install --with-deps --only-shell chromium
```

### 运行测试

```bash
pnpm test
```

### 运行 Component Testing

```bash
pnpm test:ct
```

### 运行 Component Testing UI

```bash
pnpm test:ct:ui
```

### 运行带界面的测试

```bash
pnpm test:ui
```

### 运行可见浏览器模式

```bash
pnpm test:headed
```

### 运行调试模式

```bash
pnpm test:debug
```

### 查看测试报告

```bash
pnpm test:report
```

### WebKit Component Testing

WebKit CT 是一个 opt-in 验证通道，使用独立的端口、缓存、测试产物和报告目录：

```bash
pnpm exec playwright test -c playwright-ct.webkit.config.ts
```

也可以将同一配置传给单个测试文件或标题筛选。报告位于
`.cache/playwright-ct-webkit/report`，可用以下命令查看：

```bash
pnpm exec playwright show-report .cache/playwright-ct-webkit/report
```

普通 Shiki 使用 JavaScript ES2018 引擎；显式开启 `enableTransformer` 的 block 路径按需加载官方 Oniguruma/WASM 引擎，以处理 WebKit JS 引擎拆分 notation 注释 token 的差异。`tr-markdown-code-html.spec.ts` 保留 diff/highlight/focus、源码复制及关闭 transformer 时的原文断言；`tr-markdown-phase1.spec.ts` 保留异步逆序、reject、disable 与卸载失效回归。两文件在 2026-11-28 的 WebKit 生产候选 source CT 共 22 项通过。该结果不包含全套 Bubble 或视觉验收；完整套件结果以路线图最新候选记录为准。严格 CSP 下的 WASM 行为及真实产物验证由 `scripts/test-package-consumer.mjs` 单独负责，源码 CT 通过不能替代消费者证据。

### CI 浏览器运行时与视觉候选

正式 Markdown Chromium/WebKit CT 与手动视觉候选使用同一 Linux 运行时：GitHub Actions `ubuntu-24.04` runner 上的
`mcr.microsoft.com/playwright:v1.62.0-noble` 容器。容器内的 Playwright 浏览器目录固定为
`/ms-playwright`，并由各 job 显式安装所需的 Chromium 或 WebKit；字体和 fontconfig 使用该 Playwright
镜像提供的系统环境，不在 workflow 中覆盖额外字体路径。正式 CT 的报告分别写入
`playwright-report/chromium` 和 `.cache/playwright-ct-webkit/report`，诊断 artifact 同时保留报告与
`test-results`。

`.github/workflows/markdown-visual-candidates.yml` 只能通过手动 dispatch 运行。它在相同的容器、浏览器版本和
`CI=true` 设置下生成 Linux PNG candidate，严格要求每个浏览器得到 3 个非空文件后才上传 candidate 与报告；
它不会自动生成、更新或接受正式 baseline。正式 CT workflow 不使用 `--update-snapshots`，candidate artifact
需要经过人工审阅后才能用于后续变更。

## 调试指南

### 本地调试

1. **使用调试模式**：

   ```bash
   pnpm test:debug
   ```

2. **使用可见浏览器模式**：

   ```bash
   pnpm test:headed
   ```

3. **使用 UI 模式**：
   ```bash
   pnpm test:ui
   ```

### 测试失败调试

1. 查看生成的截图和视频（在 `test-results` 目录）
2. 查看 trace 文件（可在 Playwright 报告中查看）
3. 使用 `--debug` 模式单步调试

### 编写新测试

#### 简单3步法

**第一步：创建测试文件**

```bash
# 在 src/your-component/ 目录下创建测试文件
touch src/your-component/yourComponent.spec.ts
```

**第二步：编写基本测试**

```typescript
// src/your-component/yourComponent.spec.ts
import { test, expect } from '@playwright/test'

test.describe('组件名称测试', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/your-component-page')
  })

  test('主要功能测试', async ({ page }) => {
    // 找到测试元素
    await page.click('[data-testid="test-button"]')

    // 验证结果
    await expect(page.locator('[data-testid="result"]')).toBeVisible()
  })
})
```

**第三步：运行测试**

```bash
# 运行单个测试文件
pnpm playwright test src/your-component/yourComponent.spec.ts

# 或者运行所有测试
pnpm test
```

#### 核心要点

- 📍 使用 `data-testid` 属性标识测试元素
- ⏱️ 使用 `await` 等待异步操作完成
- ✅ 使用 `expect()` 进行断言验证
- 🔄 每个测试用例保持独立

## 最佳实践

1. **使用语义化的测试标识符**：优先使用 `data-testid` 属性
2. **等待异步操作**：使用 `await expect()` 等待元素状态变化
3. **独立的测试用例**：每个测试应该独立，不依赖其他测试的状态
4. **清晰的测试描述**：使用中文描述测试用例的目的
5. **合理的测试粒度**：既要覆盖主要功能，又要避免过度测试

## Markdown 测试分层

`TrMarkdown` 的单组件契约优先写在 `src/markdown-ct`：

- 静态渲染、props、feature flags、custom components、context 更新使用 CT。
- Code / HTML Preview / Math / Mermaid / Video / Image Gallery 使用 CT。
- Streaming 的 incomplete hold、summary telemetry、rewrite/reset 使用 CT。
- E2E `src/markdown/index.spec.ts` 只保留 demo 页面、Bubble 集成、HTML Preview iframe、animated streaming 的 smoke。

新增 markdown 能力时，默认先补 CT；只有涉及真实页面导航、Bubble 组合、iframe 集成或跨组件 wiring 时再补 E2E。

## 故障排除

### 常见问题

1. **测试超时**：检查网络连接和应用启动时间
2. **元素找不到**：确认 `data-testid` 属性正确设置
3. **测试不稳定**：使用 Playwright 的等待机制而不是固定延时

### 性能优化

1. 使用 `test.describe.configure({ mode: 'parallel' })` 并行运行测试
2. 合理设置超时时间
3. 只在必要时保存截图和视频
