import { getAllRecipes, canWrite } from './recipeStore.js'
import { parsePhotoRef } from './photoPaths.js'
import { downloadPhotoFile } from './photoStorage.js'
import { buildBackup, backupFileName, blobToBase64 } from './backup.js'

export const EXPORT_OFFLINE = 'Connect to the internet to back up your photos.'
const AT_ONCE = 4 // photos fetched at the same time

// The file's type comes from its name (.jpg or .webp), the same rule as uploads.
const typeOfPath = (path) => (path.endsWith('.jpg') ? 'image/jpeg' : 'image/webp')

/*
 * Gathers every recipe and downloads each stored photo (onProgress(done,
 * total) as they arrive). Photos that fail are counted, not fatal. External
 * photo links stay links. Returns { json, fileName, recipeCount, photoCount,
 * photoFailures } or { error }.
 */
export async function prepareBackup({ onProgress, now = new Date() } = {}) {
  if (!canWrite()) return { error: EXPORT_OFFLINE }
  const recipes = getAllRecipes()
  const withPhoto = recipes.filter((r) => parsePhotoRef(r.photoUrl))
  const photos = {}
  let done = 0
  let failed = 0
  onProgress?.(0, withPhoto.length)

  const queue = [...withPhoto]
  async function worker() {
    while (queue.length) {
      const recipe = queue.shift()
      const { path } = parsePhotoRef(recipe.photoUrl)
      try {
        const blob = await downloadPhotoFile(path)
        photos[recipe.id] = { type: typeOfPath(path), data: await blobToBase64(blob) }
      } catch {
        failed++
      }
      done++
      onProgress?.(done, withPhoto.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(AT_ONCE, withPhoto.length) }, worker))

  const backup = buildBackup(recipes, photos, now)
  return {
    json: JSON.stringify(backup),
    fileName: backupFileName(now),
    recipeCount: backup.recipeCount,
    photoCount: backup.photoCount,
    photoFailures: failed,
  }
}

const isAppleTouch = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)

/*
 * Must run straight from a tap. iPhone/iPad: the share sheet, where "Save to
 * Files" keeps it (downloads inside a home-screen app are unreliable there).
 * Elsewhere: a normal download. → 'shared' | 'downloaded' | 'cancelled'
 */
export async function saveBackupFile(json, fileName) {
  const file = new File([json], fileName, { type: 'application/json' })
  if (isAppleTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      return 'shared'
    } catch (error) {
      if (error?.name === 'AbortError') return 'cancelled'
      // sharing not allowed: fall back to a download
    }
  }
  const url = URL.createObjectURL(file)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
  return 'downloaded'
}
