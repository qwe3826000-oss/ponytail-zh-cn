export type Tests = {
  state: 'none' | 'pass' | 'fail' | 'stale'
  passed?: number
  failed?: number
}

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number }

export type Band = {
  level: string
  model: string
  cost: number
  spent: number
  turns: number
  turnCosts: number[]
  cnySpent: number
  cnyPeak: number
  cnyOffPeak: number
  cnyTurnCosts: number[]
  // 本轮尚未结算的预估费用，turn.complete 时清零并由精确值替换。
  liveCny: number
  livePeak: boolean
  tokens: Tokens
  busyMs: number
  // 本轮任务开始时间；答完后清空。
  roundStart?: number
  // 最近完成的一轮用时；空闲时本轮显示它。
  lastRoundMs?: number
  // 当前任务之前完成的那一轮用时（「上轮用时」）。
  prevRoundMs?: number
  name: string
  project: string
  session: string
  transcript: string
  reused: string[]
  created: string[]
  removed: string[]
  openCallers: string[]
  tests: Tests
}

declare module 'claude-code' {
  interface PluginState {
    ponytail: { band: Band }
  }
}
