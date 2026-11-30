import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase.js'
import { PHOTO_BUCKET, parsePhotoRef, isExternalPhoto } from './photoPaths.js'

/*
 * Talks to the private "recipe-photos" bucket. Photos are shown through
 * signed links (valid 7 days, renewed when under a day is left), asked for
 * in batches and kept in memory and localStorage so reopening the app reuses
 * the same links, and so the browser's cache of a photo still works offline.
 */

const CACHE_KEY = 'keiraskitchen.photo-urls.v1'
export const LINK_SECONDS = 7 * 24 * 60 * 60
const RENEW_WHEN_LEFT_MS = 24 * 60 * 60 * 1000

let links = readLinks() // { [photoRef]: { url, expiresAt } }
const waiting = new Set() // refs to sign in the next batch
const signing = new Set() // refs in a batch that hasn't returned yet
let batchQueued = false
const listeners = new Set()

function notify() {
  listeners.forEach((listener) => listener())
}

function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

function readLinks() {
  try {
    const stored = JSON.parse(localStorage.getItem(CACHE_KEY)) ?? {}
    const now = Date.now()
    return Object.fromEntries(Object.entries(stored).filter(([, link]) => link.expiresAt > now))
  } catch {
    return {}
  }
}

function saveLinks() {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(links))
  } catch {
    // storage full or blocked: links still work for this visit
  }
}

// A link to show this photo, or null (no photo, not signed yet, or expired).
export function getPhotoUrl(ref) {
  if (!ref) return null
  if (isExternalPhoto(ref)) return ref
  const link = links[ref]
  return link && link.expiresAt > Date.now() ? link.url : null
}

// Asks for a signed link if there's none or it's nearly expired. Batched.
export function requestPhotoUrl(ref) {
  if (!parsePhotoRef(ref) || waiting.has(ref) || signing.has(ref)) return
  const link = links[ref]
  if (link && link.expiresAt - Date.now() > RENEW_WHEN_LEFT_MS) return
  waiting.add(ref)
  if (!batchQueued) {
    batchQueued = true
    Promise.resolve().then(signWaiting)
  }
}

async function signWaiting() {
  batchQueued = false
  const refs = [...waiting]
  waiting.clear()
  if (refs.length === 0 || !supabase) return
  refs.forEach((ref) => signing.add(ref))
  try {
    const paths = refs.map((ref) => parsePhotoRef(ref).path)
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, LINK_SECONDS)
    if (error) throw error
    const expiresAt = Date.now() + LINK_SECONDS * 1000
    data.forEach((item, i) => {
      if (item?.signedUrl && !item.error) links[refs[i]] = { url: item.signedUrl, expiresAt }
    })
    saveLinks()
    notify()
  } catch {
    // offline or not allowed: the placeholder stays; asked again next time
  } finally {
    refs.forEach((ref) => signing.delete(ref))
  }
}

// React: the link for a photo reference, fetching one if needed.
export function usePhotoUrl(ref) {
  const url = useSyncExternalStore(subscribe, () => getPhotoUrl(ref))
  useEffect(() => {
    requestPhotoUrl(ref)
  }, [ref])
  return url
}

// Logging out: forget every link on this phone.
export function clearPhotoUrls() {
  links = {}
  waiting.clear()
  try {
    localStorage.removeItem(CACHE_KEY)
  } catch {
    // nothing to remove
  }
  notify()
}

export async function uploadPhotoFile(path, blob, type) {
  const { error } = await supabase.storage
    .from(PHOTO_BUCKET)
    .upload(path, blob, { upsert: true, contentType: type, cacheControl: '31536000' })
  if (error) throw error
}

// The photo file itself (for backups). Throws if it can't be fetched.
export async function downloadPhotoFile(path) {
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(path)
  if (error || !data) throw error ?? new Error('No photo')
  return data
}

// Best effort: a leftover file is private and harmless.
export async function removePhotoFile(path) {
  try {
    await supabase?.storage.from(PHOTO_BUCKET).remove([path])
  } catch {
    // ignore
  }
}
