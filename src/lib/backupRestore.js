import { getAllRecipes, getRecipe, addRecipe, settled, canWrite, getCurrentUserId, OFFLINE } from './recipeStore.js'
import { photoPath, photoRef, isExternalPhoto } from './photoPaths.js'
import { uploadPhotoFile } from './photoStorage.js'
import { planRestore, base64ToBlob } from './backup.js'

/*
 * Adds the backup's recipes that aren't in the app yet, one at a time
 * (onProgress(n, total)). Never updates or deletes anything: it only calls
 * addRecipe, for ids that are still missing right before each add.
 * A recipe's photo is uploaded first into this user's folder; if that fails
 * the recipe is still added, without a photo. Stops at the first recipe that
 * can't be saved (the rest would fail too); restoring again adds what's left.
 * → { added, photos, photoFailures, notSaved } or { error }
 */
export async function restoreMissing(backup, { onProgress } = {}) {
  if (!canWrite()) return { error: OFFLINE }
  const userId = getCurrentUserId()
  const { toAdd } = planRestore(
    backup.recipes,
    getAllRecipes().map((r) => r.id),
  )
  const result = { added: 0, photos: 0, photoFailures: 0, notSaved: 0 }

  for (let i = 0; i < toAdd.length; i++) {
    const recipe = toAdd[i]
    onProgress?.(i + 1, toAdd.length)
    if (getRecipe(recipe.id)) continue // appeared meanwhile: leave it alone

    // A stored photo's old path belonged to the old upload; only the embedded
    // file counts. An external link is kept as it is.
    let photoUrl = isExternalPhoto(recipe.photoUrl) ? recipe.photoUrl : null
    const photo = backup.photos[recipe.id]
    if (photo) {
      try {
        const path = photoPath(userId, recipe.id, photo.type)
        await uploadPhotoFile(path, base64ToBlob(photo.data, photo.type), photo.type)
        photoUrl = photoRef(path)
        result.photos++
      } catch {
        result.photoFailures++
      }
    }

    const saved = addRecipe({ ...recipe, photoUrl }) && (await settled(recipe.id))
    if (!saved) {
      if (photoUrl && !isExternalPhoto(photoUrl)) result.photos-- // its recipe isn't there
      result.notSaved = toAdd.length - i
      break
    }
    result.added++
  }
  return result
}
