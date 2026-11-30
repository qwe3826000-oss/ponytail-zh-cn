# Ponytail 中文版（非官方汉化）

> 本仓库是 [DietrichGebert/ponytail](https://github.com/DietrichGebert/ponytail) v5.3.3 的**非官方中文翻译版**，插件版本号 `5.3.3-zh.3`。英文原文见 [README.en.md](README.en.md)，上游完整中文说明见 [i18n/README.zh-CN.md](i18n/README.zh-CN.md)。

## 项目简介

Ponytail 是一个"偷懒的资深开发者"模式：最好的代码是永远不写的代码，用最少的新代码解决整个问题。它作为 Claude Code 插件安装后，会在每次会话开始时注入一套中文规则，并要求 AI 在回复结尾说明跳过了什么、有什么风险。

本汉化版翻译了技能正文、规则副本、斜杠命令、会话注入文案和各平台清单描述；机器可识别的标记（如 `PONYTAIL MODE ACTIVE`、档位标签 `lite/full/ultra`）刻意保留英文，以保证模式和过滤逻辑正常工作。

## 功能说明

**三档强度**

| 档位 | 行为 |
|---|---|
| `lite` | 做用户要求的事，用一句话点出更小的方案，让用户选 |
| `full`（默认） | 最小的完整改动；逻辑需要时留一个测试；回复说明跳过内容和风险 |
| `ultra` | 在动手前质疑需求，对没必要的部分提出反对 |

**六个技能**

| 技能 | 作用 |
|---|---|
| `/ponytail` | 切换偷懒模式档位 |
| `/ponytail-review` | 审查一次改动：bug、安全、负载、缺测试、速度、能砍什么 |
| `/ponytail-audit` | 审计整个仓库，按优先级排序 |
| `/ponytail-debt` | 把 `shortcut:` 注释收进技术债账本 |
| `/ponytail-gain` | 展示基准测试的实测收益记分板 |
| `/ponytail-help` | 速查卡 |

**多宿主适配**：除 Claude Code 外，仓库还保留上游对 Codex、Cursor、Windsurf、Cline、Kiro、Qoder、OpenCode、OpenClaw、Kimi、Grok、Devin、Copilot、Gemini CLI、Hermes、pi 等平台的原生适配文件。

## 安装与运行

### Claude Code（推荐）

```bash
claude plugin marketplace add qwe3826000-oss/ponytail-zh-cn
claude plugin install ponytail@ponytail
```

安装后新开会话即自动激活 `full` 档。用 `/ponytail-help` 查看速查卡。

### 本地目录安装

```bash
git clone https://github.com/qwe3826000-oss/ponytail-zh-cn.git
claude plugin marketplace add ./ponytail-zh-cn
claude plugin install ponytail@ponytail
```

### 其他宿主

按对应平台的清单文件接入（见下方目录结构），或参考上游文档。注意：本中文版的会话注入文案来自 `skills/ponytail/SKILL.md`，凡是读取该文件的宿主都会得到中文提示。

## 使用说明

```text
/ponytail                # 开启，使用当前/默认档位
/ponytail lite           # 切成 lite
/ponytail full           # 切成 full（默认）
/ponytail ultra          # 切成 ultra
/ponytail off            # 关闭
stop ponytail            # 关闭（口语指令）
normal mode              # 关闭（口语指令）

/ponytail-review [目标]  # 审查未提交改动 / 分支 / PR / 指定文件
/ponytail-audit [范围]   # 审计整个仓库或指定目录
/ponytail-debt [标记词]  # 汇总 shortcut: 注释
/ponytail-gain           # 显示收益记分板
/ponytail-help           # 显示速查卡
```

档位切换后立即生效，并保持到再次切换或会话结束。

## 目录结构

```text
ponytail-zh-cn/
├── .claude-plugin/          # Claude Code 插件与市场清单
├── skills/                  # 六个技能，规则正文在这里
├── commands/                # 六个斜杠命令（TOML）
├── hooks/                   # 会话注入、模式追踪、状态栏等钩子
├── i18n/                    # 上游多语言 README
├── AGENTS.md                # 给通用 agent 的规则正文（中文）
├── README.md / README.en.md # 中文说明 / 上游英文说明
├── LICENSE                  # MIT
├── package.json             # 版本与 npm 元数据（5.3.3-zh.3）
└── tests/                   # 上游测试，已同步中文化断言
```

规则副本（`.cursor/`、`.windsurf/`、`.clinerules/`、`.kiro/`、`.qoder/`、`.github/copilot-instructions.md`、`.agents/`、`.openclaw/`）由 `AGENTS.md` 派生，`node scripts/check-rule-copies.js` 可校验一致性。

## 配置项说明

**默认档位**（优先级从高到低）：

1. 环境变量
   ```bash
   export PONYTAIL_DEFAULT_MODE=ultra   # off | lite | full | ultra
   ```
2. 配置文件 `~/.config/ponytail/config.json`（Windows：`%APPDATA%\ponytail\config.json`）
   ```json
   { "defaultMode": "lite" }
   ```
3. 内置默认值 `full`

设为 `off` 可关闭"会话启动自动激活"，需要时再手动 `/ponytail`。

**插件配置项**（Claude Code 插件设置里可改）：

| 键 | 说明 |
|---|---|
| `ledger` | 每轮结束后把任务记录（成本、轮数、agent 时间、token、复用、测试）写入本地面板 CSV |
| `webhookUrl` | 可选，把任务记录以 JSON 发到指定 https 地址；留空则数据不出本机 |
| `webhookToken` | 可选，webhook 的 Bearer token，存放在系统钥匙串 |
| `sendNames` | 是否把任务名称发送给 webhook |

## 注意事项

- **非官方项目**：与原作者无关，翻译由本仓库维护；上游更新不会自动同步，翻译需手动重放。
- **生效时机**：安装或更新插件后，需新开 Claude Code 会话；在 VS Code 中使用时需重启插件宿主或整个窗口，才会加载新版本。
- **终端面板限制**：band 状态条只在终端和桌面 App 的聊天界面显示，VS Code 的聊天面板不显示（宿主限制，不是插件配置问题）。历史数据仍可通过 `/ponytail-gain` 或本机 `board.html` 看板查看。
- **费用口径**：band 面板的 `¥` 是按 DeepSeek 峰谷价估算的实时值（任务执行中每 5 秒刷新，回合结束时按精确用量结算）；账本 CSV 与看板的 `$` 来自 Claude Code `/cost`，两者口径不同，不要直接相加。
- **上游文件保留**：`.github/FUNDING.yml`、徽章、benchmarks 等仍属上游内容；`LICENSE` 与作者署名保持原样（MIT 要求）。
- **测试路径要求**：`tests/cursor-hooks.test.js` 的安装器用例会拒绝在含非 ASCII 字符的路径下运行。从中文路径克隆后跑测试会看到 5 个相关用例主动跳过/失败，请复制到纯 ASCII 路径再测。
- **Token 开销**：中文注入正文比英文多占约 20%–40% 的 token，每次会话的固定开销会略高。
- **命名冲突**：本插件与英文原版同名 `ponytail`，不要同时安装两份。
- **CI**：push 到 `main` 会触发上游 `test.yml`；`publish.yml` 只在 `v*` tag 触发，发布本仓库时不要打 tag，以免尝试向 npm 发布。

## 许可证与贡献规则

**许可证**：MIT。原始版权归 Dietrich Gebert（[上游仓库](https://github.com/DietrichGebert/ponytail)），本仓库仅在 MIT 许可下提供中文翻译与打包，详见 [LICENSE](LICENSE)。

**贡献方式**：

- 发现翻译错误、术语不一致或中文表达别扭，欢迎提 Issue，附上文件路径和原文/建议译文。
- PR 请只修改中文文案，不要改动钩子逻辑、过滤规则、版本号或机器标记；提交前跑一遍 `node scripts/check-rule-copies.js`。
- 不合并上游英文改动到本仓库（上游同步另行处理）。
- 提交信息使用简洁英文。
