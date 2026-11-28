# Shiki engine phase 4 spike

This is an isolated browser experiment for the WebKit notation issue. It compares Shiki 2.5's JavaScript regex engine with the official Oniguruma/WASM engine on the same TypeScript fixture and official notation transformers.

The experiment is opt in. The test is outside the default markdown CT `testDir`; run it with its dedicated config:

```bash
pnpm -F tiny-robot-test exec playwright test \
  -c playwright-ct.phase4-highlight-spike.config.ts \
  --project=chromium --workers=1 --reporter=line \
  src/phase4-highlight-spike/shiki-engine-spike.spec.ts

pnpm -F tiny-robot-test exec playwright test \
  -c playwright-ct.phase4-highlight-spike.config.ts \
  --project=webkit --workers=1 --reporter=line \
  src/phase4-highlight-spike/shiki-engine-spike.spec.ts
```

Both runs passed on 2026-11-28. Chromium produced the expected notation classes for both engines. WebKit kept the four notation markers visible and left those JavaScript-engine lines without semantic classes, while the WASM engine produced `highlighted`, `focused`, `diff add`, and `diff remove` as expected. With the official transformers enabled, both engines still treat the string literal containing `// [!code ++]` as a diff marker and render it as `const literal = '//'`; with transformers disabled, both preserve the complete source line. Changing engines therefore fixes the WebKit token-boundary case but does not change the known string limitation.

The measured rendering time was 108 ms in Chromium and 144 ms in WebKit for the four in-browser renders. The CT development chunk containing the whole fixture was 1,213,401 bytes (337,460 bytes gzip); this is the complete Shiki fixture chunk and must not be treated as a production WASM delta. The package's standalone `dist/onig.wasm` is 466,610 bytes. `shiki/wasm` uses the inlined `wasm-inlined` module in this fixture, so no separate WASM network response is expected.

The Oniguruma implementation calls `WebAssembly.instantiate` on the inlined binary. This spike did not apply a Content-Security-Policy header, so CSP compatibility was not independently verified; deployments using a restrictive CSP should explicitly check whether their browser policy permits WebAssembly compilation (commonly requiring `wasm-unsafe-eval`). No production engine default, package version, or public configuration was changed by this experiment.
