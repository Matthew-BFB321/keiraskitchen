import { describe, it, expect } from 'vitest'
import samples from '../data/recipes.json'
import { analyseStep, matchStepIngredients, chipLabel, sameWord, words, statedAmount } from './stepIngredients.js'

let n = 0
const ing = (item, extra = {}) => ({ id: `i${++n}`, position: n, item, quantity: 1, unit: null, note: null, group: null, ...extra })
const items = (text, list) => matchStepIngredients(text, list).map((m) => m.ingredient.item)
const hiddenItems = (text, list) => analyseStep(text, list).hidden.map((h) => `${h.ingredient.item}:${h.reason}`)

describe('matching ingredients in a step', () => {
  const mince = ing('mince', { quantity: 500, unit: 'g' })
  const soy = ing('soy sauce', { quantity: 2, unit: 'tbsp' })
  const onion = ing('onion')

  it('finds the ingredients a step mentions, in the order the step mentions them', () => {
    expect(items('Add the soy sauce and the mince into the pan', [mince, soy, onion])).toEqual(['soy sauce', 'mince'])
  })

  it('ignores case and punctuation', () => {
    expect(items('MINCE, then Soy Sauce.', [mince, soy])).toEqual(['mince', 'soy sauce'])
  })

  it('matches whole words only', () => {
    expect(items('Bring to the boil', [ing('oil')])).toEqual([])
    expect(items('Sprinkle with peanuts', [ing('pea')])).toEqual([])
    expect(items('Stir in the peas', [ing('pea')])).toEqual(['pea'])
  })

  it('allows simple plurals either way', () => {
    expect(items('Fry the onions', [onion])).toEqual(['onion'])
    expect(items('Add the tomato', [ing('tomatoes')])).toEqual(['tomatoes'])
    expect(items('Add the tomatoes', [ing('tomato')])).toEqual(['tomato'])
    expect(items('Slice the chillies', [ing('chilli')])).toEqual(['chilli'])
    expect(items('Top with a berry', [ing('berries')])).toEqual(['berries'])
  })

  it('returns nothing when no ingredient is mentioned', () => {
    expect(matchStepIngredients('Preheat the oven to 180 °C.', [mince, soy, onion])).toEqual([])
  })

  it('shows an ingredient at most once per step', () => {
    expect(items('Brown the mince, then season the mince', [mince])).toEqual(['mince'])
  })

  it('keeps decimals and fractions together as one word', () => {
    expect(words('Add 1.5 tbsp or 1,5 tbsp, then 1½ cups')).toEqual(['add', '1.5', 'tbsp', 'or', '1,5', 'tbsp', 'then', '1½', 'cups'])
  })
})

describe('last-words fallback', () => {
  it('falls back to the last two words, then the last word', () => {
    const dark = ing('dark soy sauce')
    expect(items('Add the soy sauce', [dark])).toEqual(['dark soy sauce'])
    expect(items('Add the sauce', [dark])).toEqual(['dark soy sauce'])
    expect(items('Heat the oil', [ing('olive oil')])).toEqual(['olive oil'])
  })

  it('only uses a shorter name that belongs to exactly one ingredient', () => {
    const list = [ing('soy sauce'), ing('fish sauce')]
    expect(items('Pour in the sauce', list)).toEqual([])
    expect(items('Add the fish sauce', list)).toEqual(['fish sauce'])
  })

  it('prefers the longest match', () => {
    const list = [ing('sauce'), ing('soy sauce')]
    expect(items('Add the soy sauce', list)).toEqual(['soy sauce'])
    expect(items('Add the soy sauce and the sauce', list)).toEqual(['soy sauce', 'sauce'])
  })

  it('never falls back to a name starting with "and", "of" etc.', () => {
    expect(items('Add the pepper', [ing('salt and pepper')])).toEqual(['salt and pepper'])
    expect(matchStepIngredients('stir', [ing('salt and pepper')])).toEqual([])
  })

  it('a group with the same name does not block a fallback', () => {
    const shrimp = ing('raw peeled shrimp', { group: 'Shrimp' })
    expect(items('Sear the shrimp', [shrimp, ing('paprika', { group: 'Shrimp' })])).toEqual(['raw peeled shrimp'])
    expect(items('Rinse the rice', [ing('white rice', { group: 'Rice' })])).toEqual(['white rice'])
  })
})

