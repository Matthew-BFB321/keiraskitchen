import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createFakeSupabase, installLocalStorage } from '../test/fakeSupabase.js'
import samples from '../data/recipes.json'
import { toRow } from './recipeRows.js'

const fake = vi.hoisted(() => ({ client: null }))
vi.mock('./supabase.js', () => ({
  get supabase() {
    return fake.client
  },
}))
vi.mock('./toast.js', () => ({ showToast: vi.fn() }))

const store = await import('./recipeStore.js')
const { restoreMissing } = await import('./backupRestore.js')
const { prepareBackup, EXPORT_OFFLINE } = await import('./backupExport.js')
const { readBackup, base64ToBlob } = await import('./backup.js')

const USER = 'user-keira'
const [bobotie, malva, chicken, ...rest] = samples.recipes
const PHOTO = { type: 'image/jpeg', data: 'aGVsbG8=' } // "hello"
let db

beforeEach(() => {
  db = createFakeSupabase()
  fake.client = db
  installLocalStorage()
  store.clearRecipes()
})

async function appHas(recipes) {
  db.rows = recipes.map(toRow)
  await store.loadRecipes(USER)
  db.calls = []
  db.storageCalls = []
}
const verbs = () => db.calls.map((c) => c.ops[0][0])
const backupOf = (recipes, photos = {}) => ({ recipes, photos, skipped: 0 })

describe('restore: add missing only', () => {
  it('adds only recipes whose id is missing, and never updates or deletes', async () => {
    await appHas([bobotie, malva])
    const changedBobotie = { ...bobotie, title: 'Bobotie (old version)', servings: 2 }
    const result = await restoreMissing(backupOf([changedBobotie, malva, chicken]))

    expect(result).toEqual({ added: 1, photos: 0, photoFailures: 0, notSaved: 0 })
    expect(verbs()).toEqual(['insert'])
    expect(db.calls[0].ops[0][1]).toMatchObject({ id: chicken.id, title: chicken.title })
    expect(store.getRecipe(bobotie.id)).toEqual(bobotie) // the app's version is untouched
    expect(store.getAllRecipes().map((r) => r.id)).toEqual([bobotie.id, malva.id, chicken.id])
  })

  it('adds a recipe with the same title but a different id', async () => {
    await appHas([bobotie])
    const result = await restoreMissing(backupOf([{ ...bobotie, id: 'another-bobotie' }]))
    expect(result.added).toBe(1)
    expect(store.getAllRecipes()).toHaveLength(2)
  })

  it('a second restore adds nothing', async () => {
    await appHas([bobotie])
    const backup = backupOf(samples.recipes)
    expect((await restoreMissing(backup)).added).toBe(samples.recipes.length - 1)
    db.calls = []
    expect(await restoreMissing(backup)).toEqual({ added: 0, photos: 0, photoFailures: 0, notSaved: 0 })
    expect(db.calls).toEqual([])
  })

  it('uploads each photo into this user\'s folder and points the recipe at it', async () => {
    await appHas([])
    const result = await restoreMissing(backupOf([{ ...malva, photoUrl: 'user-matthew/old.webp?v=1' }], { [malva.id]: PHOTO }))

    expect(result).toMatchObject({ added: 1, photos: 1 })
    const upload = db.storageCalls.find((c) => c.op === 'upload')
    expect(upload.bucket).toBe('recipe-photos')
    expect(upload.args[0]).toBe(`${USER}/${malva.id}.jpg`)
    expect(await upload.args[1].text()).toBe('hello')
    expect(upload.args[2]).toMatchObject({ contentType: 'image/jpeg' })
    expect(store.getRecipe(malva.id).photoUrl).toMatch(new RegExp(`^${USER}/${malva.id}\\.jpg\\?v=\\d+$`))
    // the photo was uploaded before the recipe was saved
    expect(db.calls[0].ops[0][1].data.photoUrl).toBe(store.getRecipe(malva.id).photoUrl)
  })

  it('keeps an external photo link; drops a stored path with no embedded photo', async () => {
    await appHas([])
    await restoreMissing(backupOf([
      { ...malva, photoUrl: 'https://example.com/malva.jpg' },
      { ...chicken, photoUrl: 'user-keira/chicken.webp?v=1' },
    ]))
    expect(store.getRecipe(malva.id).photoUrl).toBe('https://example.com/malva.jpg')
    expect(store.getRecipe(chicken.id).photoUrl).toBeNull()
  })

  it('still adds the recipe when its photo upload fails', async () => {
    await appHas([])
    db.storageRespond.upload = { data: null, error: { message: 'Failed to fetch' } }
    const result = await restoreMissing(backupOf([malva], { [malva.id]: PHOTO }))
    expect(result).toEqual({ added: 1, photos: 0, photoFailures: 1, notSaved: 0 })
    expect(store.getRecipe(malva.id).photoUrl).toBeNull()
  })

  it('stops at the first recipe that cannot be saved, and reports how many are left', async () => {
    await appHas([])
    db.respondWith({ data: [{ id: 'saved' }], error: null })
    db.respondWith({ data: null, error: { message: 'Failed to fetch' } })
    const result = await restoreMissing(backupOf([malva, chicken, ...rest]))
    expect(result).toMatchObject({ added: 1, notSaved: 1 + rest.length })
    expect(store.getAllRecipes().map((r) => r.id)).toEqual([malva.id])
  })

  it('reports progress', async () => {
    await appHas([bobotie])
    const seen = []
    await restoreMissing(backupOf([bobotie, malva, chicken]), { onProgress: (n, total) => seen.push(`${n}/${total}`) })
    expect(seen).toEqual(['1/2', '2/2'])
  })

  it('does nothing offline', async () => {
    await appHas([bobotie]) // leaves a saved copy on the phone
    await store.loadRecipes(USER, { offline: true })
    expect(store.canWrite()).toBe(false)
    expect(await restoreMissing(backupOf([malva]))).toEqual({ error: store.OFFLINE })
  })
})

