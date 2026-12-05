export type PantryItem = {
  id: string
  name: string
  amount: string
  emoji: string
  daysUntilExpiry: number
  category: string
}

export type Recipe = {
  id: string
  name: string
  description: string
  emoji: string
  minutes: number
  calories: number
  uses: string[]
}
