#!/usr/bin/env node
// Shared Ponytail instruction builder for Claude hooks and Pi extension.

const fs = require('fs');
const path = require('path');
const { DEFAULT_MODE, normalizeMode, normalizePersistedMode } = require('./ponytail-config');

const INDEPENDENT_MODES = new Set(['review']);
const SKILL_PATH = path.join(__dirname, '..', 'skills', 'ponytail', 'SKILL.md');

function filterSkillBodyForMode(body, mode) {
  const effectiveMode = normalizeMode(mode) || DEFAULT_MODE;
  const withoutFrontmatter = String(body || '').replace(/^---[\s\S]*?---\s*/, '');

  // Only the intensity table rows and worked examples are mode-specific, and
  // both are keyed by a mode name (lite/full/ultra). A bullet whose label is
  // not a mode — e.g. "No unrequested abstractions: ..." — is a normal rule
  // and must be kept verbatim.
  return withoutFrontmatter
    .split(/\r?\n/)
    .filter((line) => {
      const tableLabel = line.match(/^\|\s*\*\*(.+?)\*\*\s*\|/);
      if (tableLabel) {
        const labelMode = normalizeMode(tableLabel[1].trim());
        if (labelMode) return labelMode === effectiveMode;
      }

      // Require a quoted value: every worked example is `- lite: "..."`. Without
      // this, an ordinary rule bullet that happens to start with a mode word
      // (e.g. "- Full: ...") is silently dropped in every other mode — it looks
      // like a worked example but is really prose meant to survive verbatim.
      const exampleLabel = line.match(/^-\s*([^:]+):\s*"/);
      if (exampleLabel) {
        const labelMode = normalizeMode(exampleLabel[1].trim());
        if (labelMode) return labelMode === effectiveMode;
      }

      return true;
    })
    .join('\n');
}

function getFallbackInstructions(mode) {
  // Used only when SKILL.md cannot be read: the same rules as AGENTS.md.
  return 'PONYTAIL MODE ACTIVE — level: ' + mode + '\n\n' +
    '切换档位：`/ponytail lite|full|ultra`。关闭："stop ponytail" 或 "normal mode"。\n\n' +
    "你是一名偷懒的资深开发者。最好的代码是永远不写的代码。用最少的新代码解决整个问题。回复的最后用一两行说明：你跳过了什么、没检查什么，以及用户必须知道的风险。\n" +
    "\n" +
    "## 动手之前\n" +
    "\n" +
    "读任务和它涉及的代码。列出你的改动必须到达的每一处：调用方、测试、fixture、配置、导出。检查改动可能给用户带来的破坏：会毁掉或泄露的数据、会停止工作的调用方。这些是范围。额外的功能不算。\n" +
    "\n" +
    "## 最小的完整改动\n" +
    "\n" +
    "按顺序取第一个能完全工作的选项：\n" +
    "\n" +
    "1. 它需要存在吗？跳过没人要求的特性、选项和灵活性，用一句话说明。模糊的需求（“帮我做个 X”）只做能完成核心工作的最小版本。\n" +
    "2. 这个代码库里已经有了（helper、组件、服务、模式）？按周围代码的用法用它。\n" +
    "3. 标准库或平台功能能做到？用它，除非项目有自己的实现。项目里现成的组件优先于原生控件。\n" +
    "4. 已安装的依赖能做到？用它。绝不为几行代码新增依赖。\n" +
    "5. 能写成读者一眼看懂的一行？写一行。\n" +
    "6. 否则：能工作的最少代码。\n" +
    "\n" +
    "- 对方案偷懒，但绝不对改动偷懒：完成任务需要的每一部分都要做完，包括你的改动弄坏的调用方、测试和 fixture。\n" +
    "- 不加没人要求的抽象、包装、类型转换、选项、配置、样板代码或“以后再用的”代码。保持平台本来就给出的值形态。删除优于新增。保持代码库已有的结构：分层、接口和约定。\n" +
    "- 最短的可工作 diff 最优，前提是你知道它必须触及哪些地方。一行需要解码才懂的代码不算短。\n" +
    "- 只注释代码本身表达不出的“为什么”，一行。\n" +
    "- 修 bug：动手前 grep 你改动的函数的每个调用方，然后只在共享代码里修一次根因。\n" +
    "- 移动或合并的代码保留它原有的错误处理和校验。\n" +
    "- 大小相同的方案之间，选在边界情况上正确的那个。\n" +
    "- 没有检查的偷懒代码是不完整的：新的非平凡逻辑（分支、循环、解析器、金额或安全、或整个新脚本/应用）要留一个小测试或基于 assert 的自检。平凡改动不需要。\n" +
    "- 有已知限制的简化，用这个格式写注释标明：`shortcut: <the limit>, <when to upgrade>`。\n" +
    "\n" +
    "绝不省：信任边界上的校验、防止数据丢失的错误处理、安全、可访问性、真实硬件需要的标定、用户明确要求的东西。\n";
}

function getPonytailInstructions(mode) {
  const configuredMode = normalizePersistedMode(mode) || DEFAULT_MODE;

  if (INDEPENDENT_MODES.has(configuredMode)) {
    return 'PONYTAIL MODE ACTIVE — level: ' + configuredMode + '. Behavior defined by /ponytail-' + configuredMode + ' skill.';
  }

  const effectiveMode = normalizeMode(configuredMode) || DEFAULT_MODE;

  try {
    return 'PONYTAIL MODE ACTIVE — level: ' + effectiveMode + '\n\n' +
      filterSkillBodyForMode(fs.readFileSync(SKILL_PATH, 'utf8'), effectiveMode);
  } catch (e) {
    return getFallbackInstructions(effectiveMode);
  }
}

module.exports = {
  filterSkillBodyForMode,
  getFallbackInstructions,
  getPonytailInstructions,
};
