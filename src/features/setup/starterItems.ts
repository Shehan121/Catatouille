import type { PantryItemDraft } from '../../types'

/** Common groceries, named so that the recipe ideas recognise them. */
export const starterItems: Array<Omit<PantryItemDraft, 'useBy'>> = [
  { name: 'Eggs', amount: '6', category: 'Dairy' },
  { name: 'Milk', amount: '1 l', category: 'Dairy' },
  { name: 'Cheese', amount: '200 g', category: 'Dairy' },
  { name: 'Bread', amount: '1 loaf', category: 'Bakery' },
  { name: 'Tomatoes', amount: '4', category: 'Produce' },
  { name: 'Onions', amount: '3', category: 'Produce' },
  { name: 'Garlic', amount: '1 bulb', category: 'Produce' },
  { name: 'Carrots', amount: '4', category: 'Produce' },
  { name: 'Potatoes', amount: '1 kg', category: 'Produce' },
  { name: 'Pasta', amount: '500 g', category: 'Pantry' },
  { name: 'Rice', amount: '1 kg', category: 'Pantry' },
  { name: 'Olive oil', amount: '1 bottle', category: 'Pantry' },
]
