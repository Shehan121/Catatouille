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

/** As many items as one import can add, so a whole imported pantry can be changed at once. */
export const maxBulkItems = 5_000

const bulkItemIds = z
  .array(z.string().min(1).max(120))
  .min(1)
  .max(maxBulkItems)
  .refine((ids) => new Set(ids).size === ids.length, 'Item ids must be unique')

export const bulkPantrySchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('remove'),
    ids: bulkItemIds,
    /** null removes the items without adding them to the food history. */
    outcome: z.enum(pantryOutcomes).nullable(),
  }).strict(),
  z.object({
    action: z.literal('update'),
    ids: bulkItemIds,
    changes: z
      .object({ category: pantryItemFields.category, useBy: pantryItemFields.useBy })
      .partial()
      .strict()
      .refine((value) => Object.keys(value).length > 0, 'At least one change is required'),
  }).strict(),
])

export type BulkPantryRequest = z.infer<typeof bulkPantrySchema>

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

/** Keep in step with maxServings in src/features/recipes/quantities.ts. */
export const maxServings = 24

export const addRecipeToShoppingListSchema = z.object({
  recipeId: z.string().min(1).max(120),
  /** Left out for the number of servings the recipe is written for. */
  servings: z.number().int().min(1).max(maxServings).optional(),
}).strict()

export const updateShoppingItemSchema = z.object({ purchased: z.boolean() }).strict()

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'))

/** Signing in must not hint at the rules for passwords, so only signing up checks them. */
export const credentialsSchema = z.object({
  email,
  password: z.string().min(1, 'Enter your password').max(200),
}).strict()

/** Keep in step with minPasswordLength in src/features/account/SignInPage.tsx. */
export const minPasswordLength = 10

export const newCredentialsSchema = z.object({
  email,
  password: z
    .string()
    .min(minPasswordLength, `Use at least ${minPasswordLength} characters for your password`)
    .max(200, 'Use at most 200 characters for your password'),
}).strict()

export type Credentials = z.infer<typeof credentialsSchema>
export type CreatePantryItem = z.infer<typeof createPantryItemSchema>
export type UpdatePantryItem = z.infer<typeof updatePantryItemSchema>
export type ReminderSettings = z.infer<typeof updateReminderSettingsSchema>
