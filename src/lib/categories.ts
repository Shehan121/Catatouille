import { Beef, Croissant, Fish, Leaf, Milk, Package, Utensils, type LucideIcon } from 'lucide-react'
import {
  categoryCatalog,
  getCategoryEntry,
  type CategoryIconName,
  type PantryCategory,
} from '../../server/src/categories.ts'

export { categoryCatalog, type PantryCategory }

const categoryIcons: Record<CategoryIconName, LucideIcon> = {
  leaf: Leaf,
  milk: Milk,
  beef: Beef,
  fish: Fish,
  croissant: Croissant,
  package: Package,
  utensils: Utensils,
}

export function getCategoryDisplay(category: string): {
  name: PantryCategory
  iconName: CategoryIconName
  Icon: LucideIcon
} {
  const entry = getCategoryEntry(category)
  return {
    name: entry.name,
    iconName: entry.icon,
    Icon: categoryIcons[entry.icon],
  }
}
