/*
 * Where recipe photos live in the private "recipe-photos" bucket, and how a
 * recipe points at one. Files: {userId}/{recipeId}.webp (or .jpg). The
 * recipe's photoUrl holds a reference "{path}?v={version}"; the version
 * changes on every new photo so no phone keeps showing an old cached one.
 * A full http(s) link in photoUrl is an external photo, shown as it is.
 */

export const PHOTO_BUCKET = 'recipe-photos'

const SAFE_ID = /^[A-Za-z0-9-]+$/

export function extensionFor(type) {
  return type === 'image/jpeg' ? 'jpg' : 'webp'
}

export function photoPath(userId, recipeId, type = 'image/webp') {
  const safe = (id) => typeof id === 'string' && SAFE_ID.test(id)
  if (!safe(userId) || !safe(recipeId)) {
    throw new Error('Photo path needs plain user and recipe ids')
  }
  return `${userId}/${recipeId}.${extensionFor(type)}`
}

export function photoRef(path, version = Date.now()) {
  return `${path}?v=${version}`
}

export function isExternalPhoto(ref) {
  return /^https?:\/\//i.test(String(ref ?? ''))
}

// "uid/rid.webp?v=123" → { path: "uid/rid.webp", version: "123" }. Null for no photo or an external link.
export function parsePhotoRef(ref) {
  if (!ref || isExternalPhoto(ref)) return null
  const [path, query = ''] = String(ref).split('?')
  const version = new URLSearchParams(query).get('v')
  return path ? { path, version } : null
}

// True when the file sits in this user's own folder (the storage rules require it).
export function isOwnPath(path, userId) {
  const [folder, file, ...rest] = String(path ?? '').split('/')
  return rest.length === 0 && Boolean(file) && folder === String(userId)
}
