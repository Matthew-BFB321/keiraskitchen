import { findTag, MAX_TAGS } from '../config/tags.js'
import { SCHEMA_VERSION } from './recipeRows.js'

/*
 * The backup file: every recipe in the app's own (internal) schema, so ids
 * survive and a restore can tell which recipes are already there, plus each
 * stored photo embedded as base64. Format in docs/recipe-format.md.
 * Everything here is pure; backupExport.js and backupRestore.js do the I/O.
 */

export const BACKUP_FORMAT = 'keiras-kitchen-backup'
export const BACKUP_VERSION = 1
export const PHOTO_TYPES = ['image/webp', 'image/jpeg']

export const BACKUP_ERRORS = {
  unreadable: "This file isn't a backup, or it's damaged. Pick a file named keiras-kitchen-backup-….json.",
  recipe: 'This is a recipe, not a backup. Use Import from ChatGPT for single recipes.',
  newer: 'This backup was made by a newer version of the app. Update the app and try again.',
  empty: 'This backup has no recipes in it.',
}

// recipes: internal recipes. photos: { [recipeId]: { type, data } }.
export function buildBackup(recipes, photos, now = new Date()) {
  const ids = new Set(recipes.map((r) => r.id))
  const kept = Object.fromEntries(Object.entries(photos).filter(([id]) => ids.has(id)))
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    schemaVersion: SCHEMA_VERSION,
    exportedAt: now.toISOString(),
    recipeCount: recipes.length,
    photoCount: Object.keys(kept).length,
    recipes,
    photos: kept,
  }
}

// keiras-kitchen-backup-2026-11-30.json, by the phone's own date.
export function backupFileName(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0')
  return `keiras-kitchen-backup-${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}.json`
}

const SAFE_ID = /^[A-Za-z0-9-]+$/
const isText = (v) => typeof v === 'string'
const textOrNull = (v) => (isText(v) ? v : null)
const numberOrNull = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const hasId = (x) => x && typeof x === 'object' && isText(x.id) && x.id !== '' && Number.isFinite(x.position)

/*
 * One recipe from the file in the internal schema, or null if it's damaged
 * (missing id, title, servings, or ingredients/steps without ids and
 * positions). Small things are tidied rather than rejected: unknown tags
 * dropped, at most MAX_TAGS, wrong-typed optional fields become null.
 */
export function cleanRecipe(r) {
  if (!r || typeof r !== 'object') return null
  if (!isText(r.id) || !SAFE_ID.test(r.id)) return null
  if (!isText(r.title) || r.title.trim() === '') return null
  if (!Number.isInteger(r.servings) || r.servings < 1) return null
  if (!Array.isArray(r.ingredients) || !r.ingredients.every((i) => hasId(i) && isText(i.item))) return null
  if (!Array.isArray(r.steps) || !r.steps.every((s) => hasId(s) && isText(s.text))) return null
  const tags = Array.isArray(r.tags) ? r.tags.filter((t) => isText(t) && findTag(t)) : []
  return {
    ...r,
    description: textOrNull(r.description),
    prepMin: numberOrNull(r.prepMin),
    cookMin: numberOrNull(r.cookMin),
    tags: [...new Set(tags)].slice(0, MAX_TAGS),
    photoUrl: textOrNull(r.photoUrl),
    notes: textOrNull(r.notes),
    source: textOrNull(r.source),
    isFavourite: r.isFavourite === true,
    ingredients: r.ingredients.map((i) => ({
      ...i,
      quantity: numberOrNull(i.quantity),
      unit: textOrNull(i.unit),
      note: textOrNull(i.note),
      group: textOrNull(i.group),
    })),
    steps: r.steps.map((s) => ({ ...s, timerSeconds: numberOrNull(s.timerSeconds) })),
  }
}

const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/
const cleanPhoto = (p) =>
  p && PHOTO_TYPES.includes(p.type) && isText(p.data) && p.data.length > 0 && BASE64.test(p.data)
    ? { type: p.type, data: p.data }
    : null

/*
 * The text of a picked file → { recipes, photos, skipped, exportedAt } or
 * { error } with a plain-language message. Damaged recipes are skipped and
 * counted (as are repeats of the same id); a damaged photo only loses itself.
 */
export function readBackup(text) {
  let data
  try {
    data = JSON.parse(text)
  } catch {
    return { error: BACKUP_ERRORS.unreadable }
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { error: BACKUP_ERRORS.unreadable }
  if (data.format === 'keiras-kitchen-recipe') return { error: BACKUP_ERRORS.recipe }
  if (data.format !== BACKUP_FORMAT || !Array.isArray(data.recipes)) return { error: BACKUP_ERRORS.unreadable }
  if (!(data.version <= BACKUP_VERSION) || !(data.schemaVersion <= SCHEMA_VERSION)) return { error: BACKUP_ERRORS.newer }
  if (data.recipes.length === 0) return { error: BACKUP_ERRORS.empty }

  const recipes = []
  const seen = new Set()
  let skipped = 0
  for (const raw of data.recipes) {
    const recipe = cleanRecipe(raw)
    if (!recipe || seen.has(recipe.id)) {
      skipped++
      continue
    }
    seen.add(recipe.id)
    recipes.push(recipe)
  }
  const photos = {}
  const rawPhotos = data.photos && typeof data.photos === 'object' ? data.photos : {}
  for (const id of seen) {
    const photo = cleanPhoto(rawPhotos[id])
    if (photo) photos[id] = photo
  }
  if (recipes.length === 0) return { error: BACKUP_ERRORS.unreadable }
  return { recipes, photos, skipped, exportedAt: textOrNull(data.exportedAt) }
}

/*
 * Restore only ever adds: the recipes whose id isn't in the app yet. Matched
 * by id only (never title); nothing is returned to change or delete.
 */
export function planRestore(recipes, existingIds) {
  const existing = new Set(existingIds)
  return {
    toAdd: recipes.filter((r) => !existing.has(r.id)),
    alreadyThere: recipes.filter((r) => existing.has(r.id)).length,
  }
}

export const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

// "40 recipes, 38 photos; 12 not in the app yet"
export function summaryText(recipeCount, photoCount, missingCount) {
  const counts = `${plural(recipeCount, 'recipe')}, ${plural(photoCount, 'photo')}`
  return missingCount === 0 ? `${counts}; all already in the app` : `${counts}; ${missingCount} not in the app yet`
}

// 820 → "1 KB", 6_100_000 → "6.1 MB"
export function formatSize(bytes) {
  if (bytes < 1_000_000) return `${Math.max(1, Math.round(bytes / 1000))} KB`
  return `${(bytes / 1_000_000).toFixed(1)} MB`
}

// Blob ↔ base64, without FileReader (works in the browser and in tests).
export async function blobToBase64(blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  }
  return btoa(binary)
}

export function base64ToBlob(data, type) {
  const binary = atob(data)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return new Blob([bytes], { type })
}
