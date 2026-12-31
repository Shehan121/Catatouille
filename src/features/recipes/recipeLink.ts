import { useCallback, useEffect, useRef, useState } from 'react'

const prefix = '#recipe/'

export function recipeLink(recipeId: string): string {
  return `${prefix}${encodeURIComponent(recipeId)}`
}

function readOpenRecipe(): string | null {
  if (!window.location.hash.startsWith(prefix)) return null
  try {
    return decodeURIComponent(window.location.hash.slice(prefix.length)) || null
  } catch {
    return null
  }
}

/** The open recipe lives in the address, so the back button closes it and a reload keeps it. */
export function useOpenRecipe(): [recipeId: string | null, close: () => void] {
  const [recipeId, setRecipeId] = useState(readOpenRecipe)
  const openedHere = useRef(false)

  useEffect(() => {
    function readAddress() {
      const next = readOpenRecipe()
      openedHere.current = next !== null
      setRecipeId(next)
    }
    window.addEventListener('hashchange', readAddress)
    return () => window.removeEventListener('hashchange', readAddress)
  }, [])

  const close = useCallback(() => {
    if (openedHere.current) {
      window.history.back()
      return
    }
    // Opened from a bookmark or a reload, so going back could leave the app.
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
    setRecipeId(null)
  }, [])

  return [recipeId, close]
}
