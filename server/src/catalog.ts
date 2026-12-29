export const equipmentOptions = ['Oven', 'Blender', 'Air fryer', 'Stovetop'] as const

export type EquipmentName = typeof equipmentOptions[number]

export function isEquipmentName(value: string): value is EquipmentName {
  return equipmentOptions.some((name) => name === value)
}

export type RecipeIngredient = {
  label: string
  aliases: string[]
  excludedTokens?: string[]
}

export type RecipeTemplate = {
  id: string
  name: string
  description: string
  ingredients: RecipeIngredient[]
  requiredEquipment: EquipmentName[]
  minutes: number
  estimatedCaloriesPerServing: number
}

export const recipeCatalog: RecipeTemplate[] = [
  {
    id: 'green-goddess-bowl',
    name: 'Green goddess bowl',
    description: 'A quick bowl with a creamy yogurt dressing',
    ingredients: [
      { label: 'Spinach', aliases: ['spinach', 'baby spinach'] },
      { label: 'Avocado', aliases: ['avocado'] },
      { label: 'Greek yogurt', aliases: ['yogurt', 'yoghurt', 'greek yogurt'] },
    ],
    requiredEquipment: [],
    minutes: 20,
    estimatedCaloriesPerServing: 420,
  },
  {
    id: 'tomato-toast',
    name: 'Tomato and spinach toast',
    description: 'Warm tomatoes and greens on toasted bread',
    ingredients: [
      { label: 'Tomatoes', aliases: ['tomato', 'cherry tomato', 'plum tomato', 'roma tomato'] },
      { label: 'Spinach', aliases: ['spinach', 'baby spinach'] },
      { label: 'Bread', aliases: ['bread', 'sourdough', 'baguette', 'ciabatta'] },
    ],
    requiredEquipment: ['Oven'],
    minutes: 18,
    estimatedCaloriesPerServing: 310,
  },
  {
    id: 'spinach-soup',
    name: 'Creamy spinach soup',
    description: 'A simple soup finished with yogurt',
    ingredients: [
      { label: 'Spinach', aliases: ['spinach', 'baby spinach'] },
      { label: 'Greek yogurt', aliases: ['yogurt', 'yoghurt', 'greek yogurt'] },
      { label: 'Stock', aliases: ['stock', 'broth', 'bouillon'] },
    ],
    requiredEquipment: ['Stovetop', 'Blender'],
    minutes: 25,
    estimatedCaloriesPerServing: 280,
  },
]
