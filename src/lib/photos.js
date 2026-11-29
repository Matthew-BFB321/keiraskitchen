import { getRecipe, updateRecipe, canWrite, getCurrentUserId, settled, OFFLINE } from './recipeStore.js'
import { photoPath, photoRef, parsePhotoRef } from './photoPaths.js'
import { uploadPhotoFile, removePhotoFile } from './photoStorage.js'
import { resizePhoto } from './imageResize.js'
import { showToast } from './toast.js'

// Adding, changing and removing a recipe's photo. Each returns true if it worked.

export const UPLOAD_FAILED = "Couldn't upload the photo. Check your connection and try again."
export const UNREADABLE = "Couldn't read that photo. Try a different one."

// Resize → upload → point the recipe at the new file. The old file (if it
// had a different name, e.g. .jpg → .webp) is removed once that's saved.
export async function savePhoto(recipeId, file) {
  if (!canWrite()) {
    showToast(OFFLINE)
    return false
  }
  let resized
  try {
    resized = await resizePhoto(file)
  } catch {
    showToast(UNREADABLE)
    return false
  }
  const path = photoPath(getCurrentUserId(), recipeId, resized.type)
  try {
    await uploadPhotoFile(path, resized.blob, resized.type)
  } catch {
    showToast(UPLOAD_FAILED)
    return false
  }
  // A brand-new recipe may still be saving; its row must exist first.
  if (!(await settled(recipeId))) return false
  const recipe = getRecipe(recipeId)
  if (!recipe) return false
  const old = parsePhotoRef(recipe.photoUrl)
  return updateRecipe(
    { ...recipe, photoUrl: photoRef(path) },
    { afterSave: () => old && old.path !== path && removePhotoFile(old.path) },
  )
}

// Clears the recipe's photo; the file is deleted once that's saved.
export async function removePhoto(recipeId) {
  if (!(await settled(recipeId))) return false
  const recipe = getRecipe(recipeId)
  if (!recipe?.photoUrl) return true
  const old = parsePhotoRef(recipe.photoUrl)
  return updateRecipe({ ...recipe, photoUrl: null }, { afterSave: () => old && removePhotoFile(old.path) })
}
