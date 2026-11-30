import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, Timer } from 'claude-code'

import { boardHtml, tasksFrom } from './board'
import type { Band } from './types'
import type { Col } from './metrics'
import {
  GREP_DEFS,
  NO_TOKENS,
  addTokens,
  addedLines,
  callsIn,
  clockAt,
  deepseekCost,
  defsIn,
  elapsed,
  fmtTokens,
  hits,
  hms,
  inProject,
  isCode,
  isDeepSeekPeak,
  isSource,
  isTestCommand,
  lastModel,
  mainModel,
  markdown,
  metricsSvg,
  MODEL_PATTERN,
  parseDefs,
  percent,
  resume,
  roundMs,
  roundUsage,
  snapshot,
  testCounts,
  sessionTitle,
  taskKey,
  TITLE_RECORD,
  totalTokens,
  upsertCsv,
  webhookRequest,
} from './metrics'

const LEVELS = ['off', 'lite', 'full', 'ultra']
// 命令参数仍是英文，面板只换显示名。
const LEVEL_NAMES: Record<string, string> = { off: '关闭', lite: '精简', full: '标准', ultra: '极限' }
const EMPTY: Band = {
  level: 'off',
  model: '',
  cost: 0,
  spent: 0,
  turns: 0,
  turnCosts: [],
  cnySpent: 0,
  cnyPeak: 0,
  cnyOffPeak: 0,
  cnyTurnCosts: [],
  liveCny: 0,
  livePeak: false,
  tokens: NO_TOKENS,
  busyMs: 0,
  name: '',
  project: '',
  session: '',
  transcript: '',
  reused: [],
  created: [],
  removed: [],
  openCallers: [],
  tests: { state: 'none' },
}
// The counters of one task: what a new session or /clear starts over.
const TASK = {
  spent: 0,
  turns: 0,
  turnCosts: [],
  cnySpent: 0,
  cnyPeak: 0,
  cnyOffPeak: 0,
  cnyTurnCosts: [] as number[],
  liveCny: 0,
  livePeak: false,
  tokens: NO_TOKENS,
  busyMs: 0,
  roundStart: undefined,
  lastRoundMs: undefined,
  prevRoundMs: undefined,
  name: '',
  model: '',
  reused: [],
  created: [],
  removed: [],
  openCallers: [],
  tests: { state: 'none' as const },
}
const band = atom({ plugin: 'ponytail', key: 'band' } as const, EMPTY)
// State kept from an older version of the band lacks newer fields.
const load = async ($: EngineInterface): Promise<Band> => ({ ...EMPTY, ...(await read($, band)) })

// The detail pane; one timer while it is open redraws the pane once a second. While it is
// open the compact row is hidden, so `ticker` doubles as the "pane is open" flag.
// Top level on purpose: the mod loader only lets `$` reach functions declared in this file's top level.
const PANE = 'ponytail-band'
let ticker: Timer | undefined
let roundTicker: Timer | undefined

const openPane = async ($: EngineInterface) => {
  const placed = await $.ui.open({ id: PANE, title: 'Ponytail', closeOnEscape: true })
  if (placed?.isPlaced === false) {
    $.ui.toast('ponytail band：窗口放不下侧边面板')
    return
  }
  ticker ??= $.clock.every(1000, () => {
    $.ui.invalidate('ui.render')
  })
  $.ui.invalidate('ui.render')
}

const closePane = async ($: EngineInterface) => {
  ticker?.cancel()
  ticker = undefined
  await $.ui.close({ id: PANE })
  $.ui.invalidate('ui.render')
}

// A round is running: redraw once a second so the compact row's clock counts up.
const startRoundTicker = ($: EngineInterface) => {
  roundTicker ??= $.clock.every(1000, () => $.ui.invalidate('ui.render'))
}
const stopRoundTicker = () => {
  roundTicker?.cancel()
  roundTicker = undefined
}

