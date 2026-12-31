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

export type RecipeStep = {
  text: string
  minutes: number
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
  /** Total time. The minutes of the steps add up to it. */
  minutes: number
  /** Steps never name an amount, because amounts change with the number of servings. */
  steps: RecipeStep[]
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
    steps: [
      { minutes: 5, text: 'Wash the spinach, shake it dry and divide it between the bowls.' },
      { minutes: 5, text: 'Halve the avocado, remove the stone and slice the flesh.' },
      { minutes: 7, text: 'Mash a quarter of the avocado into the yogurt until smooth. Thin it with a little water and season with salt and pepper.' },
      { minutes: 3, text: 'Lay the remaining avocado over the spinach and spoon the dressing on top.' },
    ],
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
    steps: [
      { minutes: 5, text: 'Heat the oven to 220 °C. Slice the tomatoes and wash the spinach.' },
      { minutes: 8, text: 'Lay the bread on a tray, top it with the tomatoes and a pinch of salt, and bake until the edges are crisp.' },
      { minutes: 3, text: 'Add the spinach and return the tray to the oven until the leaves wilt.' },
      { minutes: 2, text: 'Season with pepper and serve hot.' },
    ],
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
    steps: [
      { minutes: 5, text: 'Wash the spinach. Take the yogurt out of the fridge so it is not ice cold.' },
      { minutes: 7, text: 'Bring the stock to a boil in a large pan.' },
      { minutes: 5, text: 'Add the spinach, push it under the surface and simmer until soft.' },
      { minutes: 5, text: 'Let the pan cool for a moment, then blend until smooth. Leave the blender lid slightly open so steam can escape.' },
      { minutes: 3, text: 'Stir in the yogurt over low heat without letting it boil. Season and serve.' },
    ],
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
    steps: [
      { minutes: 7, text: 'Chop the onion and garlic. Drain and rinse the chickpeas.' },
      { minutes: 8, text: 'Soften the onion in a splash of the coconut milk over medium heat. Add the garlic for the last minute.' },
      { minutes: 10, text: 'Add the chickpeas and the remaining coconut milk and simmer gently until slightly thick.' },
      { minutes: 5, text: 'Stir in the spinach until it wilts, then season with salt.' },
    ],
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
    steps: [
      { minutes: 15, text: 'Heat the oven to 200 °C. Cut the potatoes into small chunks and the peppers, onions and chicken into larger ones.' },
      { minutes: 3, text: 'Toss everything with the oil, salt and pepper and spread it over a tray in one layer.' },
      { minutes: 30, text: 'Roast, turning once halfway, until the potatoes are golden and the chicken is cooked through, with no pink inside and 74 °C in the thickest piece.' },
      { minutes: 2, text: 'Rest the tray for a moment, then serve.' },
    ],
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
    steps: [
      { minutes: 5, text: 'Heat the air fryer to 190 °C. Cut the broccoli into small florets.' },
      { minutes: 2, text: 'Coat the broccoli and salmon with the oil and season both.' },
      { minutes: 4, text: 'Cook the broccoli on its own first.' },
      { minutes: 8, text: 'Shake the basket, add the salmon skin side down and cook until it is opaque and flakes easily.' },
      { minutes: 1, text: 'Check the thickest part of the salmon, then serve.' },
    ],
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
    steps: [
      { minutes: 4, text: 'Slice the mushrooms and pepper. Beat the eggs with salt and pepper.' },
      { minutes: 6, text: 'Melt the butter in a pan over medium heat and fry the vegetables until soft and dry.' },
      { minutes: 4, text: 'Pour in the eggs, pull the edges towards the middle and cook until set.' },
      { minutes: 1, text: 'Fold the omelette, divide it and serve.' },
    ],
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
    steps: [
      { minutes: 6, text: 'Bring a large pan of salted water to a boil. Chop the tomatoes and slice the garlic.' },
      { minutes: 2, text: 'Warm the oil in a second pan and cook the garlic gently without browning it.' },
      { minutes: 4, text: 'Add the tomatoes and a pinch of salt and let them start to break down.' },
      { minutes: 11, text: 'Cook the pasta as the packet says while the sauce simmers. Save a cup of the cooking water.' },
      { minutes: 2, text: 'Drain the pasta and toss it with the sauce, loosening it with the saved water.' },
    ],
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
    steps: [
      { minutes: 8, text: 'Rinse the lentils. Chop the onion and carrots into small pieces.' },
      { minutes: 7, text: 'Bring the stock to a boil in a large pan.' },
      { minutes: 23, text: 'Add the lentils and vegetables and simmer, half covered, until everything is soft.' },
      { minutes: 2, text: 'Season with salt and pepper. Mash a few lentils against the pan for a thicker soup.' },
    ],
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
    steps: [
      { minutes: 6, text: 'Drain and rinse the beans, then mash them roughly. Slice the pepper thinly and grate the cheese.' },
      { minutes: 2, text: 'Spread the beans over half of each wrap, add the pepper and cheese and fold.' },
      { minutes: 10, text: 'Cook in batches in a dry pan over medium heat, turning once, until crisp and the cheese has melted.' },
      { minutes: 2, text: 'Let them cool for a minute, cut into wedges and serve.' },
    ],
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
    steps: [
      { minutes: 12, text: 'Rinse the rice and cook it as the packet says. Spread it on a plate so it steams dry.' },
      { minutes: 5, text: 'Meanwhile, dice the chicken, carrots and onion. Beat the eggs.' },
      { minutes: 7, text: 'Fry the chicken in half of the oil over high heat until cooked through, with no pink inside.' },
      { minutes: 4, text: 'Add the remaining oil, the carrots and the onion and fry until just tender.' },
      { minutes: 2, text: 'Push everything aside, scramble the eggs in the space, then mix in the rice until hot.' },
    ],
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
    steps: [
      { minutes: 6, text: 'Cut the tomatoes into wedges and the cucumber into thick slices.' },
      { minutes: 2, text: 'Toss them with the oil and a small pinch of salt.' },
      { minutes: 2, text: 'Break the feta over the top and serve.' },
    ],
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
    steps: [
      { minutes: 15, text: 'Heat the oven to 190 °C. Slice the potatoes very thinly and the zucchini a little thicker. Grate the cheese.' },
      { minutes: 3, text: 'Layer the vegetables in a dish with half of the cheese, seasoning as you go.' },
      { minutes: 2, text: 'Pour over the milk and scatter the remaining cheese on top.' },
      { minutes: 37, text: 'Bake until golden and a knife slides through the potatoes. Cover the dish if the top browns too soon.' },
      { minutes: 3, text: 'Leave it to settle, then serve.' },
    ],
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
    steps: [
      { minutes: 2, text: 'Peel the bananas and rinse the berries.' },
      { minutes: 2, text: 'Blend the fruit with the milk until smooth.' },
      { minutes: 1, text: 'Pour into glasses and drink straight away.' },
    ],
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
    steps: [
      { minutes: 4, text: 'Grate or finely chop the apple.' },
      { minutes: 4, text: 'Stir the oats, milk, yogurt and apple together.' },
      { minutes: 2, text: 'Divide between jars, cover and leave in the fridge overnight, or for at least 4 hours. Eat within 2 days.' },
    ],
  },
]
