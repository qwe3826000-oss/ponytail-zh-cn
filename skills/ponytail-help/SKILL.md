---
name: ponytail-help
description: >
  Quick reference for ponytail levels, skills and commands. One-shot display.
  Use for /ponytail-help, "ponytail help", "how do I use ponytail".
  中文触发词：ponytail 怎么用、帮我看用法、档位说明。
---

# Ponytail 帮助

被调用时展示这张速查卡。一次性，不要切换模式、不写 flag 文件、不持久化任何东西。

## 档位

| 档位 | 触发 | 改什么 |
|-------|---------|-------------|
| **Lite** | `/ponytail lite` | 做用户要求的事，用一句话点出更小的方案。 |
| **Full** | `/ponytail` | 最小的完整改动；逻辑需要时留一个检查；回复里说明跳过了什么、有什么风险。默认。 |
| **Ultra** | `/ponytail ultra` | 还会质疑需求，动手前先提出反对。 |

档位一直生效，直到切换或会话结束。

## 技能

| 技能 | 触发 | 做什么 |
|-------|---------|--------------|
| **ponytail** | `/ponytail` | 偷懒模式本身：最少的新代码，回复里点名跳过的内容和风险。 |
| **ponytail-review** | `/ponytail-review` | 审查一次改动：bug、安全、负载、缺测试、速度、能砍什么。每条发现说明会出什么问题、怎么修。 |
| **ponytail-audit** | `/ponytail-audit` | 同样的质量审查，对象是整个仓库，按优先级排序。 |
| **ponytail-debt** | `/ponytail-debt` | 把 `shortcut:` 注释收进一份可追踪的账本。 |
| **ponytail-gain** | `/ponytail-gain` | 实测效果记分板：更少的代码、更低的成本、更快的速度。 |
| **ponytail-help** | `/ponytail-help` | 这张卡片。 |

在 Codex CLI 和 IDE 扩展里，用 `$ponytail:ponytail`、`$ponytail:ponytail-review`、`$ponytail:ponytail-help` 调用。Claude Code 和 OpenCode 用上面的斜杠命令形式（OpenCode 把六个都提供为斜杠命令）。

## 关闭

说 "stop ponytail" 或 "normal mode"。随时用 `/ponytail` 恢复。`/ponytail off` 也可以。

## 面板（Band，Claude Code）

`/ponytail band` 隐藏输入框上方的面板，同一命令再执行会恢复。`/ponytail band on` 和 `/ponytail band off` 直接设置。档位保持不变。
`/ponytail band import` 把你过去的 Claude Code 会话（成本、agent 时间、token）导入面板。

## 配置默认档位

默认档位 = `full`，每个会话自动激活。修改方式：

**环境变量**（优先级最高）：
```bash
export PONYTAIL_DEFAULT_MODE=ultra
```

**配置文件**（`~/.config/ponytail/config.json`，Windows：`%APPDATA%\ponytail\config.json`）：
```json
{ "defaultMode": "lite" }
```

设为 `"off"` 可以关闭会话启动时的自动激活，需要时再用 `/ponytail` 手动开启。

优先级：环境变量 > 配置文件 > `full`。

## 更新

一次性开启自动更新：打开 `/plugin`，进入 Marketplaces，选 ponytail，启用 auto-update。之后 Claude Code 会在启动时拉取新版本（有提示时运行 `/reload-plugins`）。手动刷新：`/plugin marketplace update ponytail`，然后 `/reload-plugins`。

如果 `/plugin` 不被识别，说明你的 Claude Code 版本太旧。更新它（`npm install -g @anthropic-ai/claude-code@latest`，或 `brew upgrade claude-code`）后重启。其他宿主用各自的更新流程。

## 更多

完整文档和示例：https://github.com/DietrichGebert/ponytail
中文说明：`i18n/README.zh-CN.md`
