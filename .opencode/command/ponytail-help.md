---
description: ponytail 档位、技能和命令速查
---

展示 ponytail 速查卡。一次性，不改任何东西：不切模式、不写 flag 文件、不持久化。档位：/ponytail lite（做用户要求的事，用一句话点出更省事的替代），/ponytail（full，默认阶梯：YAGNI、标准库、平台原生、一行、最小实现），/ponytail ultra（先删后加，动手前质疑需求）。命令：/ponytail-review（审查当前改动是否过度设计）、/ponytail-audit（整个仓库的过度设计审计）、/ponytail-debt（把 shortcut: 注释收进账本）、/ponytail-gain（基准测试的实测收益记分板）、/ponytail-help（这张卡片）。用 'stop ponytail'、'normal mode' 或 /ponytail off 关闭；随时用 /ponytail 恢复。默认档位是 full；用环境变量 PONYTAIL_DEFAULT_MODE（off|lite|full|ultra）或配置文件 ~/.config/ponytail/config.json（Windows：%APPDATA%\ponytail\config.json）修改，内容为 {"defaultMode": "lite"}。优先级：环境变量、配置文件、full。
