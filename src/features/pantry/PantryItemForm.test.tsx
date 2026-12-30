import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { PantryItem } from '../../types'
import { PantryItemForm } from './PantryItemForm'

function makeItem(overrides: Partial<PantryItem> = {}): PantryItem {
  return {
    id: 'item-1',
    name: 'Greek yogurt',
    amount: '500 g',
    category: 'Dairy',
    useBy: '2030-05-10',
    createdAt: '2030-05-01T00:00:00.000Z',
    updatedAt: '2030-05-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('PantryItemForm', () => {
  it('enforces required fields before submitting', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(
      <PantryItemForm
        item={null}
        isSaving={false}
        error=""
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    )

    const nameInput = screen.getByLabelText('Item name')
    const amountInput = screen.getByLabelText('Amount')
    expect(nameInput).toBeRequired()
    expect(amountInput).toBeRequired()

    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))
    expect(onSubmit).not.toHaveBeenCalled()

    await user.type(nameInput, 'Baby spinach')
    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('handles optional and populated use-by dates on create', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()

    render(
      <PantryItemForm
        item={null}
        isSaving={false}
        error=""
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    )

    await user.type(screen.getByLabelText('Item name'), '  Sourdough  ')
    await user.type(screen.getByLabelText('Amount'), ' 1 loaf ')
    await user.selectOptions(screen.getByLabelText('Category'), 'Bakery')
    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Sourdough',
      amount: '1 loaf',
      category: 'Bakery',
      useBy: null,
    })

    const dateInput = screen.getByLabelText(/Use-by date/i)
    await user.type(dateInput, '2030-06-15')
    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))

    expect(onSubmit).toHaveBeenLastCalledWith({
      name: 'Sourdough',
      amount: '1 loaf',
      category: 'Bakery',
      useBy: '2030-06-15',
    })
  })

  it('pre-populates fields in edit mode and displays saving/error states', async () => {
    const user = userEvent.setup()
    const onSubmit = vi.fn()
    const existing = makeItem()

    const { rerender } = render(
      <PantryItemForm
        item={existing}
        isSaving={false}
        error=""
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    )

    expect(screen.getByRole('heading', { name: 'Edit item' })).toBeInTheDocument()
    expect(screen.getByLabelText('Item name')).toHaveValue('Greek yogurt')
    expect(screen.getByLabelText('Amount')).toHaveValue('500 g')
    expect(screen.getByLabelText('Category')).toHaveValue('Dairy')
    expect(screen.getByLabelText(/Use-by date/i)).toHaveValue('2030-05-10')

    await user.clear(screen.getByLabelText(/Use-by date/i))
    await user.click(screen.getByRole('button', { name: 'Save changes' }))

    expect(onSubmit).toHaveBeenCalledWith({
      name: 'Greek yogurt',
      amount: '500 g',
      category: 'Dairy',
      useBy: null,
    })

    rerender(
      <PantryItemForm
        item={existing}
        isSaving={true}
        error="Database write failed"
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    )

    expect(screen.getByRole('alert')).toHaveTextContent('Database write failed')
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Saving…' })).toBeDisabled()
  })
})
