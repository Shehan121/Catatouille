export const equipmentOptions = ['Oven', 'Blender', 'Air fryer', 'Stovetop'] as const

export type EquipmentName = typeof equipmentOptions[number]

export function isEquipmentName(value: string): value is EquipmentName {
  return equipmentOptions.some((name) => name === value)
}

export type RecipeTemplate = {
  id: string
  name: string
  description: string
  ingredients: Array<{ label: string; matchers: string[] }>
  requiredEquipment: EquipmentName[]
  minutes: number
  estimatedCaloriesPerServing: number
}

export function findRecipeTemplate(id: string): RecipeTemplate | undefined {
  return recipeCatalog.find((recipe) => recipe.id === id)
}

export const recipeCatalog: RecipeTemplate[] = [
  {
    id: 'green-goddess-bowl',
    name: 'Green goddess bowl',
    description: 'A quick bowl with a creamy yogurt dressing',
    ingredients: [
      { label: 'Spinach', matchers: ['spinach'] },
      { label: 'Avocado', matchers: ['avocado'] },
      { label: 'Greek yogurt', matchers: ['yogurt'] },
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
      { label: 'Tomatoes', matchers: ['tomato'] },
      { label: 'Spinach', matchers: ['spinach'] },
      { label: 'Bread', matchers: ['bread', 'sourdough'] },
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
      { label: 'Spinach', matchers: ['spinach'] },
      { label: 'Greek yogurt', matchers: ['yogurt'] },
      { label: 'Stock', matchers: ['stock', 'broth'] },
    ],
    requiredEquipment: ['Stovetop', 'Blender'],
    minutes: 25,
    estimatedCaloriesPerServing: 280,
  },
]
