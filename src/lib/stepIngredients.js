import { formatAmount, scaleQuantity } from './quantities.js'

/*
 * Which ingredients a step mentions, worked out at display time from the
 * step text and the ingredient list (the recipe format doesn't change).
 *
 * Names: an ingredient matches when its item name appears in the step:
 * whole words, any case, simple plurals (onion/onions, tomato/tomatoes,
 * chilli/chillies). Shorter fallback names are also tried, each only when
 * it belongs to exactly one item in the recipe:
 *   - the last two words, then the last word ("dark soy sauce" → "soy
 *     sauce" → "sauce")
 *   - without a trailing cut or unit word ("chicken breast" → "chicken",
 *     "garlic cloves" → "garlic", "feta cheese" → "feta")
 *   - each side of "X or Y" ("spaghetti or linguine" → "spaghetti", "linguine")
 * Longer matches win; each item shows at most once per step. Two ingredients
 * with the same item (butter for the chicken and for the sauce) both show.
 *
 * Amounts already in the step: when the step gives a number right before the
 * ingredient ("Heat 15 g butter"), it's compared with the ingredient's amount
 * at the recipe's own servings. Same amount: the chip stays (it also scales,
 * the text doesn't). It picks one of two same-named ingredients: only that
 * one shows. Different ("Reserve 150 ml of pasta water" for 100 ml, "half
 * the spring onions"): the chip is hidden and the step text wins. "the
 * remaining …" / "the rest of …" with no number also hides the chip, since
 * the full amount would be wrong.
 */

// A fallback name never starts with one of these ("salt and pepper" ↛ "and pepper").
const JOINERS = new Set(['and', 'or', 'of', 'with', 'in', 'to', 'for', 'a', 'the'])
// Trailing words that name a cut or a unit rather than the ingredient itself.
const CUT_WORDS = ['clove', 'slice', 'can', 'tin', 'breast', 'thigh', 'fillet', 'sprig', 'stalk', 'cheese']

// Words of a text, lower case. Numbers keep their decimals and fractions ("1.5", "1½").
export function words(text) {
  return String(text ?? '').toLowerCase().match(/\d+(?:[.,]\d+)?[½¼¾⅓⅔]?|[\p{L}\p{N}]+/gu) ?? []
}

function forms(word) {
  const out = new Set([word, `${word}s`, `${word}es`])
  if (word.endsWith('y')) out.add(`${word.slice(0, -1)}ies`)
  return out
}

// Same word, allowing a simple plural either way.
export function sameWord(a, b) {
  return a === b || forms(a).has(b) || forms(b).has(a)
}

const samePhrase = (a, b) => a.length === b.length && a.every((w, i) => sameWord(w, b[i]))
const isCutWord = (w) => CUT_WORDS.some((c) => sameWord(c, w))

/*
 * Every fallback name of an item (its full name not included), each with how
 * it was made: 'tail' (last words), 'strip' (cut/unit word removed) or 'or'
 * (one side of "X or Y").
 */
function fallbackNames(full) {
  const out = []
  const add = (phrase, via) => {
    if (phrase.length === 0 || JOINERS.has(phrase[0]) || samePhrase(phrase, full)) return
    if (!out.some((n) => samePhrase(n.phrase, phrase))) out.push({ phrase, via })
  }
  const bases = [{ base: full, via: 'tail' }]
  if (full.includes('or')) {
    const parts = full.join(' ').split(/\bor\b/).map((p) => p.trim().split(' ').filter(Boolean)).filter((p) => p.length)
    if (parts.length > 1) for (const part of parts) bases.push({ base: part, via: 'or' })
  }
  for (const { base, via } of bases) {
    const variants = [{ v: base, via }]
    if (base.length > 1 && isCutWord(base[base.length - 1])) variants.push({ v: base.slice(0, -1), via: via === 'or' ? 'or' : 'strip' })
    for (const { v, via: how } of variants) {
      add(v, how)
      if (v.length >= 3) add(v.slice(-2), how)
      if (v.length >= 2) add(v.slice(-1), how)
    }
  }
  return out
}

function occurrences(tokens, phrase) {
  const found = []
  for (let i = 0; i + phrase.length <= tokens.length; i++) {
    if (samePhrase(tokens.slice(i, i + phrase.length), phrase)) found.push(i)
  }
  return found
}

// --- Amounts written in the step ------------------------------------------

const UNIT_ALIASES = {
  g: 'g', gram: 'g', grams: 'g', kg: 'kg', kilogram: 'kg', kilograms: 'kg',
  ml: 'ml', millilitre: 'ml', millilitres: 'ml', milliliter: 'ml', milliliters: 'ml',
  l: 'l', litre: 'l', litres: 'l', liter: 'l', liters: 'l',
  tsp: 'tsp', teaspoon: 'tsp', teaspoons: 'tsp', tbsp: 'tbsp', tablespoon: 'tbsp', tablespoons: 'tbsp',
  cup: 'cup', cups: 'cup', clove: 'clove', cloves: 'clove', can: 'can', cans: 'can',
  slice: 'slice', slices: 'slice', pinch: 'pinch', pinches: 'pinch', bunch: 'bunch', bunches: 'bunch',
}
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }
const RELATIVE = new Set(['half', 'quarter', 'third'])
const FRACTIONS = { '½': 0.5, '¼': 0.25, '¾': 0.75, '⅓': 1 / 3, '⅔': 2 / 3 }
const AMOUNT_FILLER = new Set(['of', 'the'])

