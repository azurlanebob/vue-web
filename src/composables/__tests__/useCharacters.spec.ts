import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCharacters } from '@/composables/useCharacters'
import { useAuth } from '@/composables/useAuth'
import { useLocale } from '@/composables/useLocale'
import { toStarTimestamp } from '@/utils/starCalendar'
import type { PlayerCharacter } from '@/types/rpg'

function buildCharacter(overrides: Partial<PlayerCharacter> = {}): PlayerCharacter {
  const start = { year: 1100, month: 1, day: 1, hour: 18, minute: 30 }
  const birth = { year: 1080, month: 1, day: 1, hour: 18, minute: 30 }
  return {
    id: 'char-1',
    user_sub: 'sub-1',
    name: '無名旅人',
    is_active: true,
    age: 20,
    birth_star_year: 1080,
    birth_star_timestamp: toStarTimestamp(birth),
    starting_star_time: start,
    current_star_time: start,
    current_star_timestamp: toStarTimestamp(start),
    visibility_profile: {
      race: '人類',
      gender: '未指定',
      body_type: '一般體型',
      appearance_template: 'ordinary',
      appearance_notes: '一般長相',
      visible_equipment: [],
    },
    identity_card: {
      names: [],
      origins: [{ value: '旅人', status: 'confirmed' }],
      titles: [],
      skills: [],
      passives: [],
      items: [],
      backstory: '',
    },
    ...overrides,
  }
}

describe('useCharacters', () => {
  beforeEach(() => {
    localStorage.clear()
    useLocale().setLocale('zh-TW', false)
    const state = useCharacters()
    state.characters.value = [buildCharacter()]
    state.activeCharacterId.value = 'char-1'
    state.npcKnowledge.value = []
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('previews advanced character creation and surfaces immersive 503 error without degraded fallback', async () => {
    const auth = useAuth()
    auth.user.value = { sub: 'sub-1', name: 'Test', email: 't@example.com', picture: '', idToken: 'a.b.c' }

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          message: '吟遊詩人暫時失神，請稍後再試或改用左側快速旅人手札啟程。',
          code: 'LLM_UNAVAILABLE',
        }),
      }),
    )

    const { previewAdvancedCharacter } = useCharacters()
    const failed = await previewAdvancedCharacter({
      description: '我叫亞瑟',
      locale: 'zh-TW',
      custom_race_requested: false,
    })
    expect(failed.preview).toBeNull()
    expect(failed.error).toContain('吟遊詩人暫時失神')

    vi.stubGlobal(
      'fetch',
      vi.fn()
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: {
              id: 'char-adv-1',
              user_sub: 'sub-1',
              name: '亞瑟',
              is_active: true,
              appearance_template: 'custom',
              visibility_profile: {
                race: '血族',
                body_type: '修長',
                appearance_notes: '蒼白優雅的旅人',
                visible_equipment: [],
              },
              identity_card: {
                names: [{ value: '亞瑟', status: 'confirmed' }],
                origins: [{ value: '沒落貴族', status: 'confirmed' }],
                titles: [],
                skills: [],
                passives: [],
                items: [],
                backstory: '',
              },
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({
            data: {
              id: 'world_medieval',
              races: [{ key: 'human', label: '人類' }, { key: 'vampire_kin', label: '血族' }],
            },
          }),
        })
        .mockResolvedValueOnce({
          ok: true,
          json: async () => ({ data: [] }),
        }),
    )

    const { createCharacter, worldRaces } = useCharacters()
    const created = await createCharacter({
      age: 28,
      time_period: 'morning',
      starting_star_time: { year: 1100, month: 1, day: 1, hour: 8, minute: 0 },
      preview_token: 'prev_01jtest',
    })
    expect(created?.name).toBe('亞瑟')
    expect(worldRaces.value.some((r) => r.label === '血族')).toBe(true)
  })

  it('applies story-driven card updates, deduplicates NPC knowledge, and formats toast summary', () => {
    const { activeCharacter, npcKnowledge, applyCharacterCardUpdated } = useCharacters()

    const toast = applyCharacterCardUpdated({
      type: 'character.card.updated',
      character_id: 'char-1',
      character_name: '亞瑟',
      identity_card: {
        names: [{ value: '亞瑟', status: 'confirmed' }],
        origins: [
          { value: '旅人', status: 'confirmed' },
          { value: '王室私生子', status: 'suspected' },
        ],
        titles: [],
        skills: [{ value: '微光治癒', status: 'confirmed' }],
        passives: [],
        items: [],
        backstory: '在星錨酒館自報姓名',
      },
      changes: [
        { section: 'names', value: '亞瑟', action: 'added', status: 'confirmed' },
        { section: 'origins', value: '王室私生子', action: 'added', status: 'suspected' },
      ],
      npc_knowledge_added: [
        {
          id: 'k-1',
          npc_id: 'npc-innkeeper',
          target_character_id: 'char-1',
          fact_category: 'identity',
          fact_content: '自稱名為亞瑟',
          source_type: 'self_disclosed',
          source_actor_name: '亞瑟',
          learned_at: '2026-12-17T00:00:00Z',
        },
      ],
    })

    expect(toast).toBe('✨ 身份卡已從故事更新：亞瑟、王室私生子（疑似）')
    expect(activeCharacter.value?.name).toBe('亞瑟')
    expect(activeCharacter.value?.identity_card.skills[0].value).toBe('微光治癒')
    expect(npcKnowledge.value).toHaveLength(1)

    // Replaying same knowledge id should not duplicate
    applyCharacterCardUpdated({
      type: 'character.card.updated',
      character_id: 'char-1',
      npc_knowledge_added: [npcKnowledge.value[0]],
    })
    expect(npcKnowledge.value).toHaveLength(1)
  })

  it('advances active character Star Time and recalculates age across Star Years', () => {
    const { activeCharacter, syncActiveCharacterStarTime } = useCharacters()

    syncActiveCharacterStarTime({ year: 1102, month: 6, day: 10, hour: 9, minute: 0 })
    expect(activeCharacter.value?.current_star_time).toEqual({
      year: 1102,
      month: 6,
      day: 10,
      hour: 9,
      minute: 0,
    })
    expect(activeCharacter.value?.age).toBe(22)
  })
})