// 任务执行中每 5 秒算一次本轮已用 token 的预估费用，turn.complete 再精确结算。
const COST_POLL_MS = 5000
let costTicker: Timer | undefined
let polling = false

const startCostTicker = ($: EngineInterface) => {
  costTicker ??= $.clock.every(COST_POLL_MS, () => pollCost($))
}
const stopCostTicker = () => {
  costTicker?.cancel()
  costTicker = undefined
}

const union = (a: string[], b: string[]) => [...new Set([...a, ...b])]
const base = (path: string) => path.replace(/\/+$/, '').split('/').pop() ?? path

// Windows sets USERPROFILE, not HOME.
const home = async ($: EngineInterface) => (await $.env.get('HOME')) ?? (await $.env.get('USERPROFILE'))
const claudeDir = async ($: EngineInterface) => (await $.env.get('CLAUDE_CONFIG_DIR')) ?? `${await home($)}/.claude`

// `/ponytail band` (the mode tracker) leaves "off" here to hide the band. Absent flag = shown.
async function bandHidden($: EngineInterface): Promise<boolean> {
  try {
    return (await $.fs.read(`${await claudeDir($)}/.ponytail-band`)).trim() === 'off'
  } catch {
    return false
  }
}

// The level ponytail's own hooks write. Absent flag = off.
// shortcut: the shared flag the statusline reads, so two sessions in different repos show the last switch; read the per-project flag if that matters.
async function readLevel($: EngineInterface): Promise<string> {
  const dir = await claudeDir($)
  try {
    const level = (await $.fs.read(`${dir}/.ponytail-active`)).trim()
    return LEVELS.includes(level) ? level : 'off'
  } catch {
    return 'off'
  }
}

// The same commands a person types, so ponytail's own skills and hooks stay the only logic.
const run = ($: EngineInterface, command: string, args = '') => $.command.run({ command, args })

type Options = { readonly [field: string]: unknown }

// The session's sidebar name. grep, because $.fs.read refuses files over 4 MiB and transcripts grow past that.
// shortcut: without grep (Windows) only a transcript under 4 MiB is read; findstr would lift that.
async function readTitle($: EngineInterface, transcript: string): Promise<string | undefined> {
  if (transcript === '') return undefined
  const grep = await $.process.run(['grep', '-F', TITLE_RECORD, transcript]).catch(() => undefined)
  const text = grep !== undefined && grep.exitCode <= 1 ? grep.stdout : await $.fs.read(transcript).catch(() => '')
  return sessionTitle(text)
}

// The models that wrote the session's replies: the mode for display, the last for this turn's rate.
async function readModels($: EngineInterface, transcript: string): Promise<{ main: string; last: string }> {
  if (transcript === '') return { main: '', last: '' }
  const grep = await $.process.run(['grep', '-o', MODEL_PATTERN, transcript]).catch(() => undefined)
  return grep?.exitCode === 0 ? { main: mainModel(grep.stdout), last: lastModel(grep.stdout) } : { main: '', last: '' }
}

// Where Claude Code keeps the session's transcript: on managed, Team and Enterprise machines its cc-plugin-sec-default skips every classic.* hook, so no hook hands the path over.
// First the folder its rule names, then every project folder: it hashes names past 200 characters, and /cd, worktrees and /resume can put the file elsewhere.
// shortcut: with persistence off there is no file, so every turn checks every folder, read the path from the engine once it offers one.
async function findTranscript($: EngineInterface, session: string): Promise<string> {
  const projects = `${await claudeDir($)}/projects`
  const exists = (file: string) => $.fs.exists(file).catch(() => false)
  const root = await $.session.root().catch(() => '')
  const named = `${projects}/${root.replace(/[^a-zA-Z0-9]/g, '-')}/${session}.jsonl`
  if (root !== '' && (await exists(named))) return named
  const dirs = (await $.fs.list(projects).catch(() => [])).filter(d => d.kind === 'dir')
  // One at a time: thousands of checks in flight at once are slower than in turn.
  for (const dir of dirs) {
    const file = `${projects}/${dir.name}/${session}.jsonl`
    if (await exists(file)) return file
  }
  return ''
}

