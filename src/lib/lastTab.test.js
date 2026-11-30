import { describe, it, expect } from 'vitest'
import { rememberTab, getLastTab } from './lastTab.js'

describe('lastTab', () => {
  it('defaults to Inspire and remembers the last tab visited', () => {
    expect(getLastTab()).toBe('/')
    rememberTab('/recipes')
    expect(getLastTab()).toBe('/recipes')
    rememberTab('/recipe/abc') // not a tab: ignored
    expect(getLastTab()).toBe('/recipes')
    rememberTab('/')
    expect(getLastTab()).toBe('/')
  })
})
