---
name: ponytail-gain
description: >
  Show ponytail's measured savings (code, cost, speed) from the benchmark.
  One-shot display. Use for /ponytail-gain, "what does ponytail save",
  "ponytail impact".
  中文触发词：ponytail 省了多少、效果数据、基准测试结果。
---

# Ponytail 收益

被调用时展示这块记分板。一次性：不要切换模式、不写 flag 文件、不持久化任何东西。

数据来自 Ponytail 5 已发布的 agent 基准测试：无头 Claude Code（Opus 5.5，默认 effort），39 个任务（真实 FastAPI + React 仓库里的功能工单、bug 修复、安全和隐私案例、小应用），每个任务跑 5 次，对照组是同一个 agent 但不启用该 skill。其中 18 个任务带有正确性和安全性的隐藏检查。每个数字是各任务中位数的几何平均。这些是实测值，不是从当前仓库算出来的。
来源：`benchmarks/results/2026-10-07-agentic.md` 和 README。

## 记分板

用纯 ASCII 条形图渲染。条长表示 ponytail 占无技能基线的比例；标签上写精确数字：

```
  ponytail 收益            基准 · 39 个任务 × 5 次运行 · Opus 5.5

  无技能          ████████████████████  100%
  代码行数        █████████···········   47%   ▼ 53%
  输出 token      ███████████·········   55%   ▼ 45%
  成本            ███████████████·····   74%   ▼ 26%
  时间            ████████████········   59%   ▼ 41%
  隐藏检查通过率          97%（无技能 96%）
  需要测试的逻辑的测试率   98%（无技能 68%）

  本仓库：  /ponytail-debt  （你推迟的简化）
            /ponytail-audit（还有哪些可以砍）
```

## 诚实的边界

这些是基准平均值，不是这个仓库的数字。绝不要打印单仓库的节省数字（"你在这里省了 X 行/token"）：没写出来的版本从未存在，实际仓库里没有可相减的真实基线。唯一真实的单仓库数字来自 `/ponytail-debt`（数出来的账本），这张卡片指向它，而不是编一个。

## 边界

一次性展示。不改任何东西，不切换模式。