function parseNumber(token) {
  if (NUMBER_WORDS[token] != null) return NUMBER_WORDS[token]
  const m = token.match(/^(\d+(?:[.,]\d+)?)?([½¼¾⅓⅔])?$/)
  if (!m || (!m[1] && !m[2])) return null
  return (m[1] ? Number(m[1].replace(',', '.')) : 0) + (m[2] ? FRACTIONS[m[2]] : 0)
}

/*
 * An amount written right before word `start`: "15 g butter", "200 ml of
 * pasta water", "2 eggs", "half the spring onions". → { value, unit } or
 * { relative: true } or null. For a range ("2–3 tablespoons") it's the
 * number nearest the ingredient.
 */
export function statedAmount(tokens, start) {
  let i = start - 1
  while (i >= 0 && AMOUNT_FILLER.has(tokens[i])) i--
  let unit = null
  if (i >= 0 && UNIT_ALIASES[tokens[i]]) {
    unit = UNIT_ALIASES[tokens[i]]
    i--
    while (i >= 0 && AMOUNT_FILLER.has(tokens[i])) i--
  }
  if (i < 0) return null
  if (RELATIVE.has(tokens[i])) return { relative: true }
  const value = parseNumber(tokens[i])
  return value == null ? null : { value, unit }
}

const inBase = (value, unit) => (unit === 'kg' ? [value * 1000, 'g'] : unit === 'l' ? [value * 1000, 'ml'] : [value, unit ?? null])

// Does the written amount equal the ingredient's own (recipe-servings) amount?
function sameAmount(stated, ingredient) {
  if (stated.relative || ingredient.quantity == null) return false
  const [a, ua] = inBase(stated.value, stated.unit)
  const [b, ub] = inBase(ingredient.quantity, ingredient.unit)
  return ua === ub && Math.abs(a - b) < 1e-6
}

// "the remaining spring onions", "the rest of the dressing": within 2 words before.
function remainingBefore(tokens, start) {
  for (let gap = 1; gap <= 2; gap++) {
    const i = start - gap
    if (tokens[i] === 'remaining') return true
    if (tokens[i] === 'of' && tokens[i - 1] === 'rest') return true
  }
  return false
}

// --- Matching ---------------------------------------------------------------

/*
 * → { matches, hidden }
 * matches: [{ ingredient, start, end, duplicate, via, stated }] in step order
 *   (same-named ingredients keep list order). via: 'full' | 'tail' | 'strip'
 *   | 'or'. stated: the amount written in the step, if any.
 * hidden: [{ ingredient, start, end, reason, stated }] chips held back:
 *   reason 'amount' (the step states a different amount) or 'remaining'.
 */
export function analyseStep(text, ingredients) {
  const tokens = words(text)

  const items = new Map() // key → { full, fallbacks, ingredients }
  for (const ing of [...ingredients].sort((a, b) => a.position - b.position)) {
    const full = words(ing.item)
    if (!full.length) continue
    const key = full.join(' ')
    if (!items.has(key)) items.set(key, { full, fallbacks: fallbackNames(full), ingredients: [] })
    items.get(key).ingredients.push(ing)
  }
  const nameSets = [...items.values()].map((it) => [it.full, ...it.fallbacks.map((f) => f.phrase)])
  const owners = (phrase) => nameSets.filter((names) => names.some((n) => samePhrase(n, phrase))).length

  const hits = []
  for (const [key, item] of items) {
    const names = [{ phrase: item.full, via: 'full' }, ...item.fallbacks.filter((f) => owners(f.phrase) === 1)]
    for (const { phrase, via } of names) {
      for (const start of occurrences(tokens, phrase)) hits.push({ key, start, end: start + phrase.length, via })
    }
  }
  // Longest first, then earliest; each item once; no word used twice.
  hits.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)
  const claimed = new Set()
  const usedKeys = new Set()
  const accepted = []
  for (const hit of hits) {
    if (usedKeys.has(hit.key)) continue
    let free = true
    for (let i = hit.start; i < hit.end; i++) if (claimed.has(i)) free = false
    if (!free) continue
    for (let i = hit.start; i < hit.end; i++) claimed.add(i)
    usedKeys.add(hit.key)
    accepted.push(hit)
  }
  accepted.sort((a, b) => a.start - b.start)

  const matches = []
  const hidden = []
  for (const hit of accepted) {
    const same = items.get(hit.key).ingredients
    const stated = statedAmount(tokens, hit.start) ?? undefined
    const at = { start: hit.start, end: hit.end }
    let keep = same
    let reason = null
    if (stated) {
      keep = same.filter((ing) => sameAmount(stated, ing))
      reason = 'amount'
    } else if (remainingBefore(tokens, hit.start)) {
      keep = []
      reason = 'remaining'
    }
    for (const ingredient of same) {
      if (keep.includes(ingredient)) matches.push({ ingredient, ...at, duplicate: same.length > 1, via: hit.via, stated })
      else hidden.push({ ingredient, ...at, reason, stated })
    }
  }
  return { matches, hidden }
}

export function matchStepIngredients(text, ingredients) {
  return analyseStep(text, ingredients).matches
}

/*
 * "1000 g mince" at the current servings, formatted exactly like the Recipe
 * screen. No quantity: "salt, to taste" or the item with its note. With
 * duplicate: the group is added, "2 cloves garlic (Sauce)".
 */
export function chipLabel(ingredient, recipeServings, servings, { duplicate = false } = {}) {
  const amount = formatAmount(scaleQuantity(ingredient.quantity, recipeServings, servings), ingredient.unit)
  const base = amount != null ? `${amount} ${ingredient.item}` : `${ingredient.item}, ${ingredient.note || 'to taste'}`
  return duplicate && ingredient.group ? `${base} (${ingredient.group})` : base
}
