import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createFakeSupabase, installLocalStorage, flush } from '../test/fakeSupabase.js'

const fake = vi.hoisted(() => ({ client: null }))
vi.mock('./supabase.js', () => ({
  get supabase() {
    return fake.client
  },
}))

const storage = await import('./photoStorage.js')

const A = 'user-1/recipe-a.webp?v=1'
const B = 'user-1/recipe-b.jpg?v=2'
const DAY = 24 * 60 * 60 * 1000
let db

beforeEach(() => {
  db = createFakeSupabase()
  fake.client = db
  installLocalStorage()
  storage.clearPhotoUrls()
  vi.useRealTimers()
})

describe('signed photo links', () => {
  it('asks for several photos in one batch, from the private bucket', async () => {
    storage.requestPhotoUrl(A)
    storage.requestPhotoUrl(B)
    storage.requestPhotoUrl(A) // asked twice: still once
    await flush()

    expect(db.storageCalls).toHaveLength(1)
    expect(db.storageCalls[0]).toMatchObject({
      bucket: 'recipe-photos',
      op: 'createSignedUrls',
      args: [['user-1/recipe-a.webp', 'user-1/recipe-b.jpg'], storage.LINK_SECONDS],
    })
    expect(storage.getPhotoUrl(A)).toBe('https://signed.example/user-1/recipe-a.webp?token=t')
    expect(storage.getPhotoUrl(B)).toBe('https://signed.example/user-1/recipe-b.jpg?token=t')
  })

  it('reuses a cached link instead of asking again', async () => {
    storage.requestPhotoUrl(A)
    await flush()
    storage.requestPhotoUrl(A)
    await flush()
    expect(db.storageCalls).toHaveLength(1)
  })

  it('keeps links across app restarts (localStorage)', async () => {
    storage.requestPhotoUrl(A)
    await flush()
    const saved = JSON.parse(localStorage.getItem('keiraskitchen.photo-urls.v1'))
    expect(saved[A].url).toBe('https://signed.example/user-1/recipe-a.webp?token=t')
  })

  it('renews a link with less than a day left, and drops expired ones', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(0)
    storage.requestPhotoUrl(A)
    await flush()

    vi.setSystemTime(storage.LINK_SECONDS * 1000 - DAY / 2) // half a day left
    expect(storage.getPhotoUrl(A)).not.toBeNull() // still usable meanwhile
    storage.requestPhotoUrl(A)
    await flush()
    expect(db.storageCalls).toHaveLength(2)

    vi.setSystemTime(10 * storage.LINK_SECONDS * 1000)
    expect(storage.getPhotoUrl(A)).toBeNull()
  })

  it('a new photo version gets its own link (no stale photo)', async () => {
    storage.requestPhotoUrl('user-1/recipe-a.webp?v=1')
    await flush()
    expect(storage.getPhotoUrl('user-1/recipe-a.webp?v=2')).toBeNull()
  })

  it('leaves no link when signing fails (offline), so the placeholder shows', async () => {
    db.storageRespond.createSignedUrls = { data: null, error: new Error('Failed to fetch') }
    storage.requestPhotoUrl(A)
    await flush()
    expect(storage.getPhotoUrl(A)).toBeNull()
  })

  it('passes external links straight through and ignores "no photo"', async () => {
    expect(storage.getPhotoUrl('https://example.com/cake.jpg')).toBe('https://example.com/cake.jpg')
    expect(storage.getPhotoUrl(null)).toBeNull()
    storage.requestPhotoUrl('https://example.com/cake.jpg')
    storage.requestPhotoUrl(null)
    await flush()
    expect(db.storageCalls).toEqual([])
  })

  it('forgets every link on log out', async () => {
    storage.requestPhotoUrl(A)
    await flush()
    storage.clearPhotoUrls()
    expect(storage.getPhotoUrl(A)).toBeNull()
    expect(localStorage.getItem('keiraskitchen.photo-urls.v1')).toBeNull()
  })
})

describe('uploading and removing files', () => {
  it('uploads with replace allowed, the right type and a long cache time', async () => {
    const blob = { size: 120_000 }
    await storage.uploadPhotoFile('user-1/recipe-a.webp', blob, 'image/webp')
    expect(db.storageCalls[0]).toEqual({
      bucket: 'recipe-photos',
      op: 'upload',
      args: ['user-1/recipe-a.webp', blob, { upsert: true, contentType: 'image/webp', cacheControl: '31536000' }],
    })
  })

  it('throws when an upload fails', async () => {
    db.storageRespond.upload = { data: null, error: new Error('Failed to fetch') }
    await expect(storage.uploadPhotoFile('user-1/x.webp', {}, 'image/webp')).rejects.toThrow()
  })

  it('removes a file, ignoring failures', async () => {
    db.storageRespond.remove = () => {
      throw new Error('offline')
    }
    await expect(storage.removePhotoFile('user-1/x.webp')).resolves.toBeUndefined()
    expect(db.storageCalls[0]).toMatchObject({ op: 'remove', args: [['user-1/x.webp']] })
  })
})