describe('export', () => {
  it('embeds every stored photo, keeps external links, and reports progress', async () => {
    await appHas([
      { ...bobotie, photoUrl: `${USER}/${bobotie.id}.webp?v=1` },
      { ...malva, photoUrl: `${USER}/${malva.id}.jpg?v=2` },
      { ...chicken, photoUrl: 'https://example.com/chicken.jpg' },
      ...rest,
    ])
    const progress = []
    const now = new Date(2026, 10, 30)
    const out = await prepareBackup({ now, onProgress: (d, t) => progress.push(`${d}/${t}`) })

    expect(out).toMatchObject({ fileName: 'keiras-kitchen-backup-2026-11-30.json', recipeCount: samples.recipes.length, photoCount: 2, photoFailures: 0 })
    expect(progress).toEqual(['0/2', '1/2', '2/2'])
    expect(db.storageCalls.map((c) => [c.op, c.args[0]])).toEqual([
      ['download', `${USER}/${bobotie.id}.webp`],
      ['download', `${USER}/${malva.id}.jpg`],
    ])
    const read = readBackup(out.json)
    expect(read.recipes).toHaveLength(samples.recipes.length)
    expect(read.photos[malva.id].type).toBe('image/jpeg')
    expect(await base64ToBlob(read.photos[bobotie.id].data).text()).toBe(`photo of ${USER}/${bobotie.id}.webp`)
    expect(read.photos[chicken.id]).toBeUndefined()
    expect(read.recipes.find((r) => r.id === chicken.id).photoUrl).toBe('https://example.com/chicken.jpg')
  })

  it('counts photos that could not be downloaded and still makes the file', async () => {
    await appHas([
      { ...bobotie, photoUrl: `${USER}/${bobotie.id}.webp?v=1` },
      { ...malva, photoUrl: `${USER}/${malva.id}.webp?v=1` },
    ])
    db.storageRespond.download = (path) =>
      path.includes(malva.id) ? { data: null, error: { message: 'Object not found' } } : { data: new Blob(['ok']), error: null }
    const out = await prepareBackup()
    expect(out).toMatchObject({ recipeCount: 2, photoCount: 1, photoFailures: 1 })
  })

  it('a backup restores into an empty app exactly', async () => {
    await appHas([{ ...bobotie, photoUrl: `${USER}/${bobotie.id}.webp?v=1` }, malva])
    const { json } = await prepareBackup()
    store.clearRecipes()
    await appHas([])
    const result = await restoreMissing(readBackup(json))
    expect(result).toMatchObject({ added: 2, photos: 1 })
    expect(store.getRecipe(malva.id)).toEqual(malva)
    expect(store.getRecipe(bobotie.id)).toEqual({ ...bobotie, photoUrl: store.getRecipe(bobotie.id).photoUrl })
  })

  it('asks for a connection when offline', async () => {
    await appHas([bobotie]) // leaves a saved copy on the phone
    await store.loadRecipes(USER, { offline: true })
    expect(store.canWrite()).toBe(false)
    expect(await prepareBackup()).toEqual({ error: EXPORT_OFFLINE })
  })
})
