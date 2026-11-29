---
name: ponytail-debt
description: >
  List every `shortcut:` comment (and older `ponytail:` ones) as a debt ledger. One-shot report,
  changes nothing. Use for "ponytail debt", "what did ponytail defer", "list the
  shortcuts", /ponytail-debt.
  中文触发词：技术债、简化清单、留下哪些待办、shortcut 注释。
---

ponytail 有意留下的每个简化，都用 `shortcut:` 注释标明了上限和升级路径（更早的代码可能写 `ponytail:`）。这里把它们汇总成一份账本，免得拖延悄悄变成永久。

## 扫描

grep 整个仓库的注释标记，跳过 `.git` 和所有被 `.gitignore` 忽略的内容（依赖、构建产物、缓存，任何技术栈都一样）：

`git grep --no-index --exclude-standard -nE '(#|//|/[*]) ?(shortcut|ponytail):'`（如果你的技术栈用别的注释前缀，就补上）

如果用户点名了自己的标记词（`/ponytail-debt TODO`），就 grep 那个词。

每个命中是一行账本。注释前缀能把只是提到这个约定的正文排除在账本外。跳过不是拖延的命中，比如讲键盘快捷键的说明。

## 输出

每个标记一行，按文件分组：

`<file>:<line>, <简化了什么>. ceiling: <这里写明的限制>. upgrade: <什么情况回来处理>.`

约定是 `shortcut: <上限>, <升级路径>`，所以上限和触发条件直接从注释里取。还想每行带个负责人？加 `git blame -L<line>,<line>`。

标出腐烂风险：任何没写升级路径或触发条件的标记注释，打上 `no-trigger` 标签，它们会悄悄烂掉。

结尾写 `<N> markers, <M> with no trigger.`。什么都没找到：`No shortcut debt. Clean ledger.`

## 边界

只读和报告，不改任何东西。要留存就向用户确认后把账本写进文件（例如 `PONYTAIL-DEBT.md`）。一次性。