// 本轮进行中：从转录累计本轮 token，按当前峰谷价显示预估费用；结束后由 turn.complete 的精确值替换。
// shortcut: 没有 grep 且转录超过 4 MiB 时拿不到实时费用（$.fs.read 有上限），最终结算不受影响。
async function pollCost($: EngineInterface) {
  if (polling) return
  polling = true
  try {
    const b = await load($)
    if (b.roundStart === undefined) return
    const transcript =
      b.transcript !== '' && (await $.fs.exists(b.transcript).catch(() => false))
        ? b.transcript
        : (await $.session.info().catch(() => undefined))?.transcriptPath ?? ''
    if (transcript === '') return
    const grep = await $.process.run(['grep', '-F', '"usage"', transcript]).catch(() => undefined)
    const text = grep !== undefined && grep.exitCode <= 1 ? grep.stdout : await $.fs.read(transcript).catch(() => '')
    const used = roundUsage(text, b.roundStart)
    if (used === undefined) return
    const peak = isDeepSeekPeak(await $.clock.now())
    const liveCny = deepseekCost(used.tokens, used.model || b.model, peak)
    // A slow poll may land after the round ended or a new one began: only write its own round's estimate.
    await update($, band, x => (x.roundStart === b.roundStart ? { ...x, liveCny, livePeak: peak } : x))
    $.ui.invalidate('ui.render')
  } finally {
    polling = false
  }
}

// Where the task ledgers and the board live.
// shortcut: ~/.config only (XDG respected); Windows would want %APPDATA%.
async function ledgerDir($: EngineInterface) {
  return `${(await $.env.get('XDG_CONFIG_HOME')) ?? `${await home($)}/.config`}/ponytail/band`
}

const ledgerFile = (dir: string, project: string) => `${dir}/${project.replace(/[^\w.-]/g, '_')}.csv`

// After every turn: the task's row in a CSV per project, and the same row to a webhook if one is set.
async function record($: EngineInterface, b: Band, options: Options) {
  const startedAt = (await $.session.usage()).startedAt
  const row = snapshot(b, startedAt)
  if (options.ledger !== false && b.project !== '') {
    const dir = await ledgerDir($)
    const file = ledgerFile(dir, b.project)
    const existing = await $.fs.read(file).catch(() => '')
    // $.fs.write creates the directory: no mkdir, which Windows does not have.
    await $.fs.write(file, upsertCsv(existing, row))
    // The board is a plain file a refresh rereads, so it is rebuilt with every row.
    await writeBoard($, dir)
  }
  const url = typeof options.webhookUrl === 'string' ? options.webhookUrl.trim() : ''
  if (url !== '') {
    const token = typeof options.webhookToken === 'string' ? options.webhookToken.trim() : ''
    const request = webhookRequest(url, token, options.sendNames !== false, row)
    if ('refused' in request) {
      $.ui.status(`ponytail band：${request.refused}`)
      return
    }
    // Not awaited: a slow endpoint must never hold up the turn.
    void $.http
      .fetch(request.url, request.init)
      .then(r => $.ui.status(r.ok ? undefined : `ponytail band：webhook 返回 ${r.status}`))
      .catch(() => $.ui.status('ponytail band：无法连接 webhook'))
  }
}

// Builds board.html from every project's ledger.
async function writeBoard($: EngineInterface, dir: string) {
  const entries = await $.fs.list(dir).catch(() => [])
  const texts = await Promise.all(entries.filter(f => f.kind === 'file' && f.name.endsWith('.csv')).map(f => $.fs.read(`${dir}/${f.name}`).catch(() => '')))
  const file = `${dir}/board.html`
  await $.fs.write(file, boardHtml(texts.flatMap(tasksFrom), await $.clock.now()))
  return file
}

