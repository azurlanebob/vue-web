import type { CalendarConfig, CreationTimePeriod, CreationTimePeriodOption, StarTime } from '@/types/rpg'
import type { SupportedLocale } from '@/i18n/locales'
import { translateCreationPeriod, translateSeason } from '@/i18n/gameTerms'

export const DEFAULT_STAR_TIME: StarTime = {
  year: 1100,
  month: 1,
  day: 1,
  hour: 18,
  minute: 30,
}

export const CREATION_TIME_PERIODS: CreationTimePeriodOption[] = [
  { key: 'morning', label: '早上', hour: 8, minute: 0 },
  { key: 'noon', label: '中午', hour: 12, minute: 0 },
  { key: 'afternoon', label: '下午', hour: 15, minute: 0 },
  { key: 'evening', label: '晚上', hour: 20, minute: 0 },
]

export function getCreationTimePeriodOption(period: CreationTimePeriod): CreationTimePeriodOption {
  return CREATION_TIME_PERIODS.find((p) => p.key === period) ?? CREATION_TIME_PERIODS[0]
}

export const DEFAULT_CALENDARS: CalendarConfig[] = [
  { id: 'star', name: '星歷', era_label: '星歷', year_offset: 0, is_canonical: true },
  { id: 'orion', name: '奧瑞恩王國曆', era_label: '奧瑞恩曆', year_offset: -1000, is_canonical: false },
]

export const MINUTES_PER_DAY = 1440
export const DAYS_PER_MONTH = 30
export const MONTHS_PER_YEAR = 12
export const DAYS_PER_YEAR = 360
export const MINUTES_PER_YEAR = DAYS_PER_YEAR * MINUTES_PER_DAY

export function toStarTimestamp(st: StarTime): number {
  const totalDays = st.year * DAYS_PER_YEAR + (st.month - 1) * DAYS_PER_MONTH + (st.day - 1)
  return totalDays * MINUTES_PER_DAY + st.hour * 60 + st.minute
}

export function fromStarTimestamp(ts: number): StarTime {
  const mod = (a: number, b: number): number => ((a % b) + b) % b
  const minuteOfDay = mod(ts, MINUTES_PER_DAY)
  const totalDays = (ts - minuteOfDay) / MINUTES_PER_DAY
  const dayOfYear = mod(totalDays, DAYS_PER_YEAR)
  const year = (totalDays - dayOfYear) / DAYS_PER_YEAR
  const month = Math.floor(dayOfYear / DAYS_PER_MONTH) + 1
  const day = (dayOfYear % DAYS_PER_MONTH) + 1
  return {
    year,
    month,
    day,
    hour: Math.floor(minuteOfDay / 60),
    minute: minuteOfDay % 60,
  }
}

export function normalizeStarTime(st?: Partial<StarTime> | null): StarTime {
  const base: StarTime = {
    year: st?.year ?? DEFAULT_STAR_TIME.year,
    month: st?.month ?? DEFAULT_STAR_TIME.month,
    day: st?.day ?? DEFAULT_STAR_TIME.day,
    hour: st?.hour ?? DEFAULT_STAR_TIME.hour,
    minute: st?.minute ?? DEFAULT_STAR_TIME.minute,
  }
  return fromStarTimestamp(toStarTimestamp(base))
}

export function advanceStarTime(
  st: StarTime,
  delta: { months?: number; days?: number; hours?: number; minutes?: number },
): StarTime {
  return normalizeStarTime({
    year: st.year,
    month: st.month + (delta.months ?? 0),
    day: st.day + (delta.days ?? 0),
    hour: st.hour + (delta.hours ?? 0),
    minute: st.minute + (delta.minutes ?? 0),
  })
}

export function advanceToNextMorning(st: StarTime): StarTime {
  return normalizeStarTime({
    year: st.year,
    month: st.month,
    day: st.day + 1,
    hour: 6,
    minute: 0,
  })
}

export function getSeason(month: number): '春' | '夏' | '秋' | '冬' {
  if (month >= 3 && month <= 5) return '春'
  if (month >= 6 && month <= 8) return '夏'
  if (month >= 9 && month <= 11) return '秋'
  return '冬'
}

