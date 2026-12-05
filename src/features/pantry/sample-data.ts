import type { PantryItem, Recipe } from '../../types'

export const pantryItems: PantryItem[] = [
  { id: 'spinach', name: 'Baby spinach', amount: '1 bag', emoji: '🥬', daysUntilExpiry: 0, category: 'Produce' },
  { id: 'avocado', name: 'Avocados', amount: '2 pieces', emoji: '🥑', daysUntilExpiry: 1, category: 'Produce' },
  { id: 'yogurt', name: 'Greek yogurt', amount: '300 g', emoji: '🥣', daysUntilExpiry: 2, category: 'Dairy' },
  { id: 'tomatoes', name: 'Cherry tomatoes', amount: '1 punnet', emoji: '🍅', daysUntilExpiry: 4, category: 'Produce' },
]

export const recipes: Recipe[] = [
  {
    id: 'green-goddess-bowl',
    name: 'Green goddess bowl',
    description: 'A fresh, herby lunch with creamy yogurt dressing.',
    emoji: '🥗',
    minutes: 20,
    calories: 420,
    uses: ['spinach', 'avocado', 'yogurt'],
  },
  {
    id: 'tomato-toast',
    name: 'Jammy tomato toast',
    description: 'Sweet blistered tomatoes on crunchy sourdough.',
    emoji: '🍞',
    minutes: 15,
    calories: 310,
    uses: ['tomatoes', 'spinach'],
  },
]

export const kitchenTools = ['Oven', 'Blender', 'Air fryer', 'Stovetop']

export function getExpiryLabel(daysUntilExpiry: number): string {
  if (daysUntilExpiry <= 0) return 'Expires today'
  if (daysUntilExpiry === 1) return 'Expires tomorrow'
  return `In ${daysUntilExpiry} days`
}
