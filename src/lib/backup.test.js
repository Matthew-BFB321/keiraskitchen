import { describe, it, expect } from 'vitest'
import samples from '../data/recipes.json'
import {
  buildBackup,
  backupFileName,
  readBackup,
  planRestore,
  summaryText,
  formatSize,
  blobToBase64,
  base64ToBlob,
  BACKUP_ERRORS,
} from './backup.js'

const recipes = samples.recipes
const [bobotie, malva] = recipes
const PHOTO = { type: 'image/webp', data: 'UklGRg==' }
const NOW = new Date(2026, 10, 30, 21, 15) // 30 Nov 2026, local time
const fileText = (overrides = {}) => JSON.stringify({ ...buildBackup(recipes, { [bobotie.id]: PHOTO }, NOW), ...overrides })

describe('building a backup', () => {
  it('holds every recipe, the photos, counts and the export date', () => {
    const backup = buildBackup(recipes, { [bobotie.id]: PHOTO, 'not-a-recipe': PHOTO }, NOW)
    expect(backup).toMatchObject({
      format: 'keiras-kitchen-backup',
      version: 1,
      schemaVersion: 1,
      exportedAt: NOW.toISOString(),
      recipeCount: recipes.length,
      photoCount: 1,
    })
    expect(backup.recipes).toBe(recipes)
    expect(backup.photos).toEqual({ [bobotie.id]: PHOTO }) // photos of unknown recipes are left out
  })

  it('names the file by the local date', () => {
    expect(backupFileName(NOW)).toBe('keiras-kitchen-backup-2026-11-30.json')
    expect(backupFileName(new Date(2027, 0, 5, 0, 30))).toBe('keiras-kitchen-backup-2027-01-05.json')
  })

  it('reads back exactly what was written', () => {
    const read = readBackup(fileText())
    expect(read.error).toBeUndefined()
    expect(read.recipes).toEqual(recipes)
    expect(read.photos).toEqual({ [bobotie.id]: PHOTO })
    expect(read.skipped).toBe(0)
    expect(read.exportedAt).toBe(NOW.toISOString())
  })

  it('round-trips photo bytes through base64', async () => {
    const bytes = new Uint8Array(70_000).map((_, i) => (i * 7) % 256)
    const data = await blobToBase64(new Blob([bytes]))
    const back = new Uint8Array(await base64ToBlob(data, 'image/jpeg').arrayBuffer())
    expect(back).toEqual(bytes)
    expect(base64ToBlob(data, 'image/jpeg').type).toBe('image/jpeg')
  })
})

describe('checking a picked file', () => {
  it.each([
    ['not JSON', 'hello', BACKUP_ERRORS.unreadable],
    ['an empty file', '', BACKUP_ERRORS.unreadable],
    ['a JSON list', '[1,2]', BACKUP_ERRORS.unreadable],
    ['another app\'s JSON', '{"name":"x"}', BACKUP_ERRORS.unreadable],
    ['a ChatGPT recipe', '{"format":"keiras-kitchen-recipe","version":1,"title":"Shakshuka"}', BACKUP_ERRORS.recipe],
    ['a newer backup', fileText({ version: 2 }), BACKUP_ERRORS.newer],
    ['a newer recipe schema', fileText({ schemaVersion: 2 }), BACKUP_ERRORS.newer],
    ['no recipes', fileText({ recipes: [] }), BACKUP_ERRORS.empty],
    ['only damaged recipes', fileText({ recipes: [{ title: 'No id' }] }), BACKUP_ERRORS.unreadable],
  ])('%s gives a plain-language error', (_, text, error) => {
    expect(readBackup(text)).toEqual({ error })
  })

  it('a cut-off (damaged) file is unreadable', () => {
    const text = fileText()
    expect(readBackup(text.slice(0, text.length / 2))).toEqual({ error: BACKUP_ERRORS.unreadable })
  })

  it('skips and counts damaged recipes and repeated ids, keeping the rest', () => {
    const damaged = [
      { ...malva, id: '' },
      { ...malva, id: 'has spaces' },
      { ...malva, id: 'no-title', title: '  ' },
      { ...malva, id: 'bad-servings', servings: 0 },
      { ...malva, id: 'bad-step', steps: [{ text: 'no id' }] },
      { ...malva, id: 'bad-ingredient', ingredients: [{ id: 'x', position: 1 }] },
      bobotie, // a repeat of the same id
    ]
    const read = readBackup(fileText({ recipes: [...recipes, ...damaged] }))
    expect(read.recipes).toEqual(recipes)
    expect(read.skipped).toBe(damaged.length)
  })

  it('drops unknown tags, keeps at most 5, and tidies wrong-typed optional fields', () => {
    const odd = { ...malva, id: 'odd-1', tags: ['breakfast', 'quick', 'quick', 'spicy', 'creamy', 'protein', 'asian', 'pasta'], notes: 42, isFavourite: 'yes', prepMin: '10' }
    const [read] = readBackup(fileText({ recipes: [odd] })).recipes
    expect(read.tags).toEqual(['quick', 'spicy', 'creamy', 'protein', 'asian'])
    expect(read).toMatchObject({ notes: null, isFavourite: false, prepMin: null })
  })

  it('a damaged photo only loses that photo', () => {
    const photos = {
      [bobotie.id]: { type: 'image/gif', data: 'R0lG' },
      [malva.id]: { type: 'image/jpeg', data: 'not base64!' },
      [recipes[2].id]: PHOTO,
    }
    const read = readBackup(fileText({ photos }))
    expect(read.recipes).toHaveLength(recipes.length)
    expect(read.photos).toEqual({ [recipes[2].id]: PHOTO })
  })
})

describe('add missing only', () => {
  it('returns only recipes whose id is not in the app', () => {
    const { toAdd, alreadyThere } = planRestore(recipes, [bobotie.id, malva.id])
    expect(toAdd.map((r) => r.id)).toEqual(recipes.slice(2).map((r) => r.id))
    expect(alreadyThere).toBe(2)
  })

  it('matches by id, never by title', () => {
    const sameTitleNewId = { ...bobotie, id: 'another-bobotie' }
    expect(planRestore([sameTitleNewId], [bobotie.id]).toAdd).toEqual([sameTitleNewId])
    const sameIdNewTitle = { ...bobotie, title: 'Renamed' }
    expect(planRestore([sameIdNewTitle], [bobotie.id]).toAdd).toEqual([])
  })

  it('finds nothing to add when everything is there', () => {
    expect(planRestore(recipes, recipes.map((r) => r.id))).toEqual({ toAdd: [], alreadyThere: recipes.length })
  })
})

describe('wording', () => {
  it('summarises the file', () => {
    expect(summaryText(40, 38, 12)).toBe('40 recipes, 38 photos; 12 not in the app yet')
    expect(summaryText(1, 1, 1)).toBe('1 recipe, 1 photo; 1 not in the app yet')
    expect(summaryText(5, 0, 0)).toBe('5 recipes, 0 photos; all already in the app')
  })

  it('formats file sizes', () => {
    expect(formatSize(300)).toBe('1 KB')
    expect(formatSize(820_000)).toBe('820 KB')
    expect(formatSize(6_100_000)).toBe('6.1 MB')
  })
})