export function getTimeOfDay(hour: number): '清晨' | '正午' | '黃昏' | '深夜' {
  if (hour >= 5 && hour <= 9) return '清晨'
  if (hour >= 10 && hour <= 15) return '正午'
  if (hour >= 16 && hour <= 19) return '黃昏'
  return '深夜'
}

export function computeBirthStarYear(startYear: number, age: number): number {
  return startYear - Math.max(1, Math.floor(age))
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

export function formatStarYear(year: number, locale: SupportedLocale = 'zh-TW'): string {
  const abs = Math.abs(year)
  switch (locale) {
    case 'zh-TW':
      return year > 0 ? `星歷 ${year} 年` : year === 0 ? '星歷元年' : `星歷前 ${abs} 年`
    case 'zh-CN':
      return year > 0 ? `星历 ${year} 年` : year === 0 ? '星历元年' : `星历前 ${abs} 年`
    case 'ja':
      return year > 0 ? `星暦 ${year} 年` : year === 0 ? '星暦元年' : `星暦前 ${abs} 年`
    case 'ko':
      return year > 0 ? `성력 ${year}년` : year === 0 ? '성력 원년' : `성력 전 ${abs}년`
    case 'es':
      return year > 0 ? `Año Estelar ${year}` : year === 0 ? 'Año Estelar 1' : `${abs} años antes de la Era Estelar`
    case 'pt-BR':
      return year > 0 ? `Ano Estelar ${year}` : year === 0 ? 'Ano Estelar 1' : `${abs} anos antes da Era Estelar`
    case 'fr':
      return year > 0 ? `An Stellaire ${year}` : year === 0 ? 'An Stellaire 1' : `${abs} ans avant l’Ère Stellaire`
    case 'de':
      return year > 0 ? `Sternenjahr ${year}` : year === 0 ? 'Sternenjahr 1' : `${abs} Jahre vor der Sternenära`
    case 'ru':
      return year > 0 ? `Звёздный год ${year}` : year === 0 ? 'Первый Звёздный год' : `${abs} лет до Звёздной эры`
    case 'id':
      return year > 0 ? `Tahun Bintang ${year}` : year === 0 ? 'Tahun Bintang 1' : `${abs} tahun sebelum Era Bintang`
    case 'en':
    default:
      return year > 0 ? `Star Year ${year}` : year === 0 ? 'Star Year 1' : `${abs} years before Star Era`
  }
}

function localizedRealmNames(calendar: CalendarConfig, locale: SupportedLocale): { name: string; era: string; realm: string } {
  if (calendar.id === 'star' || calendar.is_canonical || calendar.year_offset === 0) {
    switch (locale) {
      case 'zh-TW': return { name: '星歷', era: '星歷', realm: '星歷' }
      case 'zh-CN': return { name: '星历', era: '星历', realm: '星历' }
      case 'ja': return { name: '星暦', era: '星暦', realm: '星暦' }
      case 'ko': return { name: '성력', era: '성력', realm: '성력' }
      case 'es': return { name: 'Calendario Estelar', era: 'Era Estelar', realm: 'Estelar' }
      case 'pt-BR': return { name: 'Calendário Estelar', era: 'Era Estelar', realm: 'Estelar' }
      case 'fr': return { name: 'Calendrier Stellaire', era: 'Ère Stellaire', realm: 'Stellaire' }
      case 'de': return { name: 'Sternenkalender', era: 'Sternenära', realm: 'Sternen' }
      case 'ru': return { name: 'Звёздный календарь', era: 'Звёздная эра', realm: 'Звёздный' }
      case 'id': return { name: 'Kalender Bintang', era: 'Era Bintang', realm: 'Bintang' }
      default: return { name: 'Star Calendar', era: 'Star Era', realm: 'Star' }
    }
  }
  if (calendar.id === 'orion') {
    switch (locale) {
      case 'zh-TW': return { name: '奧瑞恩王國曆', era: '奧瑞恩曆', realm: '奧瑞恩' }
      case 'zh-CN': return { name: '奥瑞恩王国历', era: '奥瑞恩历', realm: '奥瑞恩' }
      case 'ja': return { name: 'オリオン王国暦', era: 'オリオン暦', realm: 'オリオン' }
      case 'ko': return { name: '오리온 왕국력', era: '오리온력', realm: '오리온' }
      case 'es': return { name: 'Calendario de Orión', era: 'Era de Orión', realm: 'Orión' }
      case 'pt-BR': return { name: 'Calendário de Órion', era: 'Era de Órion', realm: 'Órion' }
      case 'fr': return { name: 'Calendrier d’Orion', era: 'Ère d’Orion', realm: 'Orion' }
      case 'de': return { name: 'Orion-Kalender', era: 'Orion-Ära', realm: 'Orion' }
      case 'ru': return { name: 'Календарь Ориона', era: 'Эра Ориона', realm: 'Орион' }
      case 'id': return { name: 'Kalender Kerajaan Orion', era: 'Era Orion', realm: 'Orion' }
      default: return { name: 'Kingdom of Orion Calendar', era: 'Orion Year', realm: 'Orion' }
    }
  }
  const era = calendar.era_label || calendar.name
  return { name: calendar.name, era, realm: era.replace(/曆$|历$/, '') }
}

export function formatLocalCalendarYear(
  starYear: number,
  calendar: CalendarConfig,
  locale: SupportedLocale = 'zh-TW',
): string {
  if (calendar.is_canonical || calendar.year_offset === 0) {
    return formatStarYear(starYear, locale)
  }
  const localYear = starYear + calendar.year_offset
  const abs = Math.abs(localYear)
  const { era, realm } = localizedRealmNames(calendar, locale)

  switch (locale) {
    case 'zh-TW':
      return localYear > 0 ? `${era} ${localYear} 年` : localYear === 0 ? `${realm}建國元年` : `${realm}建國前 ${abs} 年`
    case 'zh-CN':
      return localYear > 0 ? `${era} ${localYear} 年` : localYear === 0 ? `${realm}建国元年` : `${realm}建国前 ${abs} 年`
    case 'ja':
      return localYear > 0 ? `${era} ${localYear} 年` : localYear === 0 ? `${realm}建国元年` : `${realm}建国前 ${abs} 年`
    case 'ko':
      return localYear > 0 ? `${era} ${localYear}년` : localYear === 0 ? `${realm} 건국 원년` : `${realm} 건국 전 ${abs}년`
    case 'es':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `Fundación de ${realm}` : `${abs} años antes de ${realm}`
    case 'pt-BR':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `Fundação de ${realm}` : `${abs} anos antes de ${realm}`
    case 'fr':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `Fondation d’${realm}` : `${abs} ans avant ${realm}`
    case 'de':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `${realm}-Gründungsjahr` : `${abs} Jahre vor ${realm}`
    case 'ru':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `Год основания (${realm})` : `${abs} лет до основания ${realm}`
    case 'id':
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `Tahun Berdiri ${realm}` : `${abs} tahun sebelum ${realm}`
    case 'en':
    default:
      return localYear > 0 ? `${era} ${localYear}` : localYear === 0 ? `${realm} Founding Year` : `${abs} years before ${realm} Founding`
  }
}

export function formatCalendarOptionLabel(
  calendar: CalendarConfig,
  currentStarYear: number = DEFAULT_STAR_TIME.year,
  locale: SupportedLocale = 'zh-TW',
): string {
  const { name } = localizedRealmNames(calendar, locale)
  if (calendar.is_canonical || calendar.year_offset === 0) {
    switch (locale) {
      case 'zh-TW': return `${name}（世界紀年）`
      case 'zh-CN': return `${name}（世界纪年）`
      case 'ja': return `${name}（世界紀年）`
      case 'ko': return `${name} (세계 기년)`
      case 'es': return `${name} (Canónico)`
      case 'pt-BR': return `${name} (Canônico)`
      case 'fr': return `${name} (Canonique)`
      case 'de': return `${name} (Weltzeit)`
      case 'ru': return `${name} (Мировая эра)`
      case 'id': return `${name} (Kalender Dunia)`
      default: return `${name} (World Reckoning)`
    }
  }
  return locale === 'zh-TW' || locale === 'zh-CN' || locale === 'ja'
    ? `${name}（${formatLocalCalendarYear(currentStarYear, calendar, locale)}）`
    : `${name} (${formatLocalCalendarYear(currentStarYear, calendar, locale)})`
}

function formatMonthDay(month: number, day: number, timeStr: string, locale: SupportedLocale): string {
  switch (locale) {
    case 'zh-TW':
    case 'zh-CN':
    case 'ja':
      return `${month} 月 ${day} 日 ${timeStr}`
    case 'ko':
      return `${month}월 ${day}일 ${timeStr}`
    default:
      return `M${month} D${day}, ${timeStr}`
  }
}

function formatMonthDayOnly(month: number, day: number, locale: SupportedLocale): string {
  switch (locale) {
    case 'zh-TW':
    case 'zh-CN':
    case 'ja':
      return `${month} 月 ${day} 日`
    case 'ko':
      return `${month}월 ${day}일`
    default:
      return `M${month} D${day}`
  }
}

export function formatStarDateShort(st?: StarTime | null, locale: SupportedLocale = 'zh-TW'): string {
  const n = st ? normalizeStarTime(st) : DEFAULT_STAR_TIME
  const yr = formatStarYear(n.year, locale)
  const md = formatMonthDayOnly(n.month, n.day, locale)
  return locale === 'zh-TW' || locale === 'zh-CN' || locale === 'ja' || locale === 'ko'
    ? `${yr} ${md}`
    : `${yr}, ${md}`
}

export function formatStarTimeShort(st?: StarTime | null, locale: SupportedLocale = 'zh-TW'): string {
  const n = st ? normalizeStarTime(st) : DEFAULT_STAR_TIME
  const yr = formatStarYear(n.year, locale)
  const md = formatMonthDay(n.month, n.day, `${pad2(n.hour)}:${pad2(n.minute)}`, locale)
  return `${yr} ${md}`
}

export function formatStarTimeBanner(
  st?: StarTime | null,
  calendar?: CalendarConfig | null,
  locale: SupportedLocale = 'zh-TW',
): string {
  const n = normalizeStarTime(st)
  const season = translateSeason(getSeason(n.month), locale)
  const short = formatStarTimeShort(n, locale)
  const base =
    locale === 'zh-TW' || locale === 'zh-CN' || locale === 'ja'
      ? `${short}（${season}）`
      : `${short} (${season})`

  if (calendar && calendar.year_offset !== 0 && calendar.era_label) {
    return `${base} · ${formatLocalCalendarYear(n.year, calendar, locale)}`
  }
  return base
}

export function formatStarTimePeriodBanner(
  st: Pick<StarTime, 'year' | 'month' | 'day'>,
  period: CreationTimePeriod,
  calendar?: CalendarConfig | null,
  locale: SupportedLocale = 'zh-TW',
): string {
  const safeYear = Math.max(1, Math.floor(st.year || DEFAULT_STAR_TIME.year))
  const safeMonth = Math.max(1, Math.min(12, Math.floor(st.month || DEFAULT_STAR_TIME.month)))
  const safeDay = Math.max(1, Math.min(30, Math.floor(st.day || DEFAULT_STAR_TIME.day)))
  const season = translateSeason(getSeason(safeMonth), locale)
  const periodText = translateCreationPeriod(period, locale)
  const yr = formatStarYear(safeYear, locale)
  const md = formatMonthDay(safeMonth, safeDay, periodText, locale)
  const base =
    locale === 'zh-TW' || locale === 'zh-CN' || locale === 'ja'
      ? `${yr} ${md}（${season}）`
      : `${yr} ${md} (${season})`

  if (calendar && calendar.year_offset !== 0 && calendar.era_label) {
    return `${base} · ${formatLocalCalendarYear(safeYear, calendar, locale)}`
  }
  return base
}
