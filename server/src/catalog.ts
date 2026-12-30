import { ingredients, type Ingredient, type IngredientName, type IngredientUnit } from './ingredients.js'

export const equipmentOptions = ['Oven', 'Blender', 'Air fryer', 'Stovetop'] as const

export type EquipmentName = typeof equipmentOptions[number]

export function isEquipmentName(value: string): value is EquipmentName {
  return equipmentOptions.some((name) => name === value)
}

export type RecipeIngredient = Ingredient & {
  quantity: number
  unit: IngredientUnit
}

/** Quantities are for the whole recipe. Calories are calculated, see nutrition.ts. */
export type RecipeTemplate = {
  id: string
  name: string
  description: string
  servings: number
  ingredients: RecipeIngredient[]
  /** Extras to taste. Not matched with the pantry, counted in calories or added to shopping lists. */
  optionalIngredients?: string[]
  requiredEquipment: EquipmentName[]
  minutes: number
}

function portion(name: IngredientName, quantity: number, unit: IngredientUnit): RecipeIngredient {
  return { ...ingredients[name], quantity, unit }
}

export function findRecipeTemplate(id: string): RecipeTemplate | undefined {
  return recipeCatalog.find((recipe) => recipe.id === id)
}

export const recipeCatalog: RecipeTemplate[] = [
  {
    id: 'green-goddess-bowl',
    name: 'Green goddess bowl',
    description: 'A quick bowl with a creamy yogurt dressing',
    servings: 2,
    ingredients: [
      portion('spinach', 150, 'g'),
      portion('avocado', 1, 'piece'),
      portion('greekYogurt', 200, 'g'),
    ],
    optionalIngredients: ['Lemon juice', 'Toasted seeds'],
    requiredEquipment: [],
    minutes: 20,
  },
  {
    id: 'tomato-toast',
    name: 'Tomato and spinach toast',
    description: 'Warm tomatoes and greens on toasted bread',
    servings: 2,
    ingredients: [
      portion('tomatoes', 3, 'piece'),
      portion('spinach', 80, 'g'),
      portion('bread', 4, 'slice'),
    ],
    optionalIngredients: ['Fresh basil', 'Garlic'],
    requiredEquipment: ['Oven'],
    minutes: 18,
  },
  {
    id: 'spinach-soup',
    name: 'Creamy spinach soup',
    description: 'A simple soup finished with yogurt',
    servings: 2,
    ingredients: [
      portion('spinach', 300, 'g'),
      portion('greekYogurt', 150, 'g'),
      portion('stock', 600, 'ml'),
    ],
    optionalIngredients: ['Nutmeg', 'Croutons'],
    requiredEquipment: ['Stovetop', 'Blender'],
    minutes: 25,
  },
  {
    id: 'chickpea-curry',
    name: 'Chickpea and spinach curry',
    description: 'A mild coconut curry with a tin of chickpeas',
    servings: 4,
    ingredients: [
      portion('chickpeas', 480, 'g'),
      portion('coconutMilk', 400, 'ml'),
      portion('spinach', 200, 'g'),
      portion('onion', 1, 'piece'),
      portion('garlic', 2, 'clove'),
    ],
    optionalIngredients: ['Curry powder', 'Fresh coriander'],
    requiredEquipment: ['Stovetop'],
    minutes: 30,
  },
  {
    id: 'chicken-tray-bake',
    name: 'Chicken and vegetable tray bake',
    description: 'Everything roasts together on one tray',
    servings: 4,
    ingredients: [
      portion('chicken', 600, 'g'),
      portion('potato', 800, 'g'),
      portion('bellPepper', 2, 'piece'),
      portion('onion', 2, 'piece'),
      portion('oliveOil', 2, 'tbsp'),
    ],
    optionalIngredients: ['Rosemary', 'Lemon'],
    requiredEquipment: ['Oven'],
    minutes: 50,
  },
  {
    id: 'air-fryer-salmon',
    name: 'Air fryer salmon with broccoli',
    description: 'Crisp salmon and charred broccoli in one basket',
    servings: 2,
    ingredients: [
      portion('salmon', 300, 'g'),
      portion('broccoli', 300, 'g'),
      portion('oliveOil', 1, 'tbsp'),
    ],
    optionalIngredients: ['Lemon', 'Chilli flakes'],
    requiredEquipment: ['Air fryer'],
    minutes: 20,
  },
  {
    id: 'vegetable-omelette',
    name: 'Mushroom and pepper omelette',
    description: 'A good home for vegetables that need using',
    servings: 2,
    ingredients: [
      portion('egg', 5, 'piece'),
      portion('mushrooms', 150, 'g'),
      portion('bellPepper', 1, 'piece'),
      portion('butter', 1, 'tbsp'),
    ],
    optionalIngredients: ['Grated cheese', 'Fresh chives'],
    requiredEquipment: ['Stovetop'],
    minutes: 15,
  },
  {
    id: 'tomato-pasta',
    name: 'Tomato and garlic pasta',
    description: 'Fresh tomatoes cooked down into a quick sauce',
    servings: 4,
    ingredients: [
      portion('pasta', 400, 'g'),
      portion('tomatoes', 6, 'piece'),
      portion('garlic', 3, 'clove'),
      portion('oliveOil', 2, 'tbsp'),
    ],
    optionalIngredients: ['Fresh basil', 'Parmesan'],
    requiredEquipment: ['Stovetop'],
    minutes: 25,
  },
  {
    id: 'lentil-soup',
    name: 'Lentil and carrot soup',
    description: 'A filling soup that keeps well for lunches',
    servings: 4,
    ingredients: [
      portion('lentils', 250, 'g'),
      portion('carrot', 4, 'piece'),
      portion('onion', 1, 'piece'),
      portion('stock', 1200, 'ml'),
    ],
    optionalIngredients: ['Ground cumin', 'Fresh parsley'],
    requiredEquipment: ['Stovetop'],
    minutes: 40,
  },
  {
    id: 'bean-quesadillas',
    name: 'Black bean quesadillas',
    description: 'Folded wraps with beans and melted cheese',
    servings: 2,
    ingredients: [
      portion('tortilla', 4, 'piece'),
      portion('blackBeans', 240, 'g'),
      portion('cheese', 100, 'g'),
      portion('bellPepper', 1, 'piece'),
    ],
    optionalIngredients: ['Salsa', 'Sour cream'],
    requiredEquipment: ['Stovetop'],
    minutes: 20,
  },
  {
    id: 'chicken-fried-rice',
    name: 'Chicken fried rice',
    description: 'Rice, egg and vegetables from one pan',
    servings: 4,
    ingredients: [
      portion('rice', 300, 'g'),
      portion('chicken', 300, 'g'),
      portion('egg', 2, 'piece'),
      portion('carrot', 2, 'piece'),
      portion('onion', 1, 'piece'),
      portion('oliveOil', 2, 'tbsp'),
    ],
    optionalIngredients: ['Soy sauce', 'Spring onions'],
    requiredEquipment: ['Stovetop'],
    minutes: 30,
  },
  {
    id: 'greek-salad',
    name: 'Tomato, cucumber and feta salad',
    description: 'No cooking, ready in ten minutes',
    servings: 2,
    ingredients: [
      portion('tomatoes', 3, 'piece'),
      portion('cucumber', 1, 'piece'),
      portion('feta', 150, 'g'),
      portion('oliveOil', 1, 'tbsp'),
    ],
    optionalIngredients: ['Black olives', 'Dried oregano'],
    requiredEquipment: [],
    minutes: 10,
  },
  {
    id: 'zucchini-potato-bake',
    name: 'Zucchini and potato gratin',
    description: 'Sliced vegetables baked in milk and cheese',
    servings: 4,
    ingredients: [
      portion('zucchini', 2, 'piece'),
      portion('potato', 600, 'g'),
      portion('cheese', 120, 'g'),
      portion('milk', 250, 'ml'),
    ],
    optionalIngredients: ['Garlic', 'Nutmeg'],
    requiredEquipment: ['Oven'],
    minutes: 60,
  },
  {
    id: 'banana-berry-smoothie',
    name: 'Banana berry smoothie',
    description: 'A fast use for soft bananas and berries',
    servings: 2,
    ingredients: [
      portion('banana', 2, 'piece'),
      portion('berries', 200, 'g'),
      portion('milk', 300, 'ml'),
    ],
    optionalIngredients: ['Honey', 'Oats'],
    requiredEquipment: ['Blender'],
    minutes: 5,
  },
  {
    id: 'overnight-oats',
    name: 'Apple overnight oats',
    description: 'Mix in the evening and eat cold in the morning',
    servings: 2,
    ingredients: [
      portion('oats', 100, 'g'),
      portion('milk', 250, 'ml'),
      portion('greekYogurt', 100, 'g'),
      portion('apple', 1, 'piece'),
    ],
    optionalIngredients: ['Ground cinnamon', 'Chopped nuts'],
    requiredEquipment: [],
    minutes: 10,
  },
]
