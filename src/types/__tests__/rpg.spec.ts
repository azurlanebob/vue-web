import { describe, expect, it } from 'vitest'
import {
  normalizeCardEntries,
  normalizePlayerCharacter,
  type PlayerCharacter,
} from '@/types/rpg'

describe('rpg normalizers', () => {
  it('normalizes legacy string tags and structured card entries', () => {
    const entries = normalizeCardEntries([
      ' 鐵匠 ',
      '',
      {
        value: '龍裔血脈',
        status: 'suspected',
        recorded_star_time: { year: 1100, month: 4, day: 2, hour: 19, minute: 0 },
        note: '酒館中自稱，尚未驗證',
      },
      {
        value: '舊劍團學徒',
        status: 'historical',
        recorded_at: '2026-12-16T00:00:00Z',
      },
      {
        value: '未知狀態回退',
        status: 'unknown_value',
      },
    ])

    expect(entries).toHaveLength(4)
    expect(entries[0]).toEqual({
      value: '鐵匠',
      status: 'confirmed',
      recorded_at: null,
      recorded_star_time: null,
      note: null,
    })
    expect(entries[1]).toMatchObject({
      value: '龍裔血脈',
      status: 'suspected',
      note: '酒館中自稱，尚未驗證',
    })
    expect(entries[2]).toMatchObject({
      value: '舊劍團學徒',
      status: 'historical',
    })
    expect(entries[3].status).toBe('confirmed')
  })

  it('defaults blank character name to 無名旅人 and default appearance to 一般長相', () => {
    const raw = {
      id: 'char-1',
      user_sub: 'sub-1',
      name: '   ',
      is_active: true,
      visibility_profile: {
        race: '',
        gender: '',
        body_type: '',
        appearance_notes: '',
        visible_equipment: ['木製旅杖'] as unknown as [],
      },
      identity_card: {
        names: [],
        origins: ['旅人'] as unknown as [],
        titles: [],
        skills: [],
        passives: [],
        items: [],
        backstory: '',
      },
    } as unknown as PlayerCharacter

    const normalized = normalizePlayerCharacter(raw)
    expect(normalized.name).toBe('無名旅人')
    expect(normalized.visibility_profile.race).toBe('人類')
    expect(normalized.visibility_profile.gender).toBe('未指定')
    expect(normalized.visibility_profile.appearance_template).toBe('ordinary')
    expect(normalized.visibility_profile.appearance_notes).toBe('一般長相')
    expect(normalized.visibility_profile.visible_equipment[0].value).toBe('木製旅杖')
    expect(normalized.identity_card.origins[0].value).toBe('旅人')
  })
})
