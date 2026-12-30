import { z } from 'zod'
import { equipmentOptions } from './catalog.js'
import { categoryNames } from './categories.js'

function isValidUseByDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00.000Z`)
  return !Number.isNaN(date.valueOf()) && date.toISOString().slice(0, 10) === value
}

const useByDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use-by date must use YYYY-MM-DD format')
  .refine(isValidUseByDate, 'Use-by date must be a real calendar date')
  .nullable()

const pantryItemFields = {
  name: z.string().trim().min(1).max(120),
  amount: z.string().trim().min(1).max(80),
  category: z.string().trim().pipe(z.enum(categoryNames)),
  useBy: useByDate,
}

export const createPantryItemSchema = z.object(pantryItemFields).strict()

export const updatePantryItemSchema = z
  .object(pantryItemFields)
  .partial()
  .strict()
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required')

export const updateEquipmentSchema = z.object({
  equipment: z
    .array(z.enum(equipmentOptions))
    .max(equipmentOptions.length)
    .refine((names) => new Set(names).size === names.length, 'Equipment names must be unique'),
}).strict()

export const pantryOutcomes = ['consumed', 'discarded'] as const

export const recordOutcomeSchema = z.object({ outcome: z.enum(pantryOutcomes) }).strict()

export type PantryOutcome = typeof pantryOutcomes[number]

export const pantryExportFormat = 'catatouille-pantry'
export const pantryExportVersion = 1
export const maxImportItems = 5_000

export const pantryImportSchema = z.object({
  format: z.literal(pantryExportFormat, 'This is not a Catatouille pantry export'),
  version: z.literal(pantryExportVersion, `Only export version ${pantryExportVersion} is supported`),
  exportedAt: z.string().optional(),
  items: z.array(createPantryItemSchema).max(maxImportItems),
  equipment: updateEquipmentSchema.shape.equipment,
}).strict()

export type PantryImport = z.infer<typeof pantryImportSchema>

export const maxReminderLeadDays = 14

export const updateReminderSettingsSchema = z.object({
  leadDays: z.number().int().min(0).max(maxReminderLeadDays),
}).strict()

export const addRecipeToShoppingListSchema = z.object({
  recipeId: z.string().min(1).max(120),
}).strict()

export const updateShoppingItemSchema = z.object({ purchased: z.boolean() }).strict()

export type CreatePantryItem = z.infer<typeof createPantryItemSchema>
export type UpdatePantryItem = z.infer<typeof updatePantryItemSchema>
export type ReminderSettings = z.infer<typeof updateReminderSettingsSchema>
