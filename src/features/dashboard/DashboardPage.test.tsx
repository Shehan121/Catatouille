import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { EquipmentOption, ExpiryNotification, PantryItem } from '../../types'
import { DashboardPage } from './DashboardPage'

const defaultEquipment: EquipmentOption[] = [
  { name: 'Oven', enabled: false },
  { name: 'Blender', enabled: true },
]

function makeProps(overrides: Partial<ComponentProps<typeof DashboardPage>> = {}): ComponentProps<typeof DashboardPage> {
  return {
    pantryItems: [],
    equipment: defaultEquipment,
    notifications: [],
    leadDays: 3,
    notificationState: 'off',
    recipes: [],
    favorites: [],
    shoppingItems: [],
    isSavingShopping: false,
    isLoading: false,
    isSavingEquipment: false,
    isSavingReminders: false,
    isSavingFavorite: false,
    error: '',
    onAddItem: vi.fn(),
    onEditItem: vi.fn(),
    onDeleteItem: vi.fn(),
    selectedIds: new Set(),
    onSelectionChange: vi.fn(),
    onBulkEdit: vi.fn(),
    onSaveEquipment: vi.fn(),
    onSaveLeadDays: vi.fn(),
    onToggleFavorite: vi.fn(),
    onToggleNotifications: vi.fn(),
    onAddRecipeToList: vi.fn(),
    onTogglePurchased: vi.fn(),
    onRemoveShoppingItem: vi.fn(),
    onNotice: vi.fn(),
    onRetry: vi.fn(),
    ...overrides,
  }
}

function makeItem(overrides: Partial<PantryItem> = {}): PantryItem {
  return {
    id: 'item-1',
    name: 'Spinach',
    amount: '1 bag',
    category: 'Produce',
    useBy: '2030-05-01',
    createdAt: '2030-04-20T00:00:00.000Z',
    updatedAt: '2030-04-20T00:00:00.000Z',
    ...overrides,
  }
}

describe('DashboardPage', () => {
  it('renders loading and empty pantry states', () => {
    const { rerender } = render(<DashboardPage {...makeProps({ isLoading: true })} />)
    expect(screen.getByText('Loading your pantry')).toHaveRole('status')

    rerender(<DashboardPage {...makeProps({ isLoading: false, pantryItems: [] })} />)
    expect(screen.getByText('Your pantry is empty. Add an item to get started.')).toBeInTheDocument()
  })

  it('renders error banner and triggers retry callback', async () => {
    const user = userEvent.setup()
    const onRetry = vi.fn()

    render(<DashboardPage {...makeProps({ error: 'API unreachable', onRetry })} />)

    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('API unreachable')
    await user.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('applies urgency styling to past-due items but not later items', () => {
    const expired = makeItem({ id: 'expired', name: 'Old spinach', useBy: '2030-04-28' })
    const later = makeItem({ id: 'later', name: 'Carrots', useBy: '2030-05-20' })
    const notifications: ExpiryNotification[] = [
      {
        itemId: 'expired',
        itemName: 'Old spinach',
        useBy: '2030-04-28',
        daysUntilUseBy: -2,
        message: 'Past its use-by date',
      },
    ]

    render(<DashboardPage {...makeProps({ pantryItems: [expired, later], notifications })} />)

    const expiredRow = screen.getByRole('row', { name: /Old spinach/i })
    const expiredDateCell = within(expiredRow).getByText('Past its use-by date')
    expect(expiredDateCell).toHaveClass('is-urgent')

    const laterRow = screen.getByRole('row', { name: /Carrots/i })
    const laterDateCell = within(laterRow).getByText(/Use by/i)
    expect(laterDateCell).not.toHaveClass('is-urgent')
  })

  it('disables equipment checkboxes while saving and saves changes when idle', async () => {
    const user = userEvent.setup()
    const onSaveEquipment = vi.fn()

    const { rerender } = render(
      <DashboardPage {...makeProps({ isSavingEquipment: true, onSaveEquipment })} />,
    )

    expect(screen.getByRole('checkbox', { name: 'Oven' })).toBeDisabled()
    expect(screen.getByRole('checkbox', { name: 'Blender' })).toBeDisabled()
    expect(screen.getByText('Saving')).toHaveRole('status')

    rerender(<DashboardPage {...makeProps({ isSavingEquipment: false, onSaveEquipment })} />)

    const oven = screen.getByRole('checkbox', { name: 'Oven' })
    expect(oven).toBeEnabled()
    await user.click(oven)
    expect(onSaveEquipment).toHaveBeenCalledWith(['Blender', 'Oven'])
  })
})