// Builds the board fresh and opens it in the browser.
async function openBoard($: EngineInterface) {
  const file = await writeBoard($, await ledgerDir($))
  const windows = (await $.env.get('OS')) === 'Windows_NT'
  const mac = !windows && (await $.process.run(['uname'])).stdout.trim() === 'Darwin'
  await $.process.run(windows ? ['cmd', '/c', 'start', '', file] : [mac ? 'open' : 'xdg-open', file])
}

// Sets the band up for a session (level, project, task row, cost baseline); returns the definitions that exist now.
async function start($: EngineInterface): Promise<Map<string, string>> {
  const grep = await $.process.run(['git', 'grep', '--untracked', '-nE', GREP_DEFS]).catch(() => undefined)
  const level = await readLevel($)
  const repo = await $.session.repo().catch(() => null)
  const project = base(repo?.root ?? (await $.session.cwd()))
  const session = await $.session.id()
  // The cost so far is the baseline for the last turn's own cost.
  const usage = await $.session.usage().catch(() => undefined)
  const csv = usage ? await $.fs.read(ledgerFile(await ledgerDir($), project)).catch(() => '') : ''
  const key = usage ? taskKey(session, usage.startedAt) : ''
  // 新会话 / /resume / /branch 换 id：人民币费用重新累计；同会话重载保留。
  await update($, band, b => resume({
    ...EMPTY,
    ...b,
    ...(b.session === session ? {} : { cnySpent: 0, cnyPeak: 0, cnyOffPeak: 0, cnyTurnCosts: [], liveCny: 0, livePeak: false, roundStart: undefined, lastRoundMs: undefined, prevRoundMs: undefined }),
    level,
    project,
    session,
    cost: usage?.cost?.usd ?? b.cost,
  }, csv, key))
  return grep?.exitCode === 0 ? parseDefs(grep.stdout) : new Map()
}

