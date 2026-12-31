import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ApiError, pantryApi } from '../../lib/api'
import type { RecipeDetail } from '../../types'
import { RecipeDetailDialog } from './RecipeDetailDialog'

const toast: RecipeDetail = {
  id: 'toast',
  name: 'Tomato toast',
  description: 'Crisp',
  servings: 2,
  minutes: 10,
  requiredEquipment: ['Oven'],
  ingredients: [
    { label: 'Tomatoes', quantity: 3, unit: 'piece', pantryItem: 'Plum tomatoes' },
    { label: 'Bread', quantity: 4, unit: 'slice', pantryItem: null },
    { label: 'Spinach', quantity: 80, unit: 'g', pantryItem: null },
  ],
  optionalIngredients: [],
  steps: [{ text: 'Slice', minutes: 4 }, { text: 'Bake', minutes: 6 }],
  estimatedCaloriesPerServing: 200,
}

function renderDialog(onAddToList = vi.fn()) {
  render(
    <RecipeDetailDialog
      recipeId="toast"
      equipment={[{ name: 'Oven', enabled: false }]}
      notice=""
      error=""
      isSavingShopping={false}
      onAddToList={onAddToList}
      onClose={vi.fn()}
    />,
  )
  return { user: userEvent.setup(), onAddToList }
}

const amounts = () => screen.getAllByRole('listitem').slice(0, 3).map((row) => within(row).getByRole('strong').textContent)

describe('RecipeDetailDialog', () => {
  beforeEach(() => {
    sessionStorage.clear()
    localStorage.clear()
    vi.restoreAllMocks()
    // jsdom has no modal dialogs.
    HTMLDialogElement.prototype.showModal = function showModal() { this.open = true }
    HTMLDialogElement.prototype.close = function close() { this.open = false }
  })

  it('scales every amount with the servings and passes the servings on', async () => {
    vi.spyOn(pantryApi, 'getRecipe').mockResolvedValue(toast)
    const { user, onAddToList } = renderDialog()
    await screen.findByRole('heading', { name: 'Tomato toast' })
    expect(amounts()).toEqual(['3', '4 slices', '80 g'])

    await user.click(screen.getByRole('button', { name: 'Fewer servings' }))
    expect(amounts()).toEqual(['1½', '2 slices', '40 g'])
    expect(screen.getByRole('button', { name: 'Fewer servings' })).toBeDisabled()
    expect(screen.getByText(/Times are for 2 servings/)).toBeInTheDocument()
    expect(screen.getByText(/not switched on in your kitchen/)).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Add missing to shopping list' }))
    expect(onAddToList).toHaveBeenCalledWith('toast', 1)
  })

  it('checks off steps and starts fresh after finishing', async () => {
    vi.spyOn(pantryApi, 'getRecipe').mockResolvedValue(toast)
    const { user } = renderDialog()
    await user.click(await screen.findByRole('button', { name: 'Start cooking' }))
    await user.click(screen.getByRole('checkbox', { name: /Slice/ }))
    expect(screen.getByText('1 of 2 steps done')).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox', { name: /Bake/ }))
    await user.click(screen.getByRole('button', { name: 'Finish' }))
    await user.click(screen.getByRole('button', { name: 'Start cooking' }))
    expect(screen.getByRole('checkbox', { name: /Slice/ })).not.toBeChecked()
  })

  it('explains a failed load and can try again', async () => {
    vi.spyOn(pantryApi, 'getRecipe')
      .mockRejectedValueOnce(new ApiError('connection', 'No server'))
      .mockResolvedValueOnce(toast)
    const { user } = renderDialog()
    expect(await screen.findByRole('alert')).toHaveTextContent('No server')
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(await screen.findByRole('heading', { name: 'Tomato toast' })).toBeInTheDocument()
  })
})
