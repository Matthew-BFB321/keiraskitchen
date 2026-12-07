/*
 * The servings Keira last chose for each recipe, remembered on this phone
 * only (localStorage), keyed by recipe id. Never written into the recipe or
 * Supabase. Only differences from the recipe's own servings are kept: choosing
 * the original number (e.g. Reset) forgets the entry.
 *
 * If storage is blocked or holds junk, nothing is remembered; it never throws.
 */

const KEY = 'keiraskitchen.servings.v1'

const valid = (n) => Number.isInteger(n) && n >= 1

function readAll() {
  try {
    const stored = JSON.parse(localStorage.getItem(KEY))
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? stored : {}
  } catch {
    return {}
  }
}

function writeAll(all) {
  try {
    if (Object.keys(all).length === 0) localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, JSON.stringify(all))
  } catch {
    // storage full or blocked: servings just aren't remembered
  }
}

// The remembered servings for this recipe, or null.
export function getChosenServings(recipeId) {
  const n = readAll()[recipeId]
  return valid(n) ? n : null
}

// Remembers n for this recipe; choosing the recipe's own servings forgets it.
export function rememberServings(recipeId, n, original) {
  if (!valid(n) || n === original) {
    forgetServings(recipeId)
    return
  }
  writeAll({ ...readAll(), [recipeId]: n })
}

export function forgetServings(recipeId) {
  const all = readAll()
  if (!(recipeId in all)) return
  delete all[recipeId]
  writeAll(all)
}

// Logging out: forget every recipe's servings on this phone.
export function clearServingsMemory() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    // nothing to remove
  }
}