export const register: Register = (on, options) => {
  // Definitions that existed when the session started: what new code can reuse.
  let known = new Map<string, string>()

  on('session.start', async ($, e, next) => {
    ticker?.cancel()
    ticker = undefined
    stopRoundTicker()
    stopCostTicker()
    known = await start($)
    return next(e)
  }).catch(($, e, next) => next(e))

  // /clear, /resume and /branch go on under another session id with an empty band and no session.start, so the band
  // showed "off" until the first turn ended. Set it up again once one of them has moved the session.
  // Only these commands: the engine labels a command's output with every plugin its hook chain ran through, so a hook on
  // every command printed "ponytail+<plugin>:" before other plugins' commands.
  // shortcut: after /clear, ponytail-activate.js may reset the flag to the default level after this, so a level switched
  // before /clear can show until the first turn ends; a session skips a plugin's classic.SessionStart hook, the one later point.
  on('command.run', { command: ['clear', 'resume', 'branch'] }, async ($, e, next) => {
    const session = await $.session.id()
    const result = await next(e)
    if ((await $.session.id()) !== session) known = await start($).catch(() => known)
    return result
  }).catch(($, e, next) => next(e))

  // /clear starts a new task: the counters start over, the cost baseline stays.
  on('session.end', async ($, e, next) => {
    stopCostTicker()
    if (e.reason === 'clear') {
      await update($, band, b => ({ ...EMPTY, ...b, ...TASK }))
      stopRoundTicker()
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  // The first prompt names the task until the session has a sidebar name.
  on('prompt.submit', async ($, e, next) => {
    const text = e.text.trim()
    if (e.origin.kind !== 'plugin' && text !== '') {
      const now = await $.clock.now()
      const name = text.startsWith('/') ? '' : (text.split('\n')[0] ?? '').slice(0, 60)
      await update($, band, b => ({
        ...(b.name === '' && name !== '' ? { ...EMPTY, ...b, name } : b),
        // A new instruction starts a new round: the one just finished becomes 上轮, and this one counts from zero.
        prevRoundMs: b.lastRoundMs,
        roundStart: now,
        liveCny: 0,
        livePeak: false,
      }))
      startRoundTicker($)
      startCostTicker($)
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('tool.call', async ($, e, next) => {
    if (e.tool === 'Bash') {
      const ran = await next(e)
      if (ran.deny === undefined && isTestCommand(e.command)) {
        const tests = { state: ran.isError ? ('fail' as const) : ('pass' as const), ...testCounts(ran.text ?? '') }
        await update($, band, b => ({ ...b, tests }))
      }
      return ran
    }

    if (e.tool !== 'Edit' && e.tool !== 'Write') return next(e)

    const file = e.file_path
    // A scratch script outside the project is never reused or called by it (#1300).
    const repo = await $.session.repo().catch(() => null)
    if (!inProject(file, repo?.root ?? (await $.session.cwd()))) return next(e)
    const before = e.tool === 'Write' ? await $.fs.read(file).catch(() => '') : e.old_string
    const after = e.tool === 'Write' ? e.content : e.new_string
    const ran = await next(e)
    if (ran.deny !== undefined || ran.isError) return ran

    const oldDefs = defsIn(file, before)
    const newDefs = defsIn(file, after)
    const created = isSource(file) ? newDefs.filter(n => !oldDefs.includes(n)) : []
    const removed = oldDefs.filter(n => !newDefs.includes(n))
    const reused = isSource(file) ? callsIn(addedLines(before, after), known, newDefs) : []

    await update($, band, b => ({
      ...b,
      reused: union(b.reused, reused),
      created: union(b.created, created),
      removed: union(b.removed, removed),
      tests: isCode(file) && b.tests.state !== 'none' ? { ...b.tests, state: 'stale' as const } : b.tests,
    }))

    return ran
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const used = e.usage
    if (e.agentId !== undefined) {
      // A subagent's tokens count; the engine's USD cost is not used, so its CNY cost is added here.
      if (used) {
        const peak = isDeepSeekPeak(await $.clock.now())
        const cny = deepseekCost(used, (await $.env.get('CLAUDE_CODE_SUBAGENT_MODEL')) ?? '', peak)
        await update($, band, b => ({
          ...EMPTY,
          ...b,
          tokens: addTokens(b.tokens ?? NO_TOKENS, used),
          cnySpent: (b.cnySpent ?? 0) + cny,
          cnyPeak: (b.cnyPeak ?? 0) + (peak ? cny : 0),
          cnyOffPeak: (b.cnyOffPeak ?? 0) + (peak ? 0 : cny),
        }))
      }
      return next(e)
    }

    const usage = await $.session.usage()
    const turns = await $.session.turns()
    const level = await readLevel($)
    const { removed, transcript: saved } = await load($)
    const session = await $.session.id()
    // Here, not at start: the first turn writes the file, and a new id (/clear, /resume) or a move (/cd, a worktree) changes it.
    const kept = base(saved) === `${session}.jsonl` && (await $.fs.exists(saved).catch(() => false))
    const transcript = kept ? saved : await findTranscript($, session)
    const title = await readTitle($, transcript)
    const { main: model, last: turnModel } = await readModels($, transcript)
    const now = await $.clock.now()
    const peak = isDeepSeekPeak(now)
    const cny = used ? deepseekCost(used, turnModel || model, peak) : 0

    // A removed or renamed definition that is not defined again but still called somewhere.
    // shortcut: name match with git grep, so a same-named call in another module counts too.
    const stillRemoved: string[] = []
    const open: string[] = []
    for (const name of removed) {
      const grep = await $.process.run(['git', 'grep', '--untracked', '-nw', '-e', name]).catch(() => undefined)
      const rows = hits(grep?.stdout ?? '')
      if (rows.some(r => defsIn(r.file, r.text.trimStart()).includes(name))) continue
      const call = new RegExp(`(?<![\\w$])${name.replace(/\$/g, '\\$')}\\s*\\(`)
      const refs = rows.filter(r => call.test(r.text)).map(r => `${r.file}:${r.line}`)
      if (refs.length > 0) {
        stillRemoved.push(name)
        open.push(...refs)
      }
    }

    const b = await update($, band, x => {
      const b = { ...EMPTY, ...x }
      const cost = usage.cost?.usd ?? b.cost
      // A cost below the baseline means the engine started its ledger over.
      const turn = cost >= b.cost ? cost - b.cost : cost
      return {
        ...b,
        level,
        transcript,
        cost,
        // Cost and turns are the session's own totals, so a reload or a second band never starts them over.
        spent: usage.cost?.usd ?? b.spent + turn,
        turns,
        turnCosts: [...b.turnCosts, turn].slice(-20),
        cnySpent: b.cnySpent + cny,
        cnyPeak: b.cnyPeak + (peak ? cny : 0),
        cnyOffPeak: b.cnyOffPeak + (peak ? 0 : cny),
        cnyTurnCosts: used ? [...b.cnyTurnCosts, cny].slice(-20) : b.cnyTurnCosts,
        tokens: used ? addTokens(b.tokens, used) : b.tokens,
        busyMs: b.busyMs + e.durationMs,
        // Only a user task's round freezes the timer; a plugin-run turn leaves the shown time alone.
        lastRoundMs: b.roundStart === undefined ? b.lastRoundMs : Math.max(0, now - b.roundStart),
        roundStart: undefined,
        name: title ?? b.name,
        model: model || b.model,
        removed: stillRemoved,
        openCallers: open,
        // The exact settlement replaces the running estimate.
        liveCny: 0,
        livePeak: false,
      }
    })
    await record($, b, options).catch(() => $.ui.status('ponytail band：无法写入任务账本'))
    stopRoundTicker()
    stopCostTicker()

    return next(e)
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey || (await bandHidden($))) return next(e)
    // Other mods share this slot: draw theirs below ours instead of replacing it.
    // next(e) rejects only when nothing answers beneath (the test harness): the band still draws.
    const below = await next(e).catch(() => undefined)
    // While the pane is open it carries every number and button; keep only other mods' content.
    if (ticker !== undefined) return below

    let b = await load($)
    // Recover the tickers after a reload mid-round, and never leave them running once the round is done.
    if (b.roundStart !== undefined) {
      startRoundTicker($)
      startCostTicker($)
    } else {
      stopRoundTicker()
      stopCostTicker()
    }
    const now = await $.clock.now()
    // 旧状态没有人民币字段：用已累计 token 补算一次（按当前时段，跨峰谷的历史会有误差）。
    if (b.cnySpent === 0 && b.cnyTurnCosts.length === 0 && totalTokens(b.tokens) > 0) {
      const peak = isDeepSeekPeak(now)
      const cny = deepseekCost({ input_tokens: b.tokens.input, output_tokens: b.tokens.output, cache_read_input_tokens: b.tokens.cacheRead, cache_creation_input_tokens: b.tokens.cacheWrite }, b.model, peak)
      await update($, band, x => ((x.cnySpent ?? 0) !== 0 || (x.cnyTurnCosts ?? []).length > 0 ? x : { ...x, cnySpent: cny, cnyPeak: peak ? cny : 0, cnyOffPeak: peak ? 0 : cny, cnyTurnCosts: [cny] }))
      b = await load($)
    }
    const reuse = percent(b.reused.length, b.created.length)
    const cnyLast = b.cnyTurnCosts[b.cnyTurnCosts.length - 1]
    // 本轮还没结算时，把定时估出的费用并进总额显示。
    const totalCny = b.cnySpent + b.liveCny

    const details = () => openPane($).catch(() => undefined)

    const { Box, Text, Button } = $.ui.resolve(e)
    // bodyColumns counts terminal cells; a graphical surface draws Buttons wider than their cells, so a row sized to it wraps there.
    const width = e.surface === 'terminal' ? e.props.bodyColumns : undefined
    const stack =(mine: NonNullable<typeof below>) => (below ? <Box flexDirection="column">{mine}{below}</Box> : mine)

    const testsText =
      b.tests.state === 'pass'
        ? `✓ ${b.tests.passed ?? ''} 个测试`
        : b.tests.state === 'fail'
          ? `✗ ${b.tests.failed ?? ''} 个失败`
          : b.tests.state === 'stale'
            ? '改动后未测'
            : ''
    const testsColor = b.tests.state === 'pass' ? 'success' : b.tests.state === 'fail' ? 'error' : undefined
    const hasOpen = b.openCallers.length > 0

    return stack(
      <Box flexDirection="row" alignItems="center" gap={2} width={width}>
        {/* The pill and 详情 open the pane; the whole row is hidden while it is open. */}
        <Button key="level" plain onPress={details}>
          <Text color={b.level === 'off' ? 'inactive' : 'suggestion'}>●</Text> {LEVEL_NAMES[b.level] ?? b.level}
        </Button>
        <Text>¥{totalCny.toFixed(3)}</Text>
        {cnyLast !== undefined && <Text dimColor>上轮 ¥{cnyLast.toFixed(3)}</Text>}
        <Text dimColor>{hms(roundMs(b, now))}</Text>
        {b.prevRoundMs !== undefined && <Text dimColor>上轮用时 {elapsed(b.prevRoundMs)}</Text>}
        {reuse !== undefined && <Text>{reuse}% 复用</Text>}
        {hasOpen && <Text color="warning">⚠ {b.openCallers.length} 处调用待处理</Text>}
        {testsText !== '' && (
          <Text color={testsColor} dimColor={b.tests.state === 'stale'}>
            {testsText}
          </Text>
        )}
        <Box flexGrow={1} />
        <Button key="details" plain label="详情" onPress={details} />
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane' }, async ($, e, next) => {
    if (e.requestId !== PANE || (await bandHidden($))) return next(e)

    const b = await load($)
    const now = await $.clock.now()
    const startedAt = (await $.session.usage().catch(() => undefined))?.startedAt ?? now
    const reuse = percent(b.reused.length, b.created.length)
    const hasOpen = b.openCallers.length > 0
    const totalCny = b.cnySpent + b.liveCny
    const peakCny = b.cnyPeak + (b.livePeak ? b.liveCny : 0)
    const offPeakCny = b.cnyOffPeak + (b.livePeak ? 0 : b.liveCny)

    const setLevel = async (level: string) => {
      await update($, band, x => ({ ...x, level }))
      await run($, 'ponytail:ponytail', level)
    }
    const review = () => run($, 'ponytail:ponytail-review')
    const audit = () => run($, 'ponytail:ponytail-audit')
    const board = () => openBoard($).catch(() => $.ui.toast('ponytail band：无法打开看板'))
    const copy = async () => {
      const done = await $.ui.copy({ text: markdown(snapshot(await load($), startedAt)), surface: e.surface })
      $.ui.toast(done.isCopied ? '任务已复制为 Markdown' : `复制失败：${done.reason}`)
    }

    // Only columns that say something; callers and tests appear once there is something to report.
    const cols: Col[] = [
      { key: 'cost', label: '费用（估）', value: `¥${totalCny.toFixed(3)}`, sub: `DeepSeek 估价 · 高峰 ¥${peakCny.toFixed(3)} · 空闲 ¥${offPeakCny.toFixed(3)}` },
      { key: 'tokens', label: 'Tokens', value: fmtTokens(totalTokens(b.tokens)), sub: `${b.turns} 轮` },
      { key: 'time', label: '本轮用时', value: hms(roundMs(b, now)), sub: b.roundStart !== undefined ? `开始 ${clockAt(b.roundStart)}` : b.lastRoundMs !== undefined ? '本轮已完成' : '' },
    ]
    if (b.prevRoundMs !== undefined) cols.push({ key: 'last', label: '上轮用时', value: elapsed(b.prevRoundMs), sub: '' })
    if (reuse !== undefined) cols.push({ key: 'reuse', label: '复用', value: `${reuse}%`, sub: '' })
    if (hasOpen) {
      cols.push({ key: 'callers', label: '待处理调用', value: `${b.openCallers.length} 处待处理`, sub: b.openCallers.slice(0, 2).join(', '), tone: 'warning' })
    }
    if (b.tests.state !== 'none') {
      cols.push({
        key: 'tests',
        label: '测试',
        value:
          b.tests.state === 'pass'
            ? `${b.tests.passed ?? ''} 通过`
            : b.tests.state === 'fail'
              ? `${b.tests.failed ?? ''} 失败`
              : b.tests.state === 'stale'
                ? '未更新'
                : '未运行',
        sub: b.tests.state === 'pass' ? '最近一次改动后' : b.tests.state === 'fail' ? '最近一次运行' : '改动后未测',
        tone: b.tests.state === 'pass' ? 'success' : b.tests.state === 'fail' ? 'error' : undefined,
      })
    }

    const { Box, Text, Button } = $.ui.resolve(e)
    const width = e.surface === 'terminal' ? e.props.bodyColumns : undefined

    let metrics = (
      <Box flexDirection="row" gap={2}>
        {cols.map(c => (
          // Off the terminal the columns share the row; a width in cells would leave most of it empty and cut the text.
          <Box key={c.key} flexDirection="column" {...(width === undefined ? { flexGrow: 1 } : { width: Math.max(10, Math.floor(width / cols.length) - 2) })}>
            <Text dimColor>{c.label}</Text>
            <Text bold color={c.tone}>
              {c.value}
            </Text>
            <Text dimColor wrap="truncate-end">
              {c.sub}
            </Text>
          </Box>
        ))}
      </Box>
    )
    // Text glyphs make broken lines in the desktop's proportional font; an SVG draws real ones.
    if (e.surface === 'desktop') {
      const { Svg } = $.ui.resolve(e)
      metrics = <Svg source={metricsSvg(cols, b.cnyTurnCosts)} alt={cols.map(c => `${c.label} ${c.value}`).join(', ')} />
    }

    return (
      // The desktop's SVG draws its own line at the top, which would touch the buttons without the gap.
      <Box flexDirection="column" width={width} gap={e.surface === 'desktop' ? 1 : 0}>
        <Box flexDirection="row" alignItems="center" gap={1}>
          {LEVELS.map(level => (
            <Button
              key={`level-${level}`}
              label={LEVEL_NAMES[level] ?? level}
              {...(level === b.level ? { variant: 'primary' as const } : { plain: true as const, dimColor: true })}
              onPress={() => setLevel(level)}
            />
          ))}
          <Box flexGrow={1} />
          <Button key="copy" plain label="复制" onPress={copy} />
          <Button key="review" plain label="审查" onPress={review} />
          <Button key="audit" plain label="审计" onPress={audit} />
          <Button key="board" plain label="看板" onPress={board} />
          <Button key="close" plain label="收起" onPress={() => closePane($).catch(() => undefined)} />
        </Box>
        {metrics}
      </Box>
    )
  }).catch(($, e, next) => next(e))

  // Esc or the pane's own close button: stop the second-by-second redraw.
  on('ui.close', { id: PANE }, async ($, e, next) => {
    ticker?.cancel()
    ticker = undefined
    $.ui.invalidate('ui.render')
    return next(e)
  }).catch(($, e, next) => next(e))
}
