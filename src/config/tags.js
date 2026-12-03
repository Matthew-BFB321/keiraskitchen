// The single source of recipe tags, in display order (list v2). Recipes
// store the id; screens show the label. Changing tags in the app is on the
// backlog. Definitions are in docs/recipe-format.md.
// colour: the chip's fill when not selected (butter, blush, sage or surface,
// mapped to --color-tag-* in src/theme.css). Display only, never stored.
export const TAGS = [
  { id: 'quick', label: 'Quick', colour: 'butter' },
  { id: 'spicy', label: 'Spicy', colour: 'blush' },
  { id: 'creamy', label: 'Creamy', colour: 'surface' },
  { id: 'protein', label: 'Protein', colour: 'sage' },
  { id: 'asian', label: 'Asian', colour: 'butter' },
  { id: 'pasta', label: 'Pasta', colour: 'butter' },
  { id: 'noodles', label: 'Noodles', colour: 'sage' },
  { id: 'rice-bowls', label: 'Rice bowls', colour: 'blush' },
  { id: 'chicken', label: 'Chicken', colour: 'sage' },
  { id: 'beef', label: 'Beef', colour: 'blush' },
  { id: 'seafood', label: 'Seafood', colour: 'surface' },
  { id: 'soup', label: 'Soups', colour: 'butter' },
  { id: 'salad', label: 'Salads', colour: 'sage' },
  { id: 'burgers', label: 'Burgers', colour: 'blush' },
  { id: 'snacks', label: 'Snacks', colour: 'surface' },
  { id: 'baking', label: 'Baking', colour: 'butter' },
  { id: 'vegetarian', label: 'Vegetarian', colour: 'sage' },
]

export const MAX_TAGS = 5

export function findTag(id) {
  return TAGS.find((t) => t.id === id) ?? null
}

// The chip class for a tag's colour, e.g. "chip--butter".
export function tagChipClass(tag) {
  return `chip--${tag?.colour ?? 'surface'}`
}
