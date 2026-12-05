export type PantryItem = {
  id: string
  name: string
  amount: string
  daysUntilExpiry: number
  category: string
}

export type Recipe = {
  id: string
  name: string
  description: string
  minutes: number
  estimatedCaloriesPerServing: number
  uses: string[]
}
