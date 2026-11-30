# 更新记录

## 5.3.3-zh.3 — 2026-11-30

### 新增

- band 面板在任务执行中每 5 秒从转录累计本轮 token，按 DeepSeek 峰谷价显示预估费用；`turn.complete` 时用精确用量结算并停止轮询。

### 修复

- 费用口径：面板「费用（估）」明确标注为 DeepSeek 估价；README 说明它与账本/看板的 `/cost` 美元值不是同一口径。
- `package.json` 的 `files` 补上 `commands/`、`__init__.py`、`plugin.yaml`、`gemini-extension.json`，避免 npm 安装缺文件。

### 测试

- 新增 `tests/band-metrics.test.js`，覆盖 `roundUsage`、`deepseekCost`、`isDeepSeekPeak`，并接入 `npm test`。
- 新增 `tests/ts-hooks.mjs`，让 Node 直接运行 band 的 `.ts` 纯函数；旧版 Node 自动跳过。
