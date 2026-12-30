export type IngredientUnit = 'g' | 'ml' | 'piece' | 'slice' | 'clove' | 'tbsp'

export type Ingredient = {
  label: string
  /** Pantry names that satisfy this ingredient. */
  aliases: string[]
  /** Words that turn a matching name into a different food, such as "peanut" for butter. */
  excludedTokens?: string[]
  /** Typical value for the food as it is measured in the recipe. Brands and varieties differ. */
  caloriesPer100g: number
  /** Typical weight of one unit. Grams need no entry. */
  gramsPerUnit?: Partial<Record<IngredientUnit, number>>
}

export const ingredients = {
  apple: {
    label: 'Apples',
    aliases: ['apple'],
    excludedTokens: ['pie', 'cider'],
    caloriesPer100g: 52,
    gramsPerUnit: { piece: 180 },
  },
  avocado: {
    label: 'Avocado',
    aliases: ['avocado'],
    caloriesPer100g: 160,
    gramsPerUnit: { piece: 150 },
  },
  banana: {
    label: 'Bananas',
    aliases: ['banana'],
    excludedTokens: ['bread', 'muffin'],
    caloriesPer100g: 89,
    gramsPerUnit: { piece: 120 },
  },
  bellPepper: {
    label: 'Bell peppers',
    aliases: ['bell pepper', 'red pepper', 'yellow pepper', 'green pepper', 'capsicum'],
    excludedTokens: ['flake', 'ground', 'hummus'],
    caloriesPer100g: 28,
    gramsPerUnit: { piece: 150 },
  },
  berries: {
    label: 'Berries',
    aliases: ['berry', 'blueberry', 'strawberry', 'raspberry', 'blackberry'],
    excludedTokens: ['yogurt', 'yoghurt', 'muffin'],
    caloriesPer100g: 50,
  },
  blackBeans: {
    label: 'Black beans',
    aliases: ['black bean'],
    caloriesPer100g: 120,
  },
  bread: {
    label: 'Bread',
    aliases: ['bread', 'sourdough', 'baguette', 'ciabatta'],
    excludedTokens: ['banana', 'garlic', 'ginger', 'flour'],
    caloriesPer100g: 265,
    gramsPerUnit: { slice: 40 },
  },
  broccoli: {
    label: 'Broccoli',
    aliases: ['broccoli'],
    caloriesPer100g: 34,
  },
  butter: {
    label: 'Butter',
    aliases: ['butter'],
    excludedTokens: ['peanut', 'almond', 'cashew', 'nut', 'bean', 'lettuce', 'chicken', 'cookie', 'cookies'],
    caloriesPer100g: 717,
    gramsPerUnit: { tbsp: 14 },
  },
  carrot: {
    label: 'Carrots',
    aliases: ['carrot'],
    excludedTokens: ['cake'],
    caloriesPer100g: 41,
    gramsPerUnit: { piece: 70 },
  },
  cheese: {
    label: 'Cheddar or similar cheese',
    aliases: ['cheddar', 'gouda', 'mozzarella', 'emmental', 'cheese'],
    excludedTokens: ['cream', 'cottage', 'feta', 'goat', 'blue', 'cake'],
    caloriesPer100g: 400,
  },
  chicken: {
    label: 'Chicken breast',
    aliases: ['chicken', 'chicken breast'],
    excludedTokens: ['stock', 'broth', 'bouillon', 'nugget', 'liver'],
    caloriesPer100g: 120,
  },
  chickpeas: {
    label: 'Chickpeas',
    aliases: ['chickpea', 'garbanzo', 'garbanzo bean'],
    excludedTokens: ['flour'],
    caloriesPer100g: 139,
  },
  coconutMilk: {
    label: 'Coconut milk',
    aliases: ['coconut milk'],
    caloriesPer100g: 200,
    gramsPerUnit: { ml: 1 },
  },
  cucumber: {
    label: 'Cucumber',
    aliases: ['cucumber'],
    caloriesPer100g: 15,
    gramsPerUnit: { piece: 300 },
  },
  egg: {
    label: 'Eggs',
    aliases: ['egg'],
    excludedTokens: ['noodle', 'plant', 'chocolate', 'mayonnaise'],
    caloriesPer100g: 143,
    gramsPerUnit: { piece: 50 },
  },
  feta: {
    label: 'Feta',
    aliases: ['feta'],
    caloriesPer100g: 265,
  },
  garlic: {
    label: 'Garlic',
    aliases: ['garlic'],
    excludedTokens: ['bread', 'butter', 'baguette', 'mayonnaise'],
    caloriesPer100g: 149,
    gramsPerUnit: { clove: 4 },
  },
  greekYogurt: {
    label: 'Greek yogurt',
    aliases: ['yogurt', 'yoghurt', 'greek yogurt'],
    caloriesPer100g: 97,
  },
  lentils: {
    label: 'Dried lentils',
    aliases: ['lentil'],
    caloriesPer100g: 352,
  },
  milk: {
    label: 'Milk',
    aliases: ['milk'],
    excludedTokens: ['coconut', 'chocolate', 'condensed', 'evaporated'],
    caloriesPer100g: 61,
    gramsPerUnit: { ml: 1.03 },
  },
  mushrooms: {
    label: 'Mushrooms',
    aliases: ['mushroom'],
    caloriesPer100g: 22,
  },
  oats: {
    label: 'Rolled oats',
    aliases: ['oat', 'oatmeal', 'porridge oat'],
    excludedTokens: ['milk', 'drink', 'cookie', 'cookies', 'bar'],
    caloriesPer100g: 379,
  },
  oliveOil: {
    label: 'Olive oil',
    aliases: ['olive oil'],
    caloriesPer100g: 884,
    gramsPerUnit: { tbsp: 13.5 },
  },
  onion: {
    label: 'Onions',
    aliases: ['onion', 'shallot'],
    excludedTokens: ['ring'],
    caloriesPer100g: 40,
    gramsPerUnit: { piece: 110 },
  },
  pasta: {
    label: 'Dried pasta',
    aliases: ['pasta', 'spaghetti', 'penne', 'fusilli', 'macaroni', 'linguine'],
    excludedTokens: ['salad'],
    caloriesPer100g: 371,
  },
  potato: {
    label: 'Potatoes',
    aliases: ['potato'],
    excludedTokens: ['sweet', 'salad', 'bread', 'starch'],
    caloriesPer100g: 77,
  },
  rice: {
    label: 'Rice',
    aliases: ['rice'],
    excludedTokens: ['cake', 'noodle', 'paper', 'pudding', 'milk', 'flour', 'cauliflower', 'wine'],
    caloriesPer100g: 365,
  },
  salmon: {
    label: 'Salmon fillet',
    aliases: ['salmon'],
    excludedTokens: ['smoked'],
    caloriesPer100g: 208,
  },
  spinach: {
    label: 'Spinach',
    aliases: ['spinach', 'baby spinach'],
    caloriesPer100g: 23,
  },
  stock: {
    label: 'Stock',
    aliases: ['stock', 'broth', 'bouillon'],
    caloriesPer100g: 5,
    gramsPerUnit: { ml: 1 },
  },
  tomatoes: {
    label: 'Tomatoes',
    aliases: ['tomato', 'cherry tomato', 'plum tomato', 'roma tomato'],
    caloriesPer100g: 18,
    gramsPerUnit: { piece: 120 },
  },
  tortilla: {
    label: 'Tortilla wraps',
    aliases: ['tortilla', 'tortilla wrap'],
    caloriesPer100g: 300,
    gramsPerUnit: { piece: 60 },
  },
  zucchini: {
    label: 'Zucchini',
    aliases: ['zucchini', 'courgette'],
    caloriesPer100g: 17,
    gramsPerUnit: { piece: 200 },
  },
} satisfies Record<string, Ingredient>

export type IngredientName = keyof typeof ingredients
