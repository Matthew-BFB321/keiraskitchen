import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { installLocalStorage } from '../test/fakeSupabase.js'
import { getChosenServings, rememberServings, forgetServings, clearServingsMemory } from './servingsMemory.js'

const KEY = 'keiraskitchen.servings.v1'
const A = '3b685710-33e4-41a2-b5cc-ce23a4f8cd47'
const B = '9c1f0a52-7d4e-4b8a-a1e2-5f6b7c8d9e0f'

let storage
beforeEach(() => {
  storage = installLocalStorage()
})
afterEach(() => vi.unstubAllGlobals())

describe('servingsMemory', () => {
  it('remembers the chosen servings per recipe id', () => {
    expect(getChosenServings(A)).toBeNull()
    rememberServings(A, 4, 2)
    rememberServings(B, 1, 6)
    expect(getChosenServings(A)).toBe(4)
    expect(getChosenServings(B)).toBe(1)
    expect(JSON.parse(localStorage.getItem(KEY))).toEqual({ [A]: 4, [B]: 1 })
  })

  it('keeps only the latest choice', () => {
    rememberServings(A, 4, 2)
    rememberServings(A, 6, 2)
    expect(getChosenServings(A)).toBe(6)
  })

  it("forgets when she chooses the recipe's own servings (Reset)", () => {
    rememberServings(A, 4, 2)
    rememberServings(B, 3, 2)
    rememberServings(A, 2, 2)
    expect(getChosenServings(A)).toBeNull()
    expect(getChosenServings(B)).toBe(3)
  })

  it('removes the key once nothing is remembered', () => {
    rememberServings(A, 4, 2)
    forgetServings(A)
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('forgets one recipe, or everything', () => {
    rememberServings(A, 4, 2)
    rememberServings(B, 8, 4)
    forgetServings(A)
    expect(getChosenServings(A)).toBeNull()
    expect(getChosenServings(B)).toBe(8)
    forgetServings('not-there') // no-op
    clearServingsMemory()
    expect(getChosenServings(B)).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('ignores anything that is not a whole number of at least 1', () => {
    for (const bad of [0, -2, 2.5, '4', null]) {
      rememberServings(A, bad, 2)
      expect(getChosenServings(A)).toBeNull()
    }
    localStorage.setItem(KEY, JSON.stringify({ [A]: 0, [B]: 'x' }))
    expect(getChosenServings(A)).toBeNull()
    expect(getChosenServings(B)).toBeNull()
  })

  it('survives junk in storage', () => {
    for (const junk of ['not json', '[4]', '7', 'null']) {
      localStorage.setItem(KEY, junk)
      expect(getChosenServings(A)).toBeNull()
      rememberServings(A, 4, 2)
      expect(getChosenServings(A)).toBe(4)
    }
  })

  it('never throws when storage is blocked', () => {
    const blocked = () => {
      throw new Error('SecurityError')
    }
    vi.stubGlobal('localStorage', { getItem: blocked, setItem: blocked, removeItem: blocked })
    expect(getChosenServings(A)).toBeNull()
    expect(() => rememberServings(A, 4, 2)).not.toThrow()
    expect(() => forgetServings(A)).not.toThrow()
    expect(() => clearServingsMemory()).not.toThrow()
  })

  it('uses its own key, separate from the recipes copy', () => {
    rememberServings(A, 4, 2)
    expect([...storage.keys()]).toEqual([KEY])
  })
})
