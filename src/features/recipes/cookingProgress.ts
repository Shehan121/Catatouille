/** Kept for the browser session, so a reload in the middle of cooking loses nothing. */
export type CookingProgress = {
  servings: number
  /** Positions of the finished steps. */
  done: number[]
  isCooking: boolean
}

function storageKey(recipeId: string): string {
  return `catatouille.cooking.${recipeId}`
}

export function readCookingProgress(recipeId: string): CookingProgress | null {
  try {
    const stored = JSON.parse(sessionStorage.getItem(storageKey(recipeId)) ?? 'null') as CookingProgress | null
    return stored && Number.isInteger(stored.servings) && Array.isArray(stored.done) ? stored : null
  } catch (error: unknown) {
    console.warn('Unable to read cooking progress', error)
    return null
  }
}

export function saveCookingProgress(recipeId: string, progress: CookingProgress): void {
  try {
    sessionStorage.setItem(storageKey(recipeId), JSON.stringify(progress))
  } catch (error: unknown) {
    // Cooking still works without it. Only a reload would start over.
    console.warn('Unable to keep cooking progress', error)
  }
}
