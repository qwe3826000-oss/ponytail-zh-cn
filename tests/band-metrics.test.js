const { test } = require('node:test')
const assert = require('node:assert/strict')

// Node strips types from the band's .ts helpers; older versions cannot, so skip there.
const skip = process.features.typescript ? false : 'this Node cannot run TypeScript helpers'

test('roundUsage sums this round, drops sidechains and keeps the last copy of a message', { skip }, async () => {
  const { roundUsage } = await import('../hooks/band/metrics.ts')
  const start = Date.parse('2026-11-30T10:00:00Z')
  const zero = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }
  const row = (id, at, usage, extra = {}) =>
    JSON.stringify({ type: 'assistant', timestamp: at, message: { id, model: 'deepseek-v4-pro', usage }, ...extra })
  const text = [
    row('a', '2026-11-30T10:00:01Z', { ...zero, input_tokens: 10, output_tokens: 2 }),
    row('a', '2026-11-30T10:00:02Z', { ...zero, input_tokens: 100, output_tokens: 20 }),
    row('b', '2026-11-30T10:00:03Z', { ...zero, cache_read_input_tokens: 5 }),
    row('c', '2026-11-30T09:59:59Z', { ...zero, input_tokens: 999 }),
    row('d', '2026-11-30T10:00:04Z', { ...zero, input_tokens: 999 }, { isSidechain: true }),
    'not json',
  ].join('\n')
  assert.deepEqual(roundUsage(text, start), {
    tokens: { input_tokens: 100, output_tokens: 20, cache_read_input_tokens: 5, cache_creation_input_tokens: 0 },
    model: 'deepseek-v4-pro',
  })
  assert.equal(roundUsage('', start), undefined)
})

test('deepseekCost prices flash and pro, doubling at peak', { skip }, async () => {
  const { deepseekCost } = await import('../hooks/band/metrics.ts')
  const u = (input, output = 0, hit = 0, write = 0) => ({
    input_tokens: input,
    output_tokens: output,
    cache_read_input_tokens: hit,
    cache_creation_input_tokens: write,
  })
  assert.equal(deepseekCost(u(1e6), 'deepseek-v4-flash', false), 1)
  assert.equal(deepseekCost(u(1e6), 'deepseek-v4-flash', true), 2)
  assert.equal(deepseekCost(u(0, 0, 1e6), 'deepseek-v4-flash', false), 0.02)
  assert.equal(deepseekCost(u(1e6), 'deepseek-v4-pro', false), 4.5)
})

test('isDeepSeekPeak follows Beijing work hours on weekdays', { skip }, async () => {
  const { isDeepSeekPeak } = await import('../hooks/band/metrics.ts')
  const at = (time) => Date.parse(`2026-11-30T${time}:00+08:00`) // Monday
  assert.equal(isDeepSeekPeak(at('09:00')), true)
  assert.equal(isDeepSeekPeak(at('12:00')), false)
  assert.equal(isDeepSeekPeak(at('14:00')), true)
  assert.equal(isDeepSeekPeak(at('18:00')), false)
  assert.equal(isDeepSeekPeak(Date.parse('2026-12-05T10:00:00+08:00')), false) // Saturday
})
