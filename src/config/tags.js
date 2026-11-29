// The single source of recipe tags, in display order (list v2). Recipes
// store the id; screens show the label. Changing tags in the app is on the
// backlog. Definitions are in docs/recipe-format.md.
export const TAGS = [
  { id: 'quick', label: 'Quick' },
  { id: 'spicy', label: 'Spicy' },
  { id: 'creamy', label: 'Creamy' },
  { id: 'protein', label: 'Protein' },
  { id: 'asian', label: 'Asian' },
  { id: 'pasta', label: 'Pasta' },
  { id: 'noodles', label: 'Noodles' },
  { id: 'rice-bowls', label: 'Rice bowls' },
  { id: 'chicken', label: 'Chicken' },
  { id: 'beef', label: 'Beef' },
  { id: 'seafood', label: 'Seafood' },
  { id: 'soup', label: 'Soups' },
  { id: 'salad', label: 'Salads' },
  { id: 'burgers', label: 'Burgers' },
  { id: 'snacks', label: 'Snacks' },
  { id: 'baking', label: 'Baking' },
  { id: 'vegetarian', label: 'Vegetarian' },
]

export const MAX_TAGS = 5

export function findTag(id) {
  return TAGS.find((t) => t.id === id) ?? null
}