describe('cut/unit word fallback', () => {
  it('tries the item without a trailing cut or unit word', () => {
    expect(items('Season the chicken', [ing('chicken breast')])).toEqual(['chicken breast'])
    expect(items('Season the chicken', [ing('boneless chicken thighs')])).toEqual(['boneless chicken thighs'])
    expect(items('Add the garlic', [ing('garlic cloves')])).toEqual(['garlic cloves'])
    expect(items('Crumble over the feta', [ing('feta cheese')])).toEqual(['feta cheese'])
    expect(items('Stir in the Parmesan', [ing('Parmesan cheese')])).toEqual(['Parmesan cheese'])
    expect(matchStepIngredients('Season the chicken', [ing('chicken breast')])[0].via).toBe('strip')
  })

  it('follows the same "exactly one ingredient" rule', () => {
    const list = [ing('chicken breast'), ing('chicken thighs')]
    expect(items('Season the chicken', list)).toEqual([])
    // chicken stock doesn't claim "chicken", and its full name is longer
    const withStock = [ing('chicken breast'), ing('chicken stock')]
    expect(items('Season the chicken', withStock)).toEqual(['chicken breast'])
    expect(items('Pour in the chicken stock', withStock)).toEqual(['chicken stock'])
  })
})

describe('"X or Y" items', () => {
  it('tries each side', () => {
    const pasta = ing('spaghetti or linguine')
    expect(items('Cook the spaghetti', [pasta])).toEqual(['spaghetti or linguine'])
    expect(items('Cook the linguine', [pasta])).toEqual(['spaghetti or linguine'])
    expect(items('Add the crispy fried onions', [ing('crispy fried onions or roasted cashews')])).toEqual(['crispy fried onions or roasted cashews'])
    expect(matchStepIngredients('Cook the spaghetti', [pasta])[0].via).toBe('or')
  })

  it('combines with the cut-word fallback, and follows the uniqueness rule', () => {
    expect(items('Slice the chicken', [ing('chicken breast or boneless chicken thighs')])).toEqual(['chicken breast or boneless chicken thighs'])
    expect(items('Cook the spaghetti', [ing('spaghetti or linguine'), ing('spaghetti')])).toEqual(['spaghetti'])
  })
})

describe('amounts already written in the step', () => {
  const butterChicken = ing('butter', { quantity: 15, unit: 'g', group: 'Chicken' })
  const butterSauce = ing('butter', { quantity: 30, unit: 'g', group: 'Alfredo Sauce' })

  it('reads the amount right before an ingredient', () => {
    const at = (text, word) => statedAmount(words(text), words(text).indexOf(word))
    expect(at('Heat 15 g butter', 'butter')).toEqual({ value: 15, unit: 'g' })
    expect(at('Reserve 200 ml of pasta water', 'pasta')).toEqual({ value: 200, unit: 'ml' })
    expect(at('Add 2–3 tablespoons of pasta water', 'pasta')).toEqual({ value: 3, unit: 'tbsp' })
    expect(at('Whisk 1.5 tbsp soy', 'soy')).toEqual({ value: 1.5, unit: 'tbsp' })
    expect(at('Crack in two eggs', 'eggs')).toEqual({ value: 2, unit: null })
    expect(at('Stir through half the spring onions', 'spring')).toEqual({ relative: true })
    expect(at('Cook for 10 minutes, then add the garlic', 'garlic')).toBeNull()
  })

  it('a stated amount picks the matching one of two same-named ingredients', () => {
    const list = [butterChicken, butterSauce]
    const [m] = matchStepIngredients('Heat the olive oil and 15 g butter', list)
    expect(matchStepIngredients('Heat the olive oil and 15 g butter', list)).toHaveLength(1)
    expect(chipLabel(m.ingredient, 2, 2, m)).toBe('15 g butter (Chicken)')
    expect(items('Add 30 g butter to the same pan', list)).toEqual(['butter'])
    expect(matchStepIngredients('Add 30 g butter', list)[0].ingredient.id).toBe(butterSauce.id)
    expect(items('Add the butter', list)).toEqual(['butter', 'butter']) // no amount: both, as before
  })

  it('keeps the chip when the amount equals the whole ingredient (it scales, the text does not)', () => {
    expect(items('Reserve 200 ml of pasta water', [ing('pasta water', { quantity: 200, unit: 'ml' })])).toEqual(['pasta water'])
    expect(items('Mix with 1 tablespoon of cold water', [ing('cold water', { quantity: 1, unit: 'tbsp' })])).toEqual(['cold water'])
    expect(items('Brown 0.5 kg mince', [ing('mince', { quantity: 500, unit: 'g' })])).toEqual(['mince'])
    expect(items('Whisk 2 eggs', [ing('eggs', { quantity: 2 })])).toEqual(['eggs'])
  })

  it('hides the chip when the step states a different amount', () => {
    const water = ing('reserved pasta water', { quantity: 100, unit: 'ml' })
    expect(items('Reserve about 150 ml of pasta water', [water])).toEqual([])
    expect(hiddenItems('Reserve about 150 ml of pasta water', [water])).toEqual(['reserved pasta water:amount'])
    expect(items('Add 2–3 tablespoons of reserved pasta water', [water])).toEqual([])
    expect(items('Heat 25 g butter', [butterChicken, butterSauce])).toEqual([])
    const onions = ing('spring onions', { quantity: 2 })
    expect(items('Stir through half the spring onions', [onions])).toEqual([])
    expect(items('Add 1 tsp salt', [ing('salt', { quantity: null })])).toEqual([])
  })
})

