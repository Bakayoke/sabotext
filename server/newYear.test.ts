import { test } from 'node:test'
import assert from 'node:assert/strict'
import { NEW_YEAR_PROMPTS } from './newYearPrompts.js'
import { PROMPTS, parsePromptPack, pickPrompts } from './prompts.js'

test('new year pack only deals new year prompts, without repeats', () => {
  assert.equal(parsePromptPack('newyear'), 'newyear')
  const used = new Set<string>()
  for (let i = 0; i < NEW_YEAR_PROMPTS.length; i++) {
    const [p] = pickPrompts(1, 'sv', used, 'newyear')
    assert.ok(p!.id.startsWith('ny-') && !used.has(p!.id))
    used.add(p!.id)
  }
})

test('new year prompts never show up in the mixed pack', () => {
  const ids = new Set(PROMPTS.map((p) => p.id))
  for (const p of NEW_YEAR_PROMPTS) assert.ok(!ids.has(p.id), p.id)
  assert.equal(new Set(NEW_YEAR_PROMPTS.map((p) => p.id)).size, NEW_YEAR_PROMPTS.length)
})
