import type { CalendarConfig, CreationTimePeriod, CreationTimePeriodOption, StarTime } from '@/types/rpg'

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

export function formatStarYear(year: number): string {
  if (year > 0) return `星歷 ${year} 年`
  if (year === 0) return '星歷元年'
  return `星歷前 ${Math.abs(year)} 年`
}

export function formatLocalCalendarYear(starYear: number, calendar: CalendarConfig): string {
  if (calendar.is_canonical || calendar.year_offset === 0) {
    return formatStarYear(starYear)
  }
  const localYear = starYear + calendar.year_offset
  const eraLabel = calendar.era_label || calendar.name
  const realmPrefix = eraLabel.replace(/曆$/, '')
  if (localYear > 0) return `${eraLabel} ${localYear} 年`
  if (localYear === 0) return `${realmPrefix}建國元年`
  return `${realmPrefix}建國前 ${Math.abs(localYear)} 年`
}

export function formatCalendarOptionLabel(
  calendar: CalendarConfig,
  currentStarYear: number = DEFAULT_STAR_TIME.year,
): string {
  if (calendar.is_canonical || calendar.year_offset === 0) {
    return `${calendar.name}（世界紀年）`
  }
  return `${calendar.name}（${formatLocalCalendarYear(currentStarYear, calendar)}）`
}

export function formatStarTimeShort(st?: StarTime | null): string {
  if (!st) return '星歷 1100 年 1 月 1 日 18:30'
  const n = normalizeStarTime(st)
  return `${formatStarYear(n.year)} ${n.month} 月 ${n.day} 日 ${pad2(n.hour)}:${pad2(n.minute)}`
}

export function formatStarTimeBanner(
  st?: StarTime | null,
  calendar?: CalendarConfig | null,
): string {
  const n = normalizeStarTime(st)
  const season = getSeason(n.month)
  const base = `${formatStarYear(n.year)} ${n.month} 月 ${n.day} 日 ${pad2(n.hour)}:${pad2(n.minute)}（${season}）`
  if (calendar && calendar.year_offset !== 0 && calendar.era_label) {
    return `${base} · ${formatLocalCalendarYear(n.year, calendar)}`
  }
  return base
}

export function formatStarTimePeriodBanner(
  st: Pick<StarTime, 'year' | 'month' | 'day'>,
  period: CreationTimePeriod,
  calendar?: CalendarConfig | null,
): string {
  const safeYear = Math.max(1, Math.floor(st.year || DEFAULT_STAR_TIME.year))
  const safeMonth = Math.max(1, Math.min(12, Math.floor(st.month || DEFAULT_STAR_TIME.month)))
  const safeDay = Math.max(1, Math.min(30, Math.floor(st.day || DEFAULT_STAR_TIME.day)))
  const season = getSeason(safeMonth)
  const periodOpt = getCreationTimePeriodOption(period)
  const base = `${formatStarYear(safeYear)} ${safeMonth} 月 ${safeDay} 日 ${periodOpt.label}（${season}）`
  if (calendar && calendar.year_offset !== 0 && calendar.era_label) {
    return `${base} · ${formatLocalCalendarYear(safeYear, calendar)}`
  }
  return base
}
