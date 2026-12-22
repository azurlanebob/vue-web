import { describe, expect, it } from 'vitest'
import { SUPPORTED_LOCALES } from '@/i18n/locales'
import {
  breakdownCurrencyBalance,
  formatWalletBalance,
  resolveInventoryItemName,
  resolveInventoryStatusLabel,
} from '@/utils/currency'
import type { InventoryItem, WalletBalance } from '@/types/rpg'

describe('currency & inventory formatting utilities', () => {
  it('breaks down smallest base units into gold / silver / copper across 11 locales without jargon', () => {
    const breakdown = breakdownCurrencyBalance(10502)
    expect(breakdown.map((b) => [b.key, b.amount])).toEqual([
      ['gold', 1],
      ['silver', 5],
      ['copper', 2],
    ])

    const wallet: WalletBalance = {
      id: 'w-1',
      world_id: 'world_medieval',
      currency_id: 'orion_standard',
      currency_code: 'orion_standard',
      currency_name: '奧瑞恩標準幣制',
      balance: 10502,
      updated_star_timestamp: 1000,
    }

    for (const locale of SUPPORTED_LOCALES) {
      const formatted = formatWalletBalance(wallet, locale)
      expect(formatted).toContain('1')
      expect(formatted).toContain('5')
      expect(formatted).toContain('2')
      expect(formatted).not.toMatch(/bigint|wallet_id|currency_id|offset|json/i)
    }
  })

  it('resolves gold_bar and item status across 11 locales', () => {
    const goldBar: InventoryItem = {
      id: 'inv-1',
      world_id: 'world_medieval',
      template_code: 'gold_bar',
      canonical_name: 'Gold Bar',
      translations: {
        en: 'Gold Bar',
        'zh-TW': '金塊',
        ja: '金の延べ棒',
      },
      category: 'currency_item',
      quantity: 2,
      item_status: 'intact',
      acquired_star_timestamp: 570240000,
    }

    expect(resolveInventoryItemName(goldBar, 'zh-TW')).toBe('金塊')
    expect(resolveInventoryItemName(goldBar, 'en')).toBe('Gold Bar')
    expect(resolveInventoryItemName(goldBar, 'ja')).toBe('金の延べ棒')

    for (const locale of SUPPORTED_LOCALES) {
      expect(resolveInventoryStatusLabel('equipped', locale)).toBeTruthy()
      expect(resolveInventoryStatusLabel('intact', locale)).toBeTruthy()
    }
  })
})
