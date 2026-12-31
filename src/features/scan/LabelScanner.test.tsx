import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { PantryItemForm } from '../pantry/PantryItemForm'
import type { ScanLine } from './parseLabel'
import { readLabel, ScanError } from './readLabel'

vi.mock('./readLabel', () => ({ readLabel: vi.fn(), ScanError: class ScanError extends Error {} }))

const label: ScanLine[] = [
  { text: 'OAT DRINK', confidence: 95, height: 60 },
  { text: 'USE BY 04.03.2099', confidence: 95, height: 20 },
  { text: 'EXP 05.03.2099', confidence: 95, height: 20 },
]
const nextYear = new Date().getFullYear() + 1

function renderForm() {
  const onSubmit = vi.fn()
  render(<PantryItemForm item={null} isSaving={false} error="" onClose={vi.fn()} onSubmit={onSubmit} />)
  return { user: userEvent.setup(), onSubmit }
}

function choosePicture() {
  const file = new File(['x'], 'label.png', { type: 'image/png' })
  fireEvent.change(screen.getByLabelText('Picture of the label'), { target: { files: [file] } })
}

const nameField = () => screen.getByLabelText('Item name')
const dateField = () => screen.getByLabelText(/^Use-by date/)

describe('scanning a label', () => {
  beforeEach(() => {
    vi.mocked(readLabel).mockReset()
    URL.createObjectURL = () => 'blob:label'
    URL.revokeObjectURL = () => {}
  })

  it('fills in the form for review and saves nothing by itself', async () => {
    vi.mocked(readLabel).mockResolvedValue(label.map((line) => ({ ...line, text: line.text.replace('2099', String(nextYear)) })))
    const { user, onSubmit } = renderForm()
    choosePicture()

    expect(await screen.findByText(/Check it before you save/)).toBeInTheDocument()
    expect(nameField()).toHaveValue('Oat drink')
    expect(dateField()).toHaveValue(`${nextYear}-03-05`)
    expect(screen.getAllByText('Read clearly')).toHaveLength(2)
    expect(onSubmit).not.toHaveBeenCalled()

    // The other date on the label is one press away, and everything stays editable.
    await user.click(screen.getByRole('button', { name: /^Use .*4/ }))
    expect(dateField()).toHaveValue(`${nextYear}-03-04`)
    await user.clear(nameField())
    await user.type(nameField(), 'Oat milk')
    await user.type(screen.getByLabelText('Amount'), '1 L')
    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Oat milk', useBy: `${nextYear}-03-04` }))
  })

  it('keeps what was typed and offers the scanned name instead', async () => {
    vi.mocked(readLabel).mockResolvedValue([label[0]])
    const { user } = renderForm()
    await user.type(nameField(), 'My oats')
    choosePicture()

    expect(await screen.findByText(/Use-by date:/)).toHaveTextContent('not readable')
    expect(nameField()).toHaveValue('My oats')
    await user.click(screen.getByRole('button', { name: 'Use “Oat drink”' }))
    expect(nameField()).toHaveValue('Oat drink')
  })

  it.each([
    ['an unreadable label', () => Promise.resolve([]), /Nothing on this label could be read/],
    ['a broken picture', () => Promise.reject(new ScanError('This picture could not be opened.')), /could not be opened/],
    ['a reader that does not start', () => Promise.reject(new Error('wasm')), /could not be started/],
  ])('leaves manual entry working after %s', async (_, outcome, message) => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.mocked(readLabel).mockImplementation(outcome)
    const { user, onSubmit } = renderForm()
    choosePicture()
    expect(await screen.findByText(message)).toBeInTheDocument()

    await user.type(nameField(), 'Oats')
    await user.type(screen.getByLabelText('Amount'), '1')
    await user.click(screen.getByRole('button', { name: 'Add to pantry' }))
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ name: 'Oats', useBy: null }))
  })

  it('can be cancelled while reading', async () => {
    vi.mocked(readLabel).mockReturnValue(new Promise(() => {}))
    const { user } = renderForm()
    choosePicture()
    await user.click(await screen.findByRole('button', { name: 'Cancel scan' }))
    expect(vi.mocked(readLabel).mock.calls[0][1].signal.aborted).toBe(true)
    expect(screen.queryByText(/Reading the label/)).not.toBeInTheDocument()
  })
})
