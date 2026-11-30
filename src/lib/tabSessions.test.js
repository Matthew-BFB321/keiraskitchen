import { describe, it, expect, beforeEach } from 'vitest'
import { getTabState, saveTabState, resetTabSessions, shuffleIds, inspireOrder, reshuffle } from './tabSessions.js'

// A repeatable "random": a simple seeded generator
function seeded(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}

const make = (n) => Array.from({ length: n }, (_, i) => ({ id: `r${i}`, title: `Recipe ${i}` }))
const ids = (list) => list.map((r) => r.id)

beforeEach(() => resetTabSessions())

describe('shuffleIds', () => {
  it('keeps every id exactly once and leaves the input alone', () => {
    const input = ids(make(20))
    const out = shuffleIds(input, seeded(1))
    expect([...out].sort()).toEqual([...input].sort())
    expect(input).toEqual(ids(make(20)))
  })

  it('is repeatable with the same random', () => {
    const input = ids(make(20))
    expect(shuffleIds(input, seeded(7))).toEqual(shuffleIds(input, seeded(7)))
  })
})

describe('Inspire order: shuffled once per session', () => {
  const recipes = make(20)

  it('shuffles on the first visit', () => {
    expect(ids(inspireOrder(recipes, seeded(3)))).not.toEqual(ids(recipes))
  })

  it('stays the same when she comes back (even if random would differ)', () => {
    const first = ids(inspireOrder(recipes, seeded(3)))
    expect(ids(inspireOrder(recipes, seeded(99)))).toEqual(first)
    expect(ids(inspireOrder([...recipes].reverse(), seeded(42)))).toEqual(first)
  })

  it('changes on Shuffle, and the new order is then kept', () => {
    const first = ids(inspireOrder(recipes, seeded(3)))
    const shuffled = ids(reshuffle(recipes, seeded(5)))
    expect(shuffled).not.toEqual(first)
    expect([...shuffled].sort()).toEqual([...first].sort())
    expect(ids(inspireOrder(recipes, seeded(3)))).toEqual(shuffled)
  })

  it('puts a new recipe first and drops a deleted one, keeping the rest in order', () => {
    const first = ids(inspireOrder(recipes, seeded(3)))
    const deleted = first[4]
    const next = [...recipes.filter((r) => r.id !== deleted), { id: 'new', title: 'New' }]
    const after = ids(inspireOrder(next, seeded(8)))
    expect(after[0]).toBe('new')
    expect(after.slice(1)).toEqual(first.filter((id) => id !== deleted))
  })

  it('starts a fresh shuffle after reset (sign out)', () => {
    inspireOrder(recipes, seeded(3))
    resetTabSessions()
    expect(getTabState('inspire').order).toBeNull()
    expect(ids(inspireOrder(recipes, seeded(11)))).toEqual(shuffleIds(ids(recipes), seeded(11)))
  })
})

describe('tab state kept between visits', () => {
  it('Recipes keeps its search, tag and scroll position', () => {
    saveTabState('recipes', { query: 'chick', tag: 'quick', scrollY: 640 })
    expect(getTabState('recipes')).toEqual({ query: 'chick', tag: 'quick', scrollY: 640 })
  })

  it('Inspire keeps its tag and scroll position', () => {
    saveTabState('inspire', { tag: 'pasta', scrollY: 1200 })
    expect(getTabState('inspire')).toMatchObject({ tag: 'pasta', scrollY: 1200 })
  })

  it('the two tabs do not affect each other', () => {
    saveTabState('recipes', { tag: 'beef', scrollY: 50 })
    expect(getTabState('inspire')).toMatchObject({ tag: null, scrollY: 0 })
  })

  it('starts empty again after reset (sign out)', () => {
    saveTabState('recipes', { query: 'x', tag: 'beef', scrollY: 50 })
    saveTabState('inspire', { tag: 'pasta', scrollY: 9 })
    resetTabSessions()
    expect(getTabState('recipes')).toEqual({ query: '', tag: null, scrollY: 0 })
    expect(getTabState('inspire')).toEqual({ order: null, tag: null, scrollY: 0 })
  })
})
