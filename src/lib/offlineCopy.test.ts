import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { DashboardData, PantryItem } from '../types'
import { clearDeviceData, rememberAccount } from './deviceData'
import { getReminders, readOfflineCopy, saveOfflineCopy } from './offlineCopy'

function item(id: string, useBy: string | null): PantryItem {
  return { id, name: id, amount: '1', category: 'Other', useBy, createdAt: '', updatedAt: '' }
}

const data = { pantryItems: [item('milk', null)] } as unknown as DashboardData

describe('offline copy', () => {
  beforeEach(() => localStorage.clear())

  it('works out reminders for the day it is opened', () => {
    const items = [item('later', '2030-02-01'), item('soon', '2030-01-11'), item('salt', null), item('old', '2030-01-09')]
    expect(getReminders(items, 3, '2030-01-10').map(({ itemId, message }) => [itemId, message])).toEqual([
      ['old', 'Past its use-by date'],
      ['soon', 'Use tomorrow'],
    ])
    expect(getReminders(items, 3, '2030-01-11').map(({ message }) => message)).toEqual(['Past its use-by date', 'Use today'])
  })

  it('is removed when signing out and when another account signs in', () => {
    rememberAccount('a@example.com')
    saveOfflineCopy('a@example.com', data)
    rememberAccount('a@example.com')
    expect(readOfflineCopy()?.email).toBe('a@example.com')
    rememberAccount('b@example.com')
    expect(readOfflineCopy()).toBeNull()

    saveOfflineCopy('b@example.com', data)
    localStorage.setItem('another-app', 'kept')
    clearDeviceData()
    expect(Object.keys(localStorage)).toEqual(['another-app'])
  })

  it('drops an old copy when the new one does not fit', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    saveOfflineCopy('a@example.com', data)
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError')
    })
    saveOfflineCopy('a@example.com', data)
    expect(readOfflineCopy()).toBeNull()
    vi.restoreAllMocks()
  })
})
