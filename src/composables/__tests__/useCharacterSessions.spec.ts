import { describe, expect, it } from 'vitest'
import {
  createCharacterSession,
  DEFAULT_SESSION_KEY,
  useCharacterSessions,
} from '@/composables/useCharacterSessions'

describe('useCharacterSessions', () => {
  it('initializes sessions without hardcoded tavern scene or NPCs', () => {
    const session = createCharacterSession('char-forest-1', {
      year: 1102,
      month: 3,
      day: 10,
      hour: 8,
      minute: 0,
    })

    expect(session.sceneLoaded).toBe(false)
    expect(session.scene.location).toBe('')
    expect(session.scene.weather).toBe('')
    expect(session.scene.time_of_day).toBe('')
    expect(session.scene.atmosphere).toBe('')
    expect(session.npcs).toEqual([])
    expect(session.npcAvatarTimelineById).toEqual({})
    expect(session.locationHistory).toEqual([])
  })

  it('keeps default and opened character tabs unloaded until backend snapshot arrives', () => {
    const { activeSession, activeSessionKey, openAndActivateTab, openTabIds } = useCharacterSessions()

    expect(activeSessionKey.value).toBe(DEFAULT_SESSION_KEY)
    expect(activeSession.value.sceneLoaded).toBe(false)
    expect(activeSession.value.scene.location).toBe('')
    expect(activeSession.value.npcs).toEqual([])

    const opened = openAndActivateTab('char-2', { year: 1105, month: 5, day: 1, hour: 12, minute: 0 })
    expect(openTabIds.value).toEqual(['char-2'])
    expect(activeSessionKey.value).toBe('char-2')
    expect(opened.sceneLoaded).toBe(false)
    expect(opened.scene.location).toBe('')
    expect(opened.npcs).toEqual([])
  })
})
