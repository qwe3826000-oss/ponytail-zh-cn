---
description: 把 shortcut: 注释收进可追踪的技术债账本
---

把仓库里每个 `shortcut:` 注释（以及更早的 `ponytail:`）收进一份技术债账本，免得拖延烂成“以后就是永远不”。grep 整棵树找注释标记（git grep --no-index --exclude-standard -nE '(#|//|/[*]) ?(shortcut|ponytail):'，跳过 .git 和 .gitignore 忽略的一切；如果用户点名了自己的标记词，就 grep 那个词；跳过不是拖延的命中，比如键盘快捷键说明）。每个标记一行，按文件分组：<file>:<line> — <简化了什么>。ceiling: <注释里写明的限制>。upgrade: <回来处理的触发条件>。没有升级路径或触发条件的标记打上 no-trigger，它们会悄悄烂掉。结尾写标记总数和缺触发条件的数量。一个都没有：`No shortcut debt. Clean ledger.` 只报告，不改任何东西。
