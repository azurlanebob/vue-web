import { describe, expect, it } from 'vitest'
import {
  CREATION_TIME_PERIODS,
  DEFAULT_CALENDARS,
  DEFAULT_STAR_TIME,
  advanceStarTime,
  advanceToNextMorning,
  computeBirthStarYear,
  formatCalendarOptionLabel,
  formatLocalCalendarYear,
  formatStarDateShort,
  formatStarTimeBanner,
  formatStarTimePeriodBanner,
  formatStarTimeShort,
  formatStarYear,
  fromStarTimestamp,
  getCreationTimePeriodOption,
  getSeason,
  getTimeOfDay,
  normalizeStarTime,
  toStarTimestamp,
} from '@/utils/starCalendar'

describe('starCalendar', () => {
  it('round-trips StarTime through timestamp with 12x30 calendar math', () => {
    const ts = toStarTimestamp(DEFAULT_STAR_TIME)
    expect(fromStarTimestamp(ts)).toEqual(DEFAULT_STAR_TIME)

    const yearEnd = normalizeStarTime({ year: 1100, month: 12, day: 30, hour: 23, minute: 59 })
    expect(advanceStarTime(yearEnd, { minutes: 1 })).toEqual({
      year: 1101,
      month: 1,
      day: 1,
      hour: 0,
      minute: 0,
    })
  })

  it('advances to next morning at 06:00 and handles month rollover', () => {
    const next = advanceToNextMorning({ year: 1100, month: 3, day: 30, hour: 22, minute: 45 })
    expect(next).toEqual({ year: 1100, month: 4, day: 1, hour: 6, minute: 0 })
  })

  it('maps months to canonical four seasons (Option A)', () => {
    expect(getSeason(3)).toBe('春')
    expect(getSeason(5)).toBe('春')
    expect(getSeason(6)).toBe('夏')
    expect(getSeason(8)).toBe('夏')
    expect(getSeason(9)).toBe('秋')
    expect(getSeason(11)).toBe('秋')
    expect(getSeason(12)).toBe('冬')
    expect(getSeason(1)).toBe('冬')
    expect(getSeason(2)).toBe('冬')
  })

  it('maps 24-hour clock to time of day labels', () => {
    expect(getTimeOfDay(6)).toBe('清晨')
    expect(getTimeOfDay(12)).toBe('正午')
    expect(getTimeOfDay(18)).toBe('黃昏')
    expect(getTimeOfDay(23)).toBe('深夜')
    expect(getTimeOfDay(2)).toBe('深夜')
  })

  it('calculates birth Star Year with unlimited age', () => {
    expect(computeBirthStarYear(1100, 20)).toBe(1080)
    expect(computeBirthStarYear(1100, 500)).toBe(600)
    expect(computeBirthStarYear(1100, 1500)).toBe(-400)
    expect(computeBirthStarYear(1100, 0)).toBe(1099)
  })

  it('formats canonical Star Calendar short string and Orion kingdom offset banner', () => {
    expect(formatStarTimeShort(DEFAULT_STAR_TIME)).toBe('星歷 1100 年 1 月 1 日 18:30')
    expect(formatStarTimeBanner(DEFAULT_STAR_TIME, DEFAULT_CALENDARS[0])).toBe(
      '星歷 1100 年 1 月 1 日 18:30（冬）',
    )
    expect(formatStarTimeBanner(DEFAULT_STAR_TIME, DEFAULT_CALENDARS[1])).toBe(
      '星歷 1100 年 1 月 1 日 18:30（冬） · 奧瑞恩曆 100 年',
    )
  })

  it('formats pre-founding kingdom years and calendar options without programmer jargon', () => {
    const orion = DEFAULT_CALENDARS[1]
    expect(formatLocalCalendarYear(900, orion)).toBe('奧瑞恩建國前 100 年')
    expect(formatLocalCalendarYear(1000, orion)).toBe('奧瑞恩建國元年')
    expect(formatLocalCalendarYear(1100, orion)).toBe('奧瑞恩曆 100 年')

    expect(formatCalendarOptionLabel(DEFAULT_CALENDARS[0], 1100)).toBe('星歷（世界紀年）')
    expect(formatCalendarOptionLabel(orion, 1100)).toBe('奧瑞恩王國曆（奧瑞恩曆 100 年）')
    expect(formatCalendarOptionLabel(orion, 900)).toBe('奧瑞恩王國曆（奧瑞恩建國前 100 年）')
    expect(formatCalendarOptionLabel(orion, 1100).toLowerCase()).not.toContain('offset')

    expect(formatStarYear(-400)).toBe('星歷前 400 年')
    expect(formatStarYear(0)).toBe('星歷元年')
    expect(formatStarTimeBanner({ year: 900, month: 4, day: 5, hour: 9, minute: 0 }, orion)).toBe(
      '星歷 900 年 4 月 5 日 09:00（春） · 奧瑞恩建國前 100 年',
    )
  })

  it('maps broad creation time periods (早上/中午/下午/晚上) without granular clock digits', () => {
    expect(CREATION_TIME_PERIODS.map((p) => p.label)).toEqual(['早上', '中午', '下午', '晚上'])
    expect(getCreationTimePeriodOption('morning')).toMatchObject({ hour: 8, minute: 0 })
    expect(getCreationTimePeriodOption('noon')).toMatchObject({ hour: 12, minute: 0 })
    expect(getCreationTimePeriodOption('afternoon')).toMatchObject({ hour: 15, minute: 0 })
    expect(getCreationTimePeriodOption('evening')).toMatchObject({ hour: 20, minute: 0 })

    expect(
      formatStarTimePeriodBanner({ year: 1100, month: 3, day: 15 }, 'afternoon', DEFAULT_CALENDARS[1]),
    ).toBe('星歷 1100 年 3 月 15 日 下午（春） · 奧瑞恩曆 100 年')
  })

  it('formats date-only star dates without HH:MM for memoirs across locales', () => {
    expect(formatStarDateShort({ year: 1100, month: 1, day: 1, hour: 18, minute: 30 }, 'zh-TW')).toBe('星歷 1100 年 1 月 1 日')
    expect(formatStarDateShort({ year: 1100, month: 1, day: 1, hour: 18, minute: 30 }, 'en')).toBe('Star Year 1100, M1 D1')
    expect(formatStarDateShort({ year: 1100, month: 3, day: 15, hour: 9, minute: 5 }, 'ja')).toBe('星暦 1100 年 3 月 15 日')
    expect(formatStarDateShort({ year: -25, month: 2, day: 8, hour: 12, minute: 0 }, 'zh-TW')).toBe('星歷前 25 年 2 月 8 日')
  })
})
