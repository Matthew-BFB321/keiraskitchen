// Dev only (not part of the app): runs the cook-mode ingredient matcher over
// a real backup and reports how well it does.
//   node scripts/match-report.mjs [local-data/backup.json]
// Prints a summary and writes the full listing (every step and its chips)
// to local-data/match-report.txt. local-data/ is git-ignored: never commit it.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { readBackup } from '../src/lib/backup.js'
import { analyseStep, chipLabel, words } from '../src/lib/stepIngredients.js'

const input = resolve(process.argv[2] ?? 'local-data/backup.json')
const outFile = resolve('local-data/match-report.txt')
const backup = readBackup(readFileSync(input, 'utf8'))
if (backup.error) {
  console.error(`Couldn't read ${input}: ${backup.error}`)
  process.exit(1)
}

const SPLIT_WORDS = ['half', 'remaining', 'rest of', 'some of', 'divided']
const NEAR = 4 // words either side of a matched ingredient
const VIA = { strip: 'cut/unit word removed', or: '"or" split' }

const perRecipe = []
const unmatched = []
const splits = []
const duplicates = []
const newFallbacks = []
const stated = []
const hiddenChips = []
const listing = []
let ingredientTotal = 0

const label = (recipe, m) => chipLabel(m.ingredient, recipe.servings, recipe.servings, m)
const amountText = (s) => (s.relative ? 'a share ("half" etc.)' : `${s.value}${s.unit ? ' ' + s.unit : ''}`)

for (const recipe of [...backup.recipes].sort((a, b) => a.title.localeCompare(b.title))) {
  const steps = [...recipe.steps].sort((a, b) => a.position - b.position)
  const seenIds = new Set()
  let stepsWithChips = 0
  listing.push(`\n=== ${recipe.title} (serves ${recipe.servings}) ===`)

  for (const step of steps) {
    const { matches, hidden } = analyseStep(step.text, recipe.ingredients)
    const where = `${recipe.title} · step ${step.position}`
    if (matches.length) stepsWithChips++
    matches.forEach((m) => seenIds.add(m.ingredient.id))
    hidden.forEach((h) => seenIds.add(h.ingredient.id))

    listing.push(`\n${step.position}. ${step.text}`)
    listing.push(matches.length ? `   chips: ${matches.map((m) => `[${label(recipe, m)}]`).join(' ')}` : '   chips: (none)')
    for (const h of hidden) {
      const why = h.reason === 'amount' ? `step states ${amountText(h.stated)}` : '"remaining"/"rest of"'
      listing.push(`   hidden: [${label(recipe, { ...h, duplicate: false })}] (${why})`)
      hiddenChips.push(`${where} · [${label(recipe, { ...h, duplicate: false })}]${h.ingredient.group ? ` (${h.ingredient.group})` : ''} hidden: ${why}\n      ${step.text}`)
    }

    for (const m of matches) {
      const phrase = words(step.text).slice(m.start, m.end).join(' ')
      if (VIA[m.via]) newFallbacks.push(`${where} · "${phrase}" → [${label(recipe, m)}] (${VIA[m.via]})\n      ${step.text}`)
      if (m.stated) stated.push(`${where} · step states ${amountText(m.stated)} → kept [${label(recipe, m)}]`)
    }

    // Split-ingredient wording near a matched ingredient (still shown)
    const tokens = words(step.text)
    for (const phrase of SPLIT_WORDS) {
      const pw = phrase.split(' ')
      for (let i = 0; i + pw.length <= tokens.length; i++) {
        if (!pw.every((w, k) => tokens[i + k] === w)) continue
        const near = matches.filter((m) => m.start <= i + pw.length - 1 + NEAR && m.end - 1 >= i - NEAR)
        if (near.length) splits.push(`${where} · "${phrase}" near ${near.map((m) => m.ingredient.item).join(', ')}\n      ${step.text}`)
      }
    }
    const dupes = matches.filter((m) => m.duplicate)
    if (dupes.length) duplicates.push(`${where}: ${dupes.map((m) => label(recipe, m)).join(', ')}`)
  }

  ingredientTotal += recipe.ingredients.length
  for (const ing of [...recipe.ingredients].sort((a, b) => a.position - b.position)) {
    if (!seenIds.has(ing.id)) unmatched.push(`${recipe.title} → ${ing.item}${ing.group ? ` (${ing.group})` : ''}`)
  }
  perRecipe.push(`${String(stepsWithChips).padStart(2)}/${String(steps.length).padEnd(2)} ${recipe.title}`)
}

const pct = ingredientTotal ? ((unmatched.length / ingredientTotal) * 100).toFixed(1) : '0'
const section = (title, lines) => ['', `${title}: ${lines.length}`, ...lines.map((l) => '   ' + l)]
const summary = [
  `Matcher report for ${backup.recipes.length} recipes (${input})`,
  '',
  '1. Steps with chips / total steps',
  ...perRecipe.map((l) => '   ' + l),
  '',
  `2. Ingredients that never matched a step: ${unmatched.length} of ${ingredientTotal} (${pct}%)`,
  ...unmatched.map((l) => '   ' + l),
  ...section('3. Split-ingredient wording near a chip that is still shown', splits),
  ...section('4. Duplicate items shown with their group', duplicates),
  ...section('5. Chips from the new fallbacks (cut/unit word removed, "or" split)', newFallbacks),
  ...section('6. Chips kept although the step states an amount (equal, or picks a duplicate)', stated),
  ...section('7. Chips hidden (step states a different amount, or "remaining"/"rest of")', hiddenChips),
].join('\n')

console.log(summary)
mkdirSync(dirname(outFile), { recursive: true })
writeFileSync(outFile, summary + '\n\n----- Full listing -----' + listing.join('\n') + '\n')
console.log(`\nFull listing: ${outFile}`)
