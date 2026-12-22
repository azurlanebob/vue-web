import { translateEquipment } from '@/i18n/gameTerms'
import type { SupportedLocale } from '@/i18n/locales'
import type {
  CurrencyDenomination,
  DenominationAmount,
  InventoryItem,
  WalletBalance,
} from '@/types/rpg'

const DEFAULT_MEDIEVAL_DENOMINATIONS: CurrencyDenomination[] = [
  {
    key: 'gold',
    label: '金幣',
    multiplier: 10000,
    translations: {
      en: 'Gold',
      'zh-TW': '金幣',
      'zh-CN': '金币',
      ja: '金貨',
      ko: '금화',
      es: 'Oro',
      'pt-BR': 'Ouro',
      fr: 'Or',
      de: 'Gold',
      ru: 'Золото',
      id: 'Emas',
    },
  },
  {
    key: 'silver',
    label: '銀幣',
    multiplier: 100,
    translations: {
      en: 'Silver',
      'zh-TW': '銀幣',
      'zh-CN': '银币',
      ja: '銀貨',
      ko: '은화',
      es: 'Plata',
      'pt-BR': 'Prata',
      fr: 'Argent',
      de: 'Silber',
      ru: 'Серебро',
      id: 'Perak',
    },
  },
  {
    key: 'copper',
    label: '銅幣',
    multiplier: 1,
    translations: {
      en: 'Copper',
      'zh-TW': '銅幣',
      'zh-CN': '铜币',
      ja: '銅貨',
      ko: '동화',
      es: 'Cobre',
      'pt-BR': 'Cobre',
      fr: 'Cuivre',
      de: 'Kupfer',
      ru: 'Медь',
      id: 'Tembaga',
    },
  },
]

const STATUS_LABELS: Record<string, Record<SupportedLocale, string>> = {
  equipped: {
    en: 'Equipped',
    'zh-TW': '佩帶中',
    'zh-CN': '佩带中',
    ja: '装備中',
    ko: '착용 중',
    es: 'Equipado',
    'pt-BR': 'Equipado',
    fr: 'Équipé',
    de: 'Angelegt',
    ru: 'Надето',
    id: 'Dipakai',
  },
  intact: {
    en: 'Intact',
    'zh-TW': '完好',
    'zh-CN': '完好',
    ja: '良好',
    ko: '양호',
    es: 'Intacto',
    'pt-BR': 'Intacto',
    fr: 'Intact',
    de: 'Unversehrt',
    ru: 'Целый',
    id: 'Utuh',
  },
  damaged: {
    en: 'Worn',
    'zh-TW': '略有磨損',
    'zh-CN': '略有磨损',
    ja: '傷みあり',
    ko: '손상됨',
    es: 'Desgastado',
    'pt-BR': 'Danificado',
    fr: 'Endommagé',
    de: 'Beschädigt',
    ru: 'Повреждён',
    id: 'Rusak ringan',
  },
  rusty: {
    en: 'Rusty',
    'zh-TW': '生鏽',
    'zh-CN': '生锈',
    ja: '錆びている',
    ko: '녹슴',
    es: 'Oxidado',
    'pt-BR': 'Enferrujado',
    fr: 'Rouillé',
    de: 'Rostig',
    ru: 'Ржавый',
    id: 'Berkarat',
  },
  broken: {
    en: 'Broken',
    'zh-TW': '破損',
    'zh-CN': '破损',
    ja: '破損',
    ko: '파손됨',
    es: 'Roto',
    'pt-BR': 'Quebrado',
    fr: 'Brisé',
    de: 'Zerbrochen',
    ru: 'Сломан',
    id: 'Pecah',
  },
}

export function breakdownCurrencyBalance(
  balance: number,
  denominations?: CurrencyDenomination[],
): DenominationAmount[] {
  const source = denominations && denominations.length > 0 ? denominations : DEFAULT_MEDIEVAL_DENOMINATIONS
  const sorted = [...source].sort((a, b) => (b.multiplier || 1) - (a.multiplier || 1))
  let remaining = Math.max(0, Math.floor(Number.isFinite(balance) ? balance : 0))
  return sorted.map((d) => {
    const mult = Math.max(1, Math.floor(d.multiplier || 1))
    const amount = Math.floor(remaining / mult)
    remaining = remaining % mult
    return {
      key: d.key,
      label: d.label,
      multiplier: mult,
      amount,
      translations: d.translations,
    }
  })
}

export function localizeDenominationLabel(
  denom: { key: string; label: string; translations?: Record<string, string> },
  locale: SupportedLocale,
): string {
  const translated = denom.translations?.[locale]?.trim()
  if (translated) return translated
  const fallbackDefault = DEFAULT_MEDIEVAL_DENOMINATIONS.find((d) => d.key === denom.key)
  return fallbackDefault?.translations?.[locale] || denom.label || denom.key
}

export function formatWalletBalance(wallet: WalletBalance, locale: SupportedLocale): string {
  const breakdown =
    wallet.breakdown && wallet.breakdown.length > 0
      ? wallet.breakdown
      : breakdownCurrencyBalance(wallet.balance, wallet.denominations)

  if (breakdown.length === 0) {
    return String(Math.max(0, wallet.balance))
  }

  const nonZero = breakdown.filter((d) => d.amount > 0)
  const parts = (nonZero.length > 0 ? nonZero : [breakdown[breakdown.length - 1]!]).map((tier) => {
    const label = localizeDenominationLabel(tier, locale)
    return locale === 'zh-TW' || locale === 'zh-CN' || locale === 'ja'
      ? `${tier.amount} ${label}`
      : `${tier.amount} ${label}`
  })

  return parts.join(' ')
}

export function resolveInventoryItemName(item: InventoryItem, locale: SupportedLocale): string {
  const direct = item.translations?.[locale]?.trim()
  if (direct) return direct
  const candidate = item.original_name?.trim() || item.canonical_name?.trim() || ''
  if (candidate) {
    const translated = translateEquipment(candidate, locale)
    if (translated !== candidate) return translated
  }
  return item.canonical_name?.trim() || item.original_name?.trim() || ''
}

export function resolveInventoryStatusLabel(status: string, locale: SupportedLocale): string {
  const norm = (status || 'intact').trim().toLowerCase()
  return STATUS_LABELS[norm]?.[locale] ?? STATUS_LABELS.intact![locale]
}
