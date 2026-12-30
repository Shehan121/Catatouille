export const categoryCatalog = [
  { name: 'Produce', icon: 'leaf' },
  { name: 'Dairy', icon: 'milk' },
  { name: 'Meat', icon: 'beef' },
  { name: 'Seafood', icon: 'fish' },
  { name: 'Bakery', icon: 'croissant' },
  { name: 'Pantry', icon: 'package' },
  { name: 'Other', icon: 'utensils' },
] as const

export type CategoryEntry = (typeof categoryCatalog)[number]
export type PantryCategory = CategoryEntry['name']
export type CategoryIconName = CategoryEntry['icon']

export const categoryNames = categoryCatalog.map((entry) => entry.name) as [
  PantryCategory,
  ...PantryCategory[],
]

const categoryByLowerName = new Map<string, CategoryEntry>(
  categoryCatalog.map((entry) => [entry.name.toLowerCase(), entry]),
)

const freeTextCategoryAliases: Record<string, PantryCategory> = {
  produce: 'Produce',
  'fresh produce': 'Produce',
  vegetable: 'Produce',
  vegetables: 'Produce',
  veggie: 'Produce',
  veggies: 'Produce',
  fruit: 'Produce',
  fruits: 'Produce',
  greens: 'Produce',
  herb: 'Produce',
  herbs: 'Produce',
  dairy: 'Dairy',
  'dairy products': 'Dairy',
  milk: 'Dairy',
  cheese: 'Dairy',
  yogurt: 'Dairy',
  yoghurt: 'Dairy',
  egg: 'Dairy',
  eggs: 'Dairy',
  'eggs & dairy': 'Dairy',
  meat: 'Meat',
  meats: 'Meat',
  poultry: 'Meat',
  chicken: 'Meat',
  beef: 'Meat',
  pork: 'Meat',
  lamb: 'Meat',
  seafood: 'Seafood',
  fish: 'Seafood',
  shellfish: 'Seafood',
  'fish & seafood': 'Seafood',
  bakery: 'Bakery',
  bread: 'Bakery',
  breads: 'Bakery',
  'baked goods': 'Bakery',
  pastry: 'Bakery',
  pastries: 'Bakery',
  pantry: 'Pantry',
  'pantry staples': 'Pantry',
  'dry goods': 'Pantry',
  canned: 'Pantry',
  'canned goods': 'Pantry',
  grains: 'Pantry',
  condiments: 'Pantry',
  spices: 'Pantry',
  staples: 'Pantry',
  other: 'Other',
  misc: 'Other',
  miscellaneous: 'Other',
  general: 'Other',
}

export function isPantryCategory(value: string): value is PantryCategory {
  return categoryCatalog.some((entry) => entry.name === value)
}

export function getCategoryEntry(category: string): CategoryEntry {
  const exact = categoryByLowerName.get(category.trim().toLowerCase())
  if (exact) return exact
  return categoryCatalog[categoryCatalog.length - 1]
}

export function normalizeCategoryValue(rawCategory: string): {
  category: PantryCategory
  mapped: boolean
} {
  const cleaned = rawCategory.trim().toLowerCase().replace(/\s+/g, ' ')
  const exact = categoryByLowerName.get(cleaned)
  if (exact) return { category: exact.name, mapped: true }

  const alias = freeTextCategoryAliases[cleaned]
  if (alias) return { category: alias, mapped: true }

  return { category: 'Other', mapped: false }
}
