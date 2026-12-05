import type { PantryItem, Recipe } from '../../types'

export const pantryItems: PantryItem[] = [
  { id: 'spinach', name: 'Baby spinach', amount: '1 bag', daysUntilExpiry: 0, category: 'Produce' },
  { id: 'avocado', name: 'Avocados', amount: '2 pieces', daysUntilExpiry: 1, category: 'Produce' },
  { id: 'yogurt', name: 'Greek yogurt', amount: '300 g', daysUntilExpiry: 2, category: 'Dairy' },
  { id: 'tomatoes', name: 'Cherry tomatoes', amount: '1 punnet', daysUntilExpiry: 4, category: 'Produce' },
]

export const recipes: Recipe[] = [
  {
    id: 'green-goddess-bowl',
    name: 'Green goddess bowl',
    description: 'A fresh lunch with yogurt dressing',
    minutes: 20,
    estimatedCaloriesPerServing: 420,
    uses: ['spinach', 'avocado', 'yogurt'],
  },
  {
    id: 'tomato-toast',
    name: 'Jammy tomato toast',
    description: 'Blistered tomatoes on sourdough',
    minutes: 15,
    estimatedCaloriesPerServing: 310,
    uses: ['tomatoes', 'spinach'],
  },
]

export const kitchenTools = ['Oven', 'Blender', 'Air fryer', 'Stovetop']

export function getExpiryLabel(daysUntilExpiry: number): string {
  if (daysUntilExpiry <= 0) return 'Today'
  if (daysUntilExpiry === 1) return 'Tomorrow'
  return `In ${daysUntilExpiry} days`
}