describe('"remaining" / "rest of" with no amount', () => {
  const onions = ing('spring onions', { quantity: 2 })
  const sesame = ing('sesame seeds', { quantity: 1, unit: 'tsp' })
  const dressing = ing('creamy dressing', { quantity: 60, unit: 'ml' })

  it('hides the chip when "remaining" or "rest of" is within 2 words before', () => {
    expect(items('Finish with the remaining spring onions', [onions])).toEqual([])
    expect(hiddenItems('Finish with the remaining spring onions', [onions])).toEqual(['spring onions:remaining'])
    expect(items('Top with the remaining fresh spring onions', [ing('fresh spring onions')])).toEqual([])
    expect(items('Drizzle with the rest of the dressing', [dressing])).toEqual([])
    expect(items('Drizzle with the rest of dressing', [dressing])).toEqual([])
  })

  it('leaves ingredients further away alone', () => {
    expect(items('Serve with the remaining spring onions and the sesame seeds', [onions, sesame])).toEqual(['sesame seeds'])
  })
})

describe('the same item twice (e.g. garlic in the sauce and the main list)', () => {
  it('shows a chip for each, with the group name added', () => {
    const main = ing('garlic', { quantity: 3, unit: 'clove' })
    const sauce = ing('garlic', { quantity: 2, unit: 'clove', group: 'Sauce' })
    const matches = matchStepIngredients('Add the garlic', [main, sauce])
    expect(matches.map((m) => m.ingredient.id)).toEqual([main.id, sauce.id])
    expect(matches.map((m) => chipLabel(m.ingredient, 4, 4, m))).toEqual(['3 cloves garlic', '2 cloves garlic (Sauce)'])
  })

  it('adds no group name when the item is only there once', () => {
    const [m] = matchStepIngredients('Add the honey', [ing('honey', { quantity: 2, unit: 'tbsp', group: 'Sauce' })])
    expect(chipLabel(m.ingredient, 4, 4, m)).toBe('2 tbsp honey')
  })
})

describe('chip labels', () => {
  it('scales and formats exactly like the Recipe screen', () => {
    const mince = ing('mince', { quantity: 500, unit: 'g' })
    expect(chipLabel(mince, 4, 4)).toBe('500 g mince')
    expect(chipLabel(mince, 4, 8)).toBe('1000 g mince')
    expect(chipLabel(ing('garlic', { quantity: 1, unit: 'clove' }), 2, 4)).toBe('2 cloves garlic')
    expect(chipLabel(ing('soy sauce', { quantity: 1, unit: 'tbsp' }), 4, 2)).toBe('½ tbsp soy sauce')
    expect(chipLabel(ing('eggs', { quantity: 3 }), 6, 12)).toBe('6 eggs')
  })

  it('shows a missing quantity as the item with its note, or "to taste"', () => {
    expect(chipLabel(ing('salt', { quantity: null }), 4, 8)).toBe('salt, to taste')
    expect(chipLabel(ing('coriander', { quantity: null, note: 'to garnish' }), 4, 8)).toBe('coriander, to garnish')
  })
})

describe('sample recipes', () => {
  it('only ever match real ingredients of the same recipe', () => {
    for (const r of samples.recipes) {
      const ids = new Set(r.ingredients.map((i) => i.id))
      for (const s of r.steps) for (const m of matchStepIngredients(s.text, r.ingredients)) expect(ids.has(m.ingredient.id)).toBe(true)
    }
  })

  it('the word helper treats plurals as the same word', () => {
    expect(sameWord('onion', 'onions')).toBe(true)
    expect(sameWord('onion', 'onionss')).toBe(false)
  })
})
